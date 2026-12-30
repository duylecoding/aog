import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readZipEntries } from './binary/zip.js';
import { decompressJS5, splitGroup, parseRefTable } from './binary/js5.js';
import { synthesizeRS2SoundToWav } from './binary/rs2-synth.js';

const DEFAULT_JAR = 'C:\\Users\\duyle\\Downloads\\fo_armiesofgielinor\\plugins\\fo_armiesofgielinor.jar';

function djb2(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return h;
}

// Authentic 2009 Jagex Archive 0x07 RS2 Synth SFX (auditioned crisp medieval UI/blade/bow clips)
export const SYNTH_SFX_MAP = {
  click: 'runewars_select_menu_item',
  select: 'runewars_select_unit',
  move: 'runewars_select_position',
  attack: 'sword_slash_4',
  attack2: 'armour_clash_1',
  attack3: 'armour_clash_2',
  ranged: 'arrow_launch',
  ranged2: 'arrow_hit',
  turn: 'runewars_turnover_page_map',
};

// Auditioned Jagex Archive 0x08 Studio Vorbis clips (brass horns, choir, arcane chimes, fanfares)
export const VORBIS_SFX_MAP = {
  capture: 280, // runewars_capture_fanfare (2.59s) — medieval brass trumpet fanfare
  victory: 280, // runewars_capture_fanfare (2.59s) — triumphant medieval fanfare
  defeat: 274,  // studio low brass dread horn (2.48s)
  summon: 267,  // studio crisp Jagex magic puff (0.29s)
  curse: 284,   // trinket_vampire_blood (1.22s) — dark visceral shadow hiss
  heal: 286,    // trinket_prayer_aura (1.50s) — medieval choir chord
  power: 282,   // trinket_prayer_ray (1.50s) — shimmering heavenly harp
};

const MAGIC_MIX_FIDS = [268, 285, 282]; // #268 arcane boom + #285 crystal chime + #282 celestial harp swell
const MAGIC_MIX_FILTER =
  '[0:a]volume=0.85,atrim=0:1.6,afade=t=out:st=1.2:d=0.4[a0];' +
  '[1:a]volume=0.95,atrim=0:1.5,afade=t=out:st=1.1:d=0.4[a1];' +
  '[2:a]volume=0.55,adelay=45|45,atrim=0:1.5,afade=t=out:st=1.05:d=0.45[a2];' +
  '[a0][a1][a2]amix=inputs=3:duration=longest:normalize=0,alimiter=limit=0.92[out]';

const oggCrcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let r = i << 24;
  for (let j = 0; j < 8; j++) r = (r & 0x80000000) ? ((r << 1) ^ 0x04c11db7) : (r << 1);
  oggCrcTable[i] = r >>> 0;
}

function buildOggPage(packets, headerType, granulePos, serial, seq) {
  const segs = [];
  for (const pkt of packets) {
    let rem = pkt.length;
    while (rem >= 255) { segs.push(255); rem -= 255; }
    segs.push(rem);
  }
  const body = Buffer.concat(packets);
  const page = Buffer.alloc(27 + segs.length + body.length);
  page.write('OggS', 0, 4, 'ascii');
  page[4] = 0;
  page[5] = headerType;
  page.writeBigInt64LE(BigInt(granulePos), 6);
  page.writeUInt32LE(serial, 14);
  page.writeUInt32LE(seq, 18);
  page.writeUInt32LE(0, 22);
  page[26] = segs.length;
  for (let i = 0; i < segs.length; i++) page[27 + i] = segs[i];
  body.copy(page, 27 + segs.length);
  let crc = 0;
  for (let i = 0; i < page.length; i++) {
    crc = ((crc << 8) ^ oggCrcTable[((crc >>> 24) ^ page[i]) & 0xff]) >>> 0;
  }
  page.writeUInt32LE(crc, 22);
  return page;
}

/**
 * Re-wraps a Jagex JagVorbis sample (`sampleBuf`) + shared codebook (`setupBuf` = 0x08/f0)
 * into a 100% standard browser-native Ogg Vorbis `.ogg` buffer.
 */
export function wrapJagVorbisToOgg(setupBuf, sampleBuf, serial = 1) {
  const sampleRate = sampleBuf.readInt32BE(0);
  const sampleCount = sampleBuf.readInt32BE(4);
  const numPackets = sampleBuf.readInt32BE(16);

  // 1. Standard 30-byte Vorbis Identification Header (\x01vorbis)
  const idPkt = Buffer.alloc(30);
  idPkt[0] = 1;
  idPkt.write('vorbis', 1, 6, 'ascii');
  idPkt.writeUInt32LE(0, 7);
  idPkt[11] = 1; // mono
  idPkt.writeUInt32LE(sampleRate, 12);
  idPkt[28] = setupBuf[0]; // blocksize_0 & blocksize_1
  idPkt[29] = 1; // framing flag

  // 2. Standard Vorbis Comment Header (\x03vorbis)
  const vendor = 'AoG';
  const cmtPkt = Buffer.alloc(7 + 4 + vendor.length + 4 + 1);
  cmtPkt[0] = 3;
  cmtPkt.write('vorbis', 1, 6, 'ascii');
  cmtPkt.writeUInt32LE(vendor.length, 7);
  cmtPkt.write(vendor, 11, vendor.length, 'ascii');
  cmtPkt.writeUInt32LE(0, 11 + vendor.length);
  cmtPkt[11 + vendor.length + 4] = 1;

  // 3. Shared Vorbis Setup Header (\x05vorbis + raw setup body from 0x08/f0)
  const setupPkt = Buffer.concat([Buffer.from([5, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]), setupBuf.subarray(1)]);

  // 4. Unpack Ogg-laced raw Vorbis audio packets and paginate (<=200 segments per OggS page)
  const packets = [];
  let pos = 20;
  for (let k = 0; k < numPackets; k++) {
    let plen = 0;
    while (pos < sampleBuf.length) {
      const b = sampleBuf[pos++];
      plen += b;
      if (b < 255) break;
    }
    packets.push(sampleBuf.subarray(pos, pos + plen));
    pos += plen;
  }

  const pages = [
    buildOggPage([idPkt], 0x02, 0, serial, 0),
    buildOggPage([cmtPkt, setupPkt], 0x00, 0, serial, 1),
  ];

  // Chunk packets into OggS pages so segment table never exceeds 255 entries
  let seq = 2;
  let batch = [];
  let segCount = 0;
  for (let i = 0; i < packets.length; i++) {
    const pktSegs = Math.floor(packets[i].length / 255) + 1;
    if (batch.length > 0 && segCount + pktSegs > 240) {
      pages.push(buildOggPage(batch, 0x00, -1, serial, seq++));
      batch = [];
      segCount = 0;
    }
    batch.push(packets[i]);
    segCount += pktSegs;
  }
  pages.push(buildOggPage(batch, 0x04, sampleCount, serial, seq));
  return Buffer.concat(pages);
}

export function extractAudioSfx(jarPath = DEFAULT_JAR, outDir = path.resolve('public/assets/sfx')) {
  fs.mkdirSync(outDir, { recursive: true });
  const outer = readZipEntries(fs.readFileSync(jarPath));
  const byName = new Map(outer.map((e) => [e.name.split('/').pop(), e.data]));

  // Archive 0x07: Jagex RS2 SoundEffect synthesizer bank
  const ref7 = parseRefTable(decompressJS5(byName.get('res_FF_0007.dat')));
  const files7 = splitGroup(decompressJS5(byName.get('res_07_0000.dat')), ref7.fileCounts[0]);
  const hash7ToFid = new Map();
  for (let i = 0; i < ref7.fileNames[0].length; i++) {
    hash7ToFid.set(ref7.fileNames[0][i], i);
  }

  // Archive 0x08: Jagex JagVorbis bank (used strictly for musical/prayer stings)
  const ref8 = parseRefTable(decompressJS5(byName.get('res_FF_0008.dat')));
  const files8 = splitGroup(decompressJS5(byName.get('res_08_0000.dat')), ref8.fileCounts[0]);
  const setupBuf = files8[0];

  const extracted = [];
  for (const [name, clipName] of Object.entries(SYNTH_SFX_MAP)) {
    const fid = hash7ToFid.get(djb2(clipName));
    if (fid === undefined || !files7[fid]) {
      throw new Error(`Missing Archive 0x07 SFX "${clipName}" for event "${name}"`);
    }
    const res = synthesizeRS2SoundToWav(files7[fid]);
    if (res.bytesConsumed !== res.totalBytes) {
      throw new Error(`RS2 synth byte mismatch on "${clipName}" (fid ${fid}): ${res.bytesConsumed}/${res.totalBytes}`);
    }
    const outPath = path.join(outDir, `${name}.wav`);
    fs.writeFileSync(outPath, res.wav);
    extracted.push({ name, source: `0x07:${clipName}#${fid}`, bytes: res.wav.length, outPath });
  }

  for (const [name, fid] of Object.entries(VORBIS_SFX_MAP)) {
    const sampleBuf = files8[fid];
    if (!sampleBuf) continue;
    const ogg = wrapJagVorbisToOgg(setupBuf, sampleBuf, fid);
    const outPath = path.join(outDir, `${name}.wav`);
    const wav = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-f', 'ogg', '-i', 'pipe:0', '-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1'],
      { input: ogg, maxBuffer: 8 * 1024 * 1024 },
    );
    fs.writeFileSync(outPath, wav);
    extracted.push({ name, source: `0x08:#${fid}`, bytes: wav.length, outPath });
  }

  if (MAGIC_MIX_FIDS.every((fid) => files8[fid])) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aog-magic-'));
    try {
      const inputArgs = [];
      for (const fid of MAGIC_MIX_FIDS) {
        const tmpOgg = path.join(tmpDir, `${fid}.ogg`);
        fs.writeFileSync(tmpOgg, wrapJagVorbisToOgg(setupBuf, files8[fid], fid));
        inputArgs.push('-f', 'ogg', '-i', tmpOgg);
      }
      const outPath = path.join(outDir, 'magic.wav');
      const wav = execFileSync(
        'ffmpeg',
        ['-v', 'error', ...inputArgs, '-filter_complex', MAGIC_MIX_FILTER, '-map', '[out]', '-ac', '1', '-ar', '22050', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1'],
        { maxBuffer: 8 * 1024 * 1024 },
      );
      fs.writeFileSync(outPath, wav);
      extracted.push({ name: 'magic', source: `0x08:#${MAGIC_MIX_FIDS.join('+#')}`, bytes: wav.length, outPath });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
  return extracted;
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const list = extractAudioSfx(process.argv[2] || process.env.AOG_JAR || DEFAULT_JAR);
  console.log(`Extracted ${list.length} authentic Jagex SFX (.wav) into public/assets/sfx:`);
  for (const item of list) console.log(`  ${item.name.padEnd(10)} <- ${item.source.padEnd(36)} (${item.bytes} bytes)`);
}

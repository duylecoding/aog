import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = path.resolve('src', specifier.slice(2));
      const candidate = fs.existsSync(`${target}.ts`) ? `${target}.ts` : fs.existsSync(`${target}/index.ts`) ? `${target}/index.ts` : target;
      if (fs.existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL &&
      !path.extname(specifier)
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
      const idxCandidate = path.resolve(parentDir, specifier, 'index.ts');
      if (fs.existsSync(idxCandidate)) {
        return { url: pathToFileURL(idxCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      const raw = fs.readFileSync(fileURLToPath(url), 'utf8');
      return { format: 'module', source: `export default ${raw};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

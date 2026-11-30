import '@testing-library/jest-dom';

// jsdom doesn't define PointerEvent by default; map to MouseEvent so clientX/clientY propagate like real browsers
if (typeof globalThis.PointerEvent === 'undefined' && typeof globalThis.MouseEvent !== 'undefined') {
  (globalThis as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = globalThis.MouseEvent;
}

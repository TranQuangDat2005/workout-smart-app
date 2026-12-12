// Setup chung cho Jest (matchers jest-dom được import trực tiếp trong các test component).
let uuidSequence = 0;

if (typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    configurable: true,
    value: () => `00000000-0000-4000-8000-${String(++uuidSequence).padStart(12, '0')}`,
  });
}

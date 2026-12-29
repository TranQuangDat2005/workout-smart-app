import { aiKeyVersion, readAiKey, removeAiKey, saveAiKey, subscribeAiKeys } from './aiKeys';

beforeEach(() => localStorage.clear());

test('keeps a user key per account and provider in this browser only', () => {
  expect(readAiKey('a@example.test', 'groq')).toBe('');
  saveAiKey('a@example.test', 'groq', 'key-for-a-on-groq');
  expect(readAiKey('a@example.test', 'groq')).toBe('key-for-a-on-groq');
  expect(localStorage.getItem('workoutsmart.web.ai-key.v1:a@example.test:groq')).toBe('key-for-a-on-groq');
  // Another account or provider on the same browser sees nothing.
  expect(readAiKey('b@example.test', 'groq')).toBe('');
  expect(readAiKey('a@example.test', 'openai')).toBe('');
  removeAiKey('a@example.test', 'groq');
  expect(readAiKey('a@example.test', 'groq')).toBe('');
  expect(localStorage.length).toBe(0);
});

test('rejects malformed keys and tells subscribers about changes', () => {
  const malformed = ['short', 'has spaces', 'tab\tkey', 'line\nbreak', 'únicode-key', 'x'.repeat(513)];
  for (const key of malformed) expect(() => saveAiKey('a@example.test', 'groq', key)).toThrow('8 đến 512');
  expect(readAiKey('a@example.test', 'groq')).toBe('');
  let changes = 0;
  const unsubscribe = subscribeAiKeys(() => { changes += 1; });
  saveAiKey('a@example.test', 'groq', 'x'.repeat(512));
  removeAiKey('a@example.test', 'groq');
  unsubscribe();
  saveAiKey('a@example.test', 'groq', 'another-valid-key');
  expect(changes).toBe(2);
  expect(aiKeyVersion()).toBeGreaterThan(0);
});

test('reports when the browser refuses to store the key', () => {
  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
  expect(() => saveAiKey('a@example.test', 'groq', 'a-valid-key-value')).toThrow('không cho lưu khóa');
  setItem.mockRestore();
  const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
  expect(readAiKey('a@example.test', 'groq')).toBe('');
  getItem.mockRestore();
});

test('a temporary chat key never reaches browser storage and can be removed',()=>{
 const email='review@example.test';
 saveAiKey(email,'groq','temporary-key',true);
 expect(readAiKey(email,'groq')).toBe('temporary-key');
 expect(localStorage.length).toBe(0);
 removeAiKey(email,'groq');
 expect(readAiKey(email,'groq')).toBe('');
});

import { completionUrl, connectCustom, disconnectCustom, importOpenApi } from './customAI';
import { askWebAssistant, attachAccount, getWebAssistantProviders } from './storage';
const url = 'https://api.example.com/v1/chat/completions';
test('normalizes compatible URLs and imports a local OpenAPI 3 document', () => {
  for (const value of ['https://api.example.com', 'https://api.example.com/v1/', url])
    expect(completionUrl(value)).toBe(url);
  for (const bad of [
    'http://example.org',
    'https://127.0.0.1',
    'https://key@example.com',
    'https://api.example.com/v1?key=secret',
  ])
    expect(() => completionUrl(bad)).toThrow();
  expect(
    importOpenApi(
      JSON.stringify({
        openapi: '3.1.0',
        servers: [{ url: 'https://api.example.com/v1' }],
        paths: { '/chat/completions': { post: {} } },
      }),
    ).url,
  ).toBe(url);
  expect(() => importOpenApi('{"openapi":"3.0.1","paths":{}}')).toThrow();
});
test('custom key and URL are isolated by account and are not stored on disk', async () => {
  const email = 'test@example.test';
  const old = global.fetch;
  const fetcher = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'ok' }) });
  global.fetch = fetcher;
  const id = connectCustom(email, url, 'model/mini', 'sample-test-only');
  try {
    attachAccount({ email, documents: {}, version: 1 });
    expect(getWebAssistantProviders()[0].name).toBe('api.example.com');
    await askWebAssistant(id, 'hello');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      email,
      providerId: 'custom',
      custom: { url, model: 'model/mini' },
      apiKey: 'sample-test-only',
      prompt: 'hello',
    });
    expect(localStorage.length).toBe(0);
    attachAccount({ email: 'other@example.test', documents: {}, version: 1 });
    expect(getWebAssistantProviders()).toHaveLength(0);
    await expect(askWebAssistant(id, 'hi')).rejects.toThrow();
  } finally {
    disconnectCustom(email, id);
    global.fetch = old;
    attachAccount(undefined);
  }
});

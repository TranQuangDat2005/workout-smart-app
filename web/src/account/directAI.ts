import { bridge } from './replica';

export const directProviders = [
  { id: 'groq', name: 'Groq', model: 'openai/gpt-oss-20b' },
  { id: 'openai', name: 'OpenAI', model: 'gpt-5-mini' },
  { id: 'gemini', name: 'Google Gemini', model: 'gemini-3.1-flash-lite' },
  { id: 'openrouter', name: 'OpenRouter', model: 'openai/gpt-oss-20b' },
].map((provider) => ({ ...provider, configured: false }));

export async function askDirect(
  provider: string,
  key: string,
  prompt: string,
  custom?: { url: string; model: string },
) {
  if (!bridge) throw Error('Chỉ hỗ trợ trong WorkoutSmart Sync.');
  try {
    const text = await bridge.invoke<string>('ask_provider', {
      provider,
      key,
      prompt,
      ...(custom ? { custom } : {}),
    });
    return { text };
  } catch (error) {
    throw Error(String(error));
  }
}

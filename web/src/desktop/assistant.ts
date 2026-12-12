export interface ProviderStatus {
  providerId: 'openai';
  configured: boolean;
  enabled: boolean;
  modelId: string;
  lastSuccessAtUtc?: string;
  lastErrorCode?: string;
}

export interface NativeProposal {
  id: string;
  status: 'pending';
  adjustmentKcal: number;
  reason: string;
  before?: number;
  idempotencyKey: string;
  expiresAtUtc: string;
}

export interface NativeAssistantResponse { text: string; proposal?: NativeProposal }
export interface AssistantThread {
  id: string; title: string; providerId?: string; modelId?: string; archived: boolean;
  createdAtUtc: string; updatedAtUtc: string;
}
export interface AssistantThreadMessage { id: string; sequence: number; role: 'user'|'assistant'; content: string; createdAtUtc: string }
export interface AssistantThreadDetail extends AssistantThread { messages: AssistantThreadMessage[] }

export type ProviderKind = 'openai'|'anthropic'|'gemini'|'openrouter'|'ollama'|'openai_compatible';
export interface LlmModel {
  modelId: string; displayName: string; contextWindow?: number; maxOutputTokens?: number;
  supportsTools: boolean; supportsStreaming: boolean; isDefault: boolean; source: 'builtin'|'discovered'|'custom';
}
export interface LlmProvider {
  id: string; kind: ProviderKind; name: string; baseUrl: string; enabled: boolean; isDefault: boolean;
  credentialRequired: boolean; configured: boolean; customHeaders: Record<string,string>; models: LlmModel[];
  selectedModelId?: string; lastSuccessAtUtc?: string; lastErrorCode?: string;
}
export interface SaveLlmProviderInput {
  id?: string; kind: ProviderKind; name: string; baseUrl: string; enabled: boolean; isDefault: boolean;
  credentialRequired: boolean; customHeaders: Record<string,string>; modelId: string; modelDisplayName?: string;
}
export interface ConnectionTestResult { ok: boolean; providerId: string; modelId: string }

type TauriWindow = Window & {
  __TAURI__?: { core?: { invoke<T>(command: string, args?: unknown): Promise<T> } };
};

function invoke<T>(command: string, args?: unknown): Promise<T> {
  const native = (window as TauriWindow).__TAURI__?.core?.invoke<T>;
  if (!native) return Promise.reject(new Error('Remote assistant chỉ khả dụng trong ứng dụng desktop'));
  return native(command, args);
}

export function isNativeAssistant(): boolean {
  return Boolean((window as TauriWindow).__TAURI__?.core?.invoke);
}

export function providerStatus(): Promise<ProviderStatus> { return invoke('get_provider_status'); }
export function setProviderCredential(apiKey: string): Promise<ProviderStatus> { return invoke('set_provider_credential', { input: { providerId: 'openai', apiKey } }); }
export function deleteProviderCredential(): Promise<void> { return invoke('delete_provider_credential', { input: { providerId: 'openai', confirmation: 'DELETE' } }); }
export function startRemoteAssistant(userText: string, cancellationId: string): Promise<NativeAssistantResponse> { return invoke('start_assistant_request', { input: { conversationId: crypto.randomUUID(), userText, cancellationId } }); }
export function cancelRemoteAssistant(cancellationId: string): Promise<void> { return invoke('cancel_assistant_request', { cancellationId }); }
export function confirmNativeProposal(proposal: NativeProposal): Promise<unknown> { return invoke('confirm_assistant_proposal', { proposalId: proposal.id, idempotencyKey: proposal.idempotencyKey }); }
export function rejectNativeProposal(proposalId: string): Promise<void> { return invoke('reject_assistant_proposal', { proposalId }); }

export function listLlmProviders(): Promise<LlmProvider[]> { return invoke('list_llm_providers'); }
export function saveLlmProvider(input: SaveLlmProviderInput): Promise<LlmProvider> { return invoke('save_llm_provider', { input }); }
export function setLlmCredential(providerId: string, apiKey: string): Promise<LlmProvider> { return invoke('set_llm_provider_credential', { input: { providerId, apiKey } }); }
export function deleteLlmCredential(providerId: string): Promise<void> { return invoke('delete_llm_provider_credential', { input: { providerId, confirmation: 'DELETE' } }); }
export function deleteLlmProvider(providerId: string): Promise<void> { return invoke('delete_llm_provider', { input: { providerId, confirmation: 'DELETE' } }); }
export function selectLlmModel(providerId: string, modelId: string): Promise<LlmProvider> { return invoke('select_llm_model', { input: { providerId, modelId } }); }
export function discoverLlmModels(providerId: string): Promise<LlmModel[]> { return invoke('discover_llm_models', { providerId }); }
export function testLlmProvider(providerId: string): Promise<ConnectionTestResult> { return invoke('test_llm_provider', { providerId }); }
export function listAssistantThreads(): Promise<AssistantThread[]> { return invoke('list_assistant_threads'); }
export function createAssistantThread(title?: string): Promise<AssistantThreadDetail> { return invoke('create_assistant_thread', { input: { title } }); }
export function loadAssistantThread(threadId: string): Promise<AssistantThreadDetail> { return invoke('load_assistant_thread', { threadId }); }
export function renameAssistantThread(threadId: string, title: string): Promise<AssistantThreadDetail> { return invoke('rename_assistant_thread', { input: { threadId, title } }); }
export function archiveAssistantThread(threadId: string): Promise<void> { return invoke('archive_assistant_thread', { input: { threadId } }); }
export function deleteAssistantThread(threadId: string): Promise<void> { return invoke('delete_assistant_thread', { input: { threadId, confirmation: 'DELETE' } }); }
export function recordAssistantExchange(threadId: string, userText: string, assistantText: string, providerId?: string, modelId?: string): Promise<AssistantThreadDetail> { return invoke('record_assistant_exchange', { input: { threadId, userText, assistantText, providerId, modelId } }); }
export function startRemoteAssistantV2(threadId: string, userText: string, cancellationId: string, providerId?: string, modelId?: string): Promise<NativeAssistantResponse> {
  return invoke('start_assistant_request_v2', { input: { conversationId: threadId, userText, cancellationId, providerId, modelId } });
}

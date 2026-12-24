import { Directory, File, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initLlama, type LlamaContext } from 'llama.rn';
import { financeToolNames, type FinanceToolCall } from './assistantTools';
import { assistantCapabilities, getAssistantContext } from './assistantContext';

export const assistantModels = {
  qwen3: { label: 'Qwen 3 1.7B Q4', file: 'Qwen3-1.7B-Q4_K_M.gguf', url: 'https://huggingface.co/ggml-org/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf', minimumBytes: 1_200_000_000, size: '1.28 GB' },
  qwen25: { label: 'Qwen 2.5 0.5B Q4', file: 'qwen2.5-0.5b-instruct-q4_k_m.gguf', url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf', minimumBytes: 450_000_000, size: 'about 500 MB' },
} as const;
export type AssistantModel = keyof typeof assistantModels;
const modelPreference = '@avalto/assistant-model-v1';
let selectedModel: AssistantModel = 'qwen25';
let downloadingModel = false;
export async function loadAssistantPreference() {
  const saved = await AsyncStorage.getItem(modelPreference);
  if (saved === 'qwen3' || saved === 'qwen25') { selectedModel = saved; return; }
  try {
    const device = await import('expo-device');
    selectedModel = modelForMemory(device.totalMemory);
  } catch { selectedModel = 'qwen25'; }
}
export function modelForMemory(bytes: number | null): AssistantModel {
  return bytes !== null && bytes >= 6 * 1024 ** 3 ? 'qwen3' : 'qwen25';
}
export async function selectAssistantModel(model: AssistantModel) {
  if (model === selectedModel) return;
  if (downloadingModel) throw new Error('Wait for the current download to finish before changing models.');
  await unloadLocalModel();
  await AsyncStorage.setItem(modelPreference, model);
  selectedModel = model;
}
let context: LlamaContext | null = null;
let loadingContext: Promise<LlamaContext> | null = null;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

export type ModelStatus = { downloaded: boolean; bytes: number; path: string; model: AssistantModel };

const modelDirectory = new Directory(Paths.document, 'models');
const getModelFile = () => new File(modelDirectory, assistantModels[selectedModel].file);

export function getModelStatus(): ModelStatus {
  const file = getModelFile();
  return { downloaded: file.exists && file.size >= assistantModels[selectedModel].minimumBytes, bytes: file.exists ? file.size : 0, path: file.uri, model: selectedModel };
}

export async function downloadModel(onProgress: (fraction: number) => void): Promise<void> {
  if (downloadingModel) throw new Error('A model download is already in progress.');
  const model = assistantModels[selectedModel];
  const modelFile = getModelFile();
  if (modelFile.exists && modelFile.size >= model.minimumBytes) return;
  if (!modelDirectory.exists) modelDirectory.create({ intermediates: true, idempotent: true });
  const temporary = new File(modelDirectory, `${model.file}.partial`);
  if (temporary.exists) temporary.delete();
  downloadingModel = true;
  try {
    const downloaded = await File.downloadFileAsync(model.url, temporary, { idempotent: true, onProgress: ({ bytesWritten, totalBytes }) => {
      if (totalBytes > 0) onProgress(bytesWritten / totalBytes);
    } });
    if (downloaded.size < model.minimumBytes) throw new Error('The model download was incomplete. Check your connection and try again.');
    if (modelFile.exists) modelFile.delete();
    downloaded.move(modelFile);
  } catch (error) {
    if (temporary.exists) temporary.delete();
    throw error;
  } finally { downloadingModel = false; }
}

export async function unloadLocalModel() {
  cancelScheduledModelRelease();
  if (loadingContext) {
    try { await loadingContext; } catch { return; }
  }
  if (context) { await context.release(); context = null; }
}

export function cancelScheduledModelRelease() {
  if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; }
}

export function scheduleLocalModelRelease() {
  cancelScheduledModelRelease();
  releaseTimer = setTimeout(() => { void unloadLocalModel(); }, 120_000);
}

export async function warmLocalModel() {
  if (getModelStatus().downloaded) await getContext();
}

export async function deleteDownloadedModel() {
  await unloadLocalModel();
  const modelFile = getModelFile();
  if (modelFile.exists) modelFile.delete();
}

async function getContext() {
  const modelFile = getModelFile();
  if (!modelFile.exists) throw new Error('Download the offline assistant model first.');
  if (!context) {
    if (!loadingContext) {
      loadingContext = initLlama({ model: modelFile.uri, n_ctx: selectedModel === 'qwen3' ? 4096 : 2048, n_batch: 256, n_parallel: 1, n_gpu_layers: 0, use_mlock: false })
        .then((loaded) => { context = loaded; return loaded; })
        .finally(() => { loadingContext = null; });
    }
    await loadingContext;
  }
  if (!context) throw new Error('The offline model could not be loaded.');
  return context;
}

const outputSchema = {
  type: 'object',
  properties: {
    calls: { type: 'array', maxItems: 5, items: { type: 'object', properties: {
      name: { type: 'string', enum: [...financeToolNames] },
      arguments: { type: 'object', properties: {
        name: { type: 'string' }, wallet_name: { type: 'string' }, wallet_id: { type: 'string' },
        new_name: { type: 'string' }, wallet: { type: 'string' }, type: { type: 'string' },
        title: { type: 'string' }, transaction_title: { type: 'string' }, transaction_id: { type: 'string' },
        kind: { type: 'string' }, category: { type: 'string' }, currency: { type: 'string' },
        period: { type: 'string' }, amount: { type: 'number' }, limit: { type: 'number' }, opening_balance: { type: 'number' },
      }, additionalProperties: false },
    }, required: ['name', 'arguments'] } },
    reply: { type: 'string' },
  },
  required: ['calls', 'reply'],
};

function decodeResponse(raw: string): { calls: FinanceToolCall[]; reply: string } | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try {
    const value = JSON.parse(raw.slice(start, end + 1)) as { calls?: unknown; reply?: unknown };
    if (!Array.isArray(value.calls) || value.calls.length > 5) return null;
    return { calls: value.calls as FinanceToolCall[], reply: typeof value.reply === 'string' ? value.reply : '' };
  } catch { return null; }
}

async function chatReply(message: string, history: { role: 'user' | 'assistant'; content: string }[], facts: string, onText?: (text: string) => void): Promise<string> {
  const llm = await getContext();
  const appContext = await getAssistantContext(message);
  let streamed = '';
  const response = await llm.completion({
    messages: [
      { role: 'system', content: `You are AVALTO, a warm, thoughtful personal finance companion. Speak naturally, with a little personality. Respond to the actual question in the user's language. Be concise and useful. Use the provided facts for personal finances, acknowledge missing information, and never invent balances or actions. You are chatting only. Do not output JSON or claim to change records. App context: ${appContext}\nRequest facts: ${facts || 'None'}` },
      ...history.slice(-4), { role: 'user', content: message },
    ],
    n_predict: 160, temperature: 0.65, top_p: 0.9, enable_thinking: false,
  }, ({ token }) => { streamed += token; onText?.(streamed); });
  return response.text.trim() || streamed.trim();
}

export async function planWithModel(message: string, history: { role: 'user' | 'assistant'; content: string }[]) {
  const llm = await getContext();
  const appContext = await getAssistantContext(message);
  const response = await llm.completion({
    messages: [
      { role: 'system', content: `You are AVALTO's financial assistant. Return JSON with calls and reply. Select a tool only for a requested action or data lookup. A hypothetical purchase or affordability question never records spending. Ask for missing details in reply. Never invent amounts, names, wallets or records. Use the conversation to resolve references. For general conversation return an empty calls array. ${assistantCapabilities} Additional tools: edit_wallet {wallet_id,type?,opening_balance?}, delete_budget {category,currency?}, clear_transactions {}, get_dashboard {}. Current data: ${appContext}` },
      ...history.slice(-8),
      { role: 'user', content: message },
    ],
    n_predict: 240, temperature: 0, enable_thinking: false,
    response_format: { type: 'json_schema', schema: outputSchema },
  });
  return decodeResponse(response.text);
}

export async function converseWithModel(message: string, history: { role: 'user' | 'assistant'; content: string }[], onText?: (text: string) => void) {
  return chatReply(message, history, '', onText);
}


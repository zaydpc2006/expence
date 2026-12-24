import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { supabase } from './supabase';
import { notifyFinanceChanged } from './financeUpdates';

const STORAGE_KEY = '@aznovo/sync-queue-v1';
export type SyncOperation = {
  operationId: string;
  entity: 'transaction' | 'wallet' | 'budget' | 'recurring' | 'salary-distribution';
  action: 'create' | 'update' | 'delete';
  entityId: string;
  payload: unknown;
  createdAt: string;
  attempts: number;
  state: 'pending' | 'conflict';
  lastError?: string;
};

async function readSyncQueue(): Promise<SyncOperation[]> {
  const queue = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '[]') as SyncOperation[];
  if (!Array.isArray(queue)) throw new Error('The sync queue could not be read.');
  return queue;
}

let queueWrite = Promise.resolve();
export async function getSyncQueue(): Promise<SyncOperation[]> {
  await queueWrite;
  return readSyncQueue();
}
function updateSyncQueue(update: (queue: SyncOperation[]) => SyncOperation[]) {
  const write = queueWrite.then(async () => {
    const next = update(await readSyncQueue());
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  });
  queueWrite = write.catch(() => {});
  return write;
}

export async function enqueueSyncOperation(input: Omit<SyncOperation, 'operationId' | 'createdAt' | 'attempts' | 'state'>) {
  const operation: SyncOperation = { ...input, operationId: `${Date.now()}-${Math.random().toString(36).slice(2)}`, createdAt: new Date().toISOString(), attempts: 0, state: 'pending' };
  try {
    await updateSyncQueue((queue) => [...queue, operation]);
  } catch {
    throw new Error('The change was saved locally, but the sync queue could not be updated. Check the record before retrying.');
  }
  DeviceEventEmitter.emit('aznovo-sync-queue-changed');
}

let activeSynchronization: Promise<{ status: 'complete' | 'pending' | 'conflict' | 'local'; pending: number; error?: string }> | null = null;

export function synchronizeQueue(syncUrl?: string): Promise<{ status: 'complete' | 'pending' | 'conflict' | 'local'; pending: number; error?: string }> {
  if (activeSynchronization) return activeSynchronization;
  DeviceEventEmitter.emit('aznovo-sync-state', 'syncing');
  activeSynchronization = runSynchronization(syncUrl).then((result) => {
    DeviceEventEmitter.emit('aznovo-sync-state', result);
    return result;
  }).catch((error) => {
    DeviceEventEmitter.emit('aznovo-sync-state', { status: 'error', error: error instanceof Error ? error.message : 'Synchronization failed.' });
    throw error;
  }).finally(() => { activeSynchronization = null; });
  return activeSynchronization;
}

async function runSynchronization(syncUrl?: string): Promise<{ status: 'complete' | 'pending' | 'conflict' | 'local'; pending: number; error?: string }> {
  let queue = await getSyncQueue();
  const { data: sessionData } = await supabase?.auth.getSession() ?? { data: { session: null } };
  const session = sessionData.session;
  if (!syncUrl && (!supabase || !session)) return { status: queue.some((item) => item.state === 'conflict') ? 'conflict' : queue.length ? 'local' : 'complete', pending: queue.length };
  if (supabase && session && !syncUrl) {
    const { data: remote, error } = await supabase.rpc('avalto_get_snapshot');
    if (error) throw error;
    const remoteRecords = Array.isArray(remote) ? remote as { entity: string; entityId: string; data: unknown }[] : [];
    if (!remoteRecords.length && !queue.length) {
      const keys = ['@expanssapp/wallets-v1', '@expanssapp/transactions-v1', '@expanssapp/budgets-v1', '@expanssapp/recurring-v1', '@expanssapp/salary-plan-v1', '@expanssapp/salary-distributions-v1'];
      const values = await AsyncStorage.multiGet(keys);
      const specs = [['wallet', 'wallets-v1'], ['transaction', 'transactions-v1'], ['budget', 'budgets-v1'], ['recurring', 'recurring-v1'], ['salary-distribution', 'salary-plan-v1'], ['salary-distribution', 'salary-distributions-v1']] as const;
      const records = values.flatMap(([storageKey, raw], index) => {
        if (!raw) return [];
        try {
          const value = JSON.parse(raw) as unknown;
          const entries = index === 4 ? [{ entityId: 'salary-plan', data: value }] : Array.isArray(value) ? value.map((item) => ({ entityId: (item as { id?: string }).id, data: item })) : [];
          return entries.filter((item) => item.entityId).map((item) => ({ entity: specs[index][0], entityId: item.entityId!, data: item.data }));
        } catch { return []; }
      });
      if (records.length) {
        const { error: importError } = await supabase.rpc('avalto_import_snapshot', { p_records: records });
        if (importError) throw importError;
      }
    } else if (remoteRecords.length && !queue.length) {
      const mapping: Record<string, string> = { wallet: '@expanssapp/wallets-v1', transaction: '@expanssapp/transactions-v1', budget: '@expanssapp/budgets-v1', recurring: '@expanssapp/recurring-v1' };
      for (const [entity, storageKey] of Object.entries(mapping)) {
        const rows = remoteRecords.filter((item) => item.entity === entity).map((item) => item.data);
        await AsyncStorage.setItem(storageKey, JSON.stringify(rows));
      }
      const plan = remoteRecords.find((item) => item.entity === 'salary-distribution' && item.entityId === 'salary-plan');
      if (plan) await AsyncStorage.setItem('@expanssapp/salary-plan-v1', JSON.stringify(plan.data));
      const distributions = remoteRecords.filter((item) => item.entity === 'salary-distribution' && item.entityId !== 'salary-plan').map((item) => item.data);
      await AsyncStorage.setItem('@expanssapp/salary-distributions-v1', JSON.stringify(distributions));
      notifyFinanceChanged();
    }
    queue = await getSyncQueue();
  }
  let next = [...queue];
  const persistResult = async () => {
    const original = new Set(queue.map((item) => item.operationId));
    const remaining = new Map(next.map((item) => [item.operationId, item]));
    await updateSyncQueue((current) => current.flatMap((item) => {
      if (!original.has(item.operationId)) return [item];
      const replacement = remaining.get(item.operationId);
      return replacement ? [replacement] : [];
    }));
    DeviceEventEmitter.emit('aznovo-sync-queue-changed');
  };
  for (const operation of queue) {
    if (operation.state === 'conflict') continue;
    try {
      let result: { status?: string } | null = null;
      if (syncUrl) {
        const response = await fetch(syncUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': operation.operationId }, body: JSON.stringify(operation) });
        if (response.status === 409) result = { status: 'conflict' };
        else {
          if (!response.ok) throw new Error(`Sync endpoint returned ${response.status}`);
          result = await response.json() as { status?: string };
        }
      } else {
        if (!supabase || !session) throw new Error('Sign in to synchronize financial records.');
        const { data, error } = await supabase.rpc('avalto_apply_operation', { p_operation: operation });
        if (error) throw error;
        result = data as { status?: string };
      }
      if (result?.status === 'conflict') {
        next = next.map((item) => item.operationId === operation.operationId ? { ...item, state: 'conflict', attempts: item.attempts + 1, lastError: 'Remote data changed; local record retained for conflict resolution.' } : item);
        continue;
      }
      next = next.filter((item) => item.operationId !== operation.operationId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Synchronization failed.';
      next = next.map((item) => item.operationId === operation.operationId ? { ...item, attempts: item.attempts + 1, lastError: message } : item);
      await persistResult();
      return { status: 'pending', pending: (await getSyncQueue()).length, error: message };
    }
  }
  await persistResult();
  const current = await getSyncQueue();
  return { status: current.some((item) => item.state === 'conflict') ? 'conflict' : current.length ? 'pending' : 'complete', pending: current.length, error: current.find((item) => item.lastError)?.lastError };
}

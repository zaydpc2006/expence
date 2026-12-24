import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { getSyncQueue, synchronizeQueue } from '../utils/syncQueue';
import { supabase } from '../utils/supabase';

type SyncState = 'idle' | 'syncing' | 'pending' | 'complete' | 'error' | 'conflict';
const syncUrl = process.env.EXPO_PUBLIC_SYNC_URL;

export function SyncCoordinator() {
  useEffect(() => {
    let reachable = false;
    let retryCount = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    const sync = async () => {
      if (!reachable || active || (!syncUrl && !supabase)) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = undefined; }
      active = true;
      const result = await synchronizeQueue(syncUrl).catch(() => ({ status: 'pending' as const, pending: 1 }));
      active = false;
      if (result.status === 'complete' || result.status === 'conflict' || result.status === 'local' || !result.pending) retryCount = 0;
      if (result.status === 'pending' && result.pending && reachable) {
        const delay = Math.min(300_000, 5_000 * (2 ** Math.min(retryCount, 6)));
        retryCount += 1;
        retryTimer = setTimeout(() => void sync(), delay);
      }
    };
    const unsubscribe = NetInfo.addEventListener((state) => {
      reachable = state.isInternetReachable === true;
      if (!reachable && retryTimer) { clearTimeout(retryTimer); retryTimer = undefined; }
      if (reachable) { retryCount = 0; void sync(); }
    });
    const queueListener = DeviceEventEmitter.addListener('aznovo-sync-queue-changed', () => {
      if (reachable) void sync();
    });
    const authListener = supabase?.auth.onAuthStateChange((_event, session) => { if (session && reachable) void sync(); });
    return () => { unsubscribe(); queueListener.remove(); authListener?.data.subscription.unsubscribe(); if (retryTimer) clearTimeout(retryTimer); };
  }, []);
  return null;
}

export function NetworkIndicator() {
  const [reachable, setReachable] = useState<boolean | null>(null);
  useEffect(() => NetInfo.addEventListener((state) => setReachable(state.isInternetReachable)), []);
  return <View accessibilityLabel={reachable ? 'Internet connected' : 'Internet offline'} className={`ml-2 h-2.5 w-2.5 rounded-full ${reachable ? 'bg-[#49d17d]' : 'bg-[#92929a]'}`} />;
}

export function SyncIndicator() {
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [pending, setPending] = useState(0);
  const refresh = async () => {
    let queue;
    try { queue = await getSyncQueue(); } catch { setSyncState('error'); return; }
    setPending(queue.length);
    if (queue.some((operation) => operation.state === 'conflict')) setSyncState('conflict');
    else if (queue.some((operation) => operation.lastError)) setSyncState('error');
    else if (queue.length) setSyncState('pending');
    else setSyncState(syncUrl ? 'complete' : 'idle');
  };
  useEffect(() => {
    void refresh();
    const sub = DeviceEventEmitter.addListener('aznovo-sync-queue-changed', refresh);
    const syncSub = DeviceEventEmitter.addListener('aznovo-sync-state', (result) => {
      if (result === 'syncing') { setSyncState('syncing'); return; }
      const event = result as { status?: string; pending?: number; error?: string };
      if (typeof event.pending === 'number') setPending(event.pending);
      setSyncState(event.status === 'complete' ? 'complete' : event.status === 'conflict' ? 'conflict' : event.status === 'error' ? 'error' : 'pending');
    });
    return () => { sub.remove(); syncSub.remove(); };
  }, []);
  const label = syncState === 'syncing' ? 'Synchronizing' : syncState === 'complete' ? 'All changes synced' : syncState === 'conflict' ? `${pending} sync conflict(s); local data preserved` : syncState === 'error' ? `${pending} sync change(s) will retry` : pending ? `${pending} change(s) pending synchronization` : 'Local changes are saved on this device';
  return <Pressable accessibilityLabel={label} className="ml-2 h-9 min-w-9 flex-row items-center justify-center rounded-full bg-paper/15 px-2">
    {syncState === 'syncing' ? <ActivityIndicator size="small" color="#b99aff" /> : <Feather name={syncState === 'idle' ? 'hard-drive' : syncState === 'complete' ? 'check-circle' : syncState === 'error' || syncState === 'conflict' ? 'alert-circle' : 'upload-cloud'} size={17} color={syncState === 'complete' ? '#49d17d' : syncState === 'error' || syncState === 'conflict' ? '#ffbd5c' : syncState === 'idle' ? '#c9b5ff' : '#c9b5ff'} />}
    {pending > 0 && <Text className="ml-1 text-[10px] font-semibold text-copy">{pending}</Text>}
  </Pressable>;
}

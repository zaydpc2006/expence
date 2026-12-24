import { useEffect } from 'react';
import { DeviceEventEmitter } from 'react-native';

const event = 'avalto-finance-changed';
export function notifyFinanceChanged() { DeviceEventEmitter.emit(event); }
export function useFinanceUpdates(refresh: () => void | Promise<void>) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = DeviceEventEmitter.addListener(event, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void Promise.resolve(refresh()).catch(() => {}); }, 50);
    });
    return () => { listener.remove(); if (timer) clearTimeout(timer); };
  }, [refresh]);
}

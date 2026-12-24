import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

export function WalletOverdraftModal({ message, onCancel, onConfirm }: { message: string | null; onCancel: () => void; onConfirm: () => void }) {
  const [seconds, setSeconds] = useState(5);
  const deadline = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    if (!message) { deadline.current = Number.POSITIVE_INFINITY; return; }
    deadline.current = Date.now() + 5000;
    setSeconds(5);
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 200);
    return () => clearInterval(timer);
  }, [message]);
  return <Modal visible={!!message} transparent animationType="fade" onRequestClose={onCancel}>
    <View className="flex-1 items-center justify-center bg-black/65 px-6">
      <View className="w-full max-w-md rounded-3xl bg-surface p-6">
        <Text className="text-xl font-bold text-[#ef4444]">Negative wallet balance</Text>
        <Text className="mt-3 text-base leading-6 text-copy">{message}</Text>
        <Text className="mt-2 text-sm text-copy/60">Do you want to continue with a negative balance?</Text>
        <View className="mt-5 flex-row gap-3">
          <Pressable accessibilityRole="button" onPress={onCancel} className="flex-1 items-center rounded-2xl border border-copy/20 py-3"><Text className="font-semibold text-copy">Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={seconds > 0} onPress={() => { if (seconds === 0 && Date.now() >= deadline.current) onConfirm(); }} className={`flex-1 items-center rounded-2xl bg-[#dc2626] py-3 ${seconds > 0 ? 'opacity-50' : ''}`}>
            <Text className="font-semibold text-white">{seconds > 0 ? `Confirm (${seconds}s)` : 'Confirm spending'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { assistantModels, getModelStatus, selectAssistantModel, type AssistantModel } from '../../utils/localAssistant';
import { useAppearance } from '../../utils/appearance';

export default function AssistantSettings() {
  const { accentColor, dark } = useAppearance();
  const [model, setModel] = useState(() => getModelStatus().model);
  const [busy, setBusy] = useState(false);
  async function select(id: AssistantModel) {
    if (busy || id === model) return;
    setBusy(true);
    try { await selectAssistantModel(id); setModel(id); }
    catch { Alert.alert('Couldn’t change model', 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <SafeAreaView className="flex-1 bg-ink">
    <View className="px-5 pt-3">
      <Pressable accessibilityLabel="Go back" onPress={() => router.back()} className="mb-5 h-11 w-11 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={22} color={dark ? 'white' : '#171722'} /></Pressable>
      <Text className="text-3xl font-bold text-copy">Assistant settings</Text>
      <Text className="mb-5 mt-2 text-sm text-copy/60">The initial download is selected using your device’s memory. You can change it here.</Text>
      <View className="rounded-2xl bg-surface px-4">
        {(Object.keys(assistantModels) as AssistantModel[]).map((id) => <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: model === id }} disabled={busy} onPress={() => void select(id)} className="min-h-[64px] flex-row items-center border-b border-copy/10">
          <View className="flex-1"><Text className="font-semibold text-copy">{assistantModels[id].label}</Text><Text className="mt-1 text-xs text-copy/55">{assistantModels[id].size}</Text></View>
          {model === id && <Feather name="check-circle" size={22} color={accentColor} />}
        </Pressable>)}
      </View>
    </View>
  </SafeAreaView>;
}

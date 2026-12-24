import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speechRecognition } from '../../utils/speechRecognition';
import { assistantModels, cancelScheduledModelRelease, deleteDownloadedModel, downloadModel, getModelStatus, scheduleLocalModelRelease, warmLocalModel, type ModelStatus } from '../../utils/localAssistant';
import { confirmConversation, runConversation, type ConversationResult, type ConversationState } from '../../utils/assistantConversation';
import { useAppearance } from '../../utils/appearance';
import { WalletOverdraftModal } from '../../components/WalletOverdraftModal';

type Message = { id: string; role: 'user' | 'assistant'; text: string };
const conversationKey = '@avalto/assistant-conversation-v1';
const welcome: Message = { id: 'welcome', role: 'assistant', text: 'Hi! Ask me about your finances, or ask me to record a transaction, create a wallet or set a budget.' };
const speech = speechRecognition?.ExpoSpeechRecognitionModule ?? null;

export default function AssistantPage() {
  const { dark, accentColor: purple } = useAppearance();
  const [model, setModel] = useState<ModelStatus>(() => getModelStatus());
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const dictationPrefix = useRef('');
  const recording = useRef(false);
  const [messages, setMessages] = useState<Message[]>([welcome]);
  const [conversation, setConversation] = useState<ConversationState>({});
  const [restored, setRestored] = useState(false);
  const [overdraftOpen, setOverdraftOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(conversationKey).then((raw) => {
      if (!raw || !active) return;
      const saved = JSON.parse(raw) as { messages?: Message[]; state?: ConversationState };
      if (Array.isArray(saved.messages) && saved.messages.every((m) => typeof m.text === 'string' && (m.role === 'user' || m.role === 'assistant'))) setMessages(saved.messages);
      if (saved.state && typeof saved.state === 'object') setConversation(saved.state);
    }).catch(() => {}).finally(() => { if (active) setRestored(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (restored) void AsyncStorage.setItem(conversationKey, JSON.stringify({ messages: messages.filter((item) => item.id !== 'streaming-assistant').slice(-100), state: conversation })).catch(() => {});
  }, [messages, conversation, restored]);
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!speech) return;
    const listeners = [
      speech.addListener('start', () => { recording.current = true; setListening(true); }),
      speech.addListener('end', () => { recording.current = false; setListening(false); }),
      speech.addListener('result', (event) => {
        const transcript = event.results[0]?.transcript;
        if (transcript) setDraft([dictationPrefix.current, transcript].filter(Boolean).join(' '));
      }),
      speech.addListener('error', (event) => {
        recording.current = false;
        setListening(false);
        if (event.error !== 'aborted' && event.error !== 'no-speech') Alert.alert('Voice input unavailable', event.message || 'Please try again.');
      }),
    ];
    return () => { listeners.forEach((listener) => listener.remove()); };
  }, []);

  async function toggleMicrophone() {
    if (!speech) {
      Alert.alert('Microphone unavailable', 'Install the latest AVALTO development APK and open it with Metro. Expo Go does not include voice input.');
      return;
    }
    if (recording.current || listening) { speech.stop(); return; }
    try {
      if (!speech.supportsOnDeviceRecognition()) {
        Alert.alert('Voice input unavailable', 'On-device speech recognition is not available on this phone.');
        return;
      }
      const permission = await speech.requestPermissionsAsync();
      if (!permission.granted) { Alert.alert('Microphone permission needed', 'Allow microphone access to dictate a message.'); return; }
      dictationPrefix.current = draft.trim();
      recording.current = true;
      setListening(true);
      speech.start({
        lang: Intl.DateTimeFormat().resolvedOptions().locale || 'en-US',
        interimResults: true,
        requiresOnDeviceRecognition: true,
      });
    } catch {
      recording.current = false;
      setListening(false);
      Alert.alert('Voice input unavailable', 'Check microphone permission and the installed speech language.');
    }
  }

  useFocusEffect(useCallback(() => {
    setModel(getModelStatus());
    cancelScheduledModelRelease();
    const warmup = model.downloaded ? setTimeout(() => { void warmLocalModel().catch(() => {}); }, 600) : null;
    return () => {
      if (warmup) clearTimeout(warmup);
      if (recording.current) { speech?.abort(); recording.current = false; setListening(false); }
      scheduleLocalModelRelease();
    };
  }, [model.downloaded, model.model]));

  async function download() {
    setDownloading(true); setDownloadProgress(0);
    try { await downloadModel(setDownloadProgress); setModel(getModelStatus()); }
    catch (error) { Alert.alert('Model download failed', error instanceof Error ? error.message : 'Check your connection and try again.'); }
    finally { setDownloading(false); }
  }

  async function send(text = draft, confirmed = false) {
    const prompt = text.trim();
    if ((!prompt && !confirmed) || busy || !restored) return;
    if (prompt) { setMessages((current) => [...current, { id: `${Date.now()}-u`, role: 'user', text: prompt }]); setDraft(''); }
    setBusy(true);
    try {
      const history = messages.slice(-8).map((item) => ({ role: item.role, content: item.text }));
      const response: ConversationResult = confirmed ? await confirmConversation(conversation) : await runConversation(prompt, conversation, history, (partial) => {
        setMessages((current) => {
          const id = 'streaming-assistant';
          const entry: Message = { id, role: 'assistant', text: partial };
          return current.some((item) => item.id === id) ? current.map((item) => item.id === id ? entry : item) : [...current, entry];
        });
      });
      setMessages((current) => [...current.filter((item) => item.id !== 'streaming-assistant'), { id: `${Date.now()}-a`, role: 'assistant', text: response.text }]);
      setConversation(response.state);
      if (response.state.confirmAfter && response.state.confirmation) setOverdraftOpen(true);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    } catch (error) {
      setMessages((current) => [...current.filter((item) => item.id !== 'streaming-assistant'), { id: `${Date.now()}-e`, role: 'assistant', text: error instanceof Error ? error.message : 'The offline assistant could not run.' }]);
    } finally { setBusy(false); }
  }

  function confirmDelete() {
    if (!conversation.confirmation) return;
    if (conversation.confirmAfter) { setOverdraftOpen(true); return; }
    Alert.alert('Confirm deletion', messages.at(-1)?.text ?? 'Delete this record?', [
      { text: 'Cancel', style: 'cancel', onPress: () => setConversation((current) => ({ ...current, confirmation: undefined })) },
      { text: 'Delete', style: 'destructive', onPress: () => { void send('', true); } },
    ]);
  }

  function removeModel() {
    Alert.alert('Remove offline model?', `This frees ${assistantModels[model.model].size}. You can download it again later.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void deleteDownloadedModel().then(() => setModel(getModelStatus())); } },
    ]);
  }

  return <SafeAreaView edges={['top']} className="flex-1 bg-ink">
    <View className="flex-row items-center px-4 pb-3 pt-2">
      <Pressable onPress={() => router.back()} className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface"><Feather name="arrow-left" size={20} color={dark ? 'white' : '#191722'} /></Pressable>
      <View className="flex-1"><Text className="text-xl font-bold text-copy">AVALTO assistant</Text><Text className="text-xs text-copy/50">Local model · runs on this device</Text></View>
      {model.downloaded && <Pressable onPress={removeModel} accessibilityLabel="Remove offline assistant model" className="rounded-full bg-surface px-3 py-2"><Text className="text-xs text-[#49d17d]">Offline ready · remove</Text></Pressable>}
    </View>

    {!model.downloaded ? <View className="mx-4 mb-3 rounded-2xl bg-surface p-4">
      <Text className="text-base font-semibold text-copy">Enable offline assistant</Text>
      <Text className="mt-1 text-sm leading-5 text-copy/55">Runs on this device · {assistantModels[model.model].size} download</Text>
      {downloading ? <View className="mt-3"><View className="h-2 overflow-hidden rounded-full bg-ink"><View className="h-full rounded-full bg-plum" style={{ width: `${Math.max(2, downloadProgress * 100)}%` }} /></View><Text className="mt-2 text-xs text-copy/60">Downloading {Math.round(downloadProgress * 100)}%</Text></View> : <Pressable onPress={download} className="mt-3 flex-row items-center justify-center rounded-full bg-plum py-3"><Feather name="download" size={17} color="#171020" /><Text className="ml-2 font-semibold text-on-accent">Download</Text></Pressable>}
    </View> : null}

    <ScrollView ref={scroll} className="flex-1 px-4" contentContainerClassName="gap-3 pb-4" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
      {messages.map((message) => <View key={message.id} className={`max-w-[88%] rounded-2xl px-4 py-3 ${message.role === 'user' ? 'self-end bg-plum' : 'self-start bg-surface'}`}><Text className={`text-sm leading-5 ${message.role === 'user' ? 'text-on-accent' : 'text-copy'}`}>{message.text}</Text></View>)}
      {conversation.confirmation && <Pressable onPress={confirmDelete} className="self-start rounded-full border border-[#ffbd5c] px-4 py-2"><Text className="text-sm font-semibold text-[#ffbd5c]">{conversation.confirmAfter ? 'Review balance warning' : 'Confirm delete'}</Text></Pressable>}
      {busy && <ActivityIndicator className="self-start" color={purple} />}
    </ScrollView>

    <View className="border-t border-white/10 px-3 pb-2 pt-3">
      <View className="flex-row items-end rounded-2xl bg-surface px-3 py-2">
        <TextInput value={draft} onChangeText={setDraft} editable={!busy && !listening} multiline placeholder={listening ? 'Listening…' : 'Ask me anything about your finances…'} placeholderTextColor="#777783" className="max-h-28 min-h-10 flex-1 py-2 text-copy" onSubmitEditing={() => void send()} />
        <Pressable accessibilityRole="button" accessibilityLabel={listening ? 'Stop dictation' : 'Start voice input'} disabled={busy} onPress={() => void toggleMicrophone()} className={`ml-2 h-10 w-10 items-center justify-center rounded-full ${listening ? 'bg-plum' : 'bg-ink'}`}><Feather name={listening ? 'square' : 'mic'} size={20} color={listening || !dark ? '#171020' : 'white'} /></Pressable>
        <Pressable disabled={!draft.trim() || busy || listening} onPress={() => void send()} className="ml-2 h-10 w-10 items-center justify-center rounded-full bg-plum disabled:opacity-40"><Feather name="arrow-up" size={20} color="#171020" /></Pressable>
      </View>
    </View>
    <WalletOverdraftModal message={overdraftOpen ? messages.at(-1)?.text ?? 'This spending will make your wallet negative.' : null}
      onCancel={() => { setOverdraftOpen(false); setConversation((current) => ({ ...current, confirmation: undefined, confirmAfter: undefined })); }}
      onConfirm={() => { setOverdraftOpen(false); void send('', true); }} />
  </SafeAreaView>;
}

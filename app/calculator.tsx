import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { cssInterop } from 'nativewind';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { calculatorReducer, initialCalculator, setCalculatorEntry, type CalculatorState } from '../utils/calculator';

cssInterop(SafeAreaView, { className: 'style' });

const keys = [
  ['%', 'CE', 'C', '⌫'], ['1/x', 'x²', '√x', '÷'], ['7', '8', '9', '×'],
  ['4', '5', '6', '−'], ['1', '2', '3', '+'], ['±', '0', '.', '='],
];
const memoryKeys = ['MC', 'MR', 'M+', 'M−', 'MS', 'M'];
const labels: Record<string, string> = { '%': 'Percent', CE: 'Clear entry', C: 'Clear all', '⌫': 'Backspace', '1/x': 'Reciprocal', 'x²': 'Square', '√x': 'Square root', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '±': 'Change sign', '.': 'Decimal point', '=': 'Equals', MC: 'Clear memory', MR: 'Recall memory', 'M+': 'Add to memory', 'M−': 'Subtract from memory', MS: 'Store memory', M: 'Memory list' };
const operators = ['÷', '×', '−', '+'];
type HistoryEntry = { expression: string; result: string };
type Sheet = 'menu' | 'history' | 'memory' | null;

function display(value: string) {
  if (value === 'Error' || value.includes('e')) return value;
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === undefined ? '' : '.' + fraction);
}

export default function CalculatorPage() {
  const [state, setState] = useState<CalculatorState>(initialCalculator);
  const [memory, setMemory] = useState<number[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);

  function press(key: string) {
    if (key === 'C') { setState(initialCalculator); return; }
    if (key === 'M') { setSheet('memory'); return; }
    if (memoryKeys.includes(key)) {
      const value = Number(state.entry);
      if (key === 'MC') setMemory([]);
      else if (key === 'MR' && memory.length) setState((current) => setCalculatorEntry(current, memory[0]));
      else if (Number.isFinite(value)) {
        if (key === 'MS') setMemory((current) => [value, ...current]);
        else if (key === 'M+' || key === 'M−') setMemory((current) => [(current[0] ?? 0) + (key === 'M+' ? value : -value), ...current.slice(1)]);
      }
      return;
    }
    const next = calculatorReducer(state, key);
    if (key === '=' && next.evaluated && next.repeat) {
      const { operator, operand } = next.repeat;
      const left = state.stored ?? Number(state.entry);
      setHistory((current) => [{ expression: `${display(String(left))} ${operator} ${display(String(operand))}`, result: next.entry }, ...current].slice(0, 50));
    }
    setState(next);
  }
  function goBack() { setSheet(null); if (router.canGoBack()) router.back(); else router.navigate('/pages/home'); }

  return <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-[#20232a] px-1 pb-1">
    <View className="h-[50px] flex-row items-center px-1">
      <Pressable accessibilityRole="button" accessibilityLabel="Calculator menu" onPress={() => setSheet('menu')} className="h-11 w-11 items-center justify-center rounded active:bg-[#383b43]"><Feather name="menu" size={22} color="#e7e8eb" /></Pressable>
      <Text className="ml-1.5 flex-1 text-[22px] font-semibold text-[#f3f4f6]">Standard</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Calculation history" onPress={() => setSheet('history')} className="h-11 w-11 items-center justify-center rounded active:bg-[#383b43]"><MaterialCommunityIcons name="history" size={24} color="#e7e8eb" /></Pressable>
    </View>
    <View className="min-h-[74px] flex-1 justify-end px-3 pb-1.5">
      <Text numberOfLines={1} adjustsFontSizeToFit className="text-right text-[15px] text-[#a6a9b1]">{state.stored !== null && state.operator ? display(String(state.stored)) + ' ' + state.operator : ' '}</Text>
      <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.35} className="text-right text-[56px] font-medium text-[#f8f9fb]">{display(state.entry)}</Text>
    </View>
    <View className="h-[42px] flex-row items-stretch">
      {memoryKeys.map((key) => {
        const disabled = ['MC', 'MR', 'M'].includes(key) && !memory.length;
        return <Pressable key={key} accessibilityRole="button" accessibilityLabel={labels[key]} disabled={disabled} onPress={() => press(key)} className="flex-1 items-center justify-center rounded active:bg-[#383b43]">
          <Text className={`text-[13px] font-medium ${disabled ? 'text-[#72757c]' : 'text-[#e1e2e6]'}`}>{key}</Text>
        </Pressable>;
      })}
    </View>
    <View className="flex-[4] gap-[3px]">
      {keys.map((row, index) => <View key={index} className="flex-1 flex-row gap-[3px]">
        {row.map((key) => {
          const equals = key === '=', number = /^\d$/.test(key) || key === '.' || key === '±';
          return <Pressable key={key} accessibilityRole="button" accessibilityLabel={labels[key] ?? key} onPress={() => press(key)}
            className={`flex-1 items-center justify-center rounded-[4px] border ${equals ? 'border-[#24e4e7] bg-[#24e4e7] active:bg-[#58f3f4]' : number ? 'border-[#41444b] bg-[#393c42] active:bg-[#51545b]' : 'border-[#41444b] bg-[#303339] active:bg-[#51545b]'}`}>
            {key === '⌫' ? <Feather name="delete" size={22} color="#f2f3f5" /> : <Text className={`text-[22px] ${equals ? 'font-semibold text-[#122326]' : 'font-normal text-[#f3f4f6]'}`}>{key}</Text>}
          </Pressable>;
        })}
      </View>)}
    </View>
    <Modal transparent visible={sheet !== null} animationType="fade" onRequestClose={() => setSheet(null)}>
      <View className="flex-1 justify-end bg-[#00000077]">
        <Pressable accessibilityLabel="Close panel" onPress={() => setSheet(null)} className="absolute inset-0" />
        <View className="rounded-t-[14px] bg-[#2a2d34] p-4 pb-7">
          <View className="flex-row items-center justify-between"><Text className="text-[21px] font-semibold text-[#f3f4f6]">{sheet === 'history' ? 'History' : sheet === 'memory' ? 'Memory' : 'Calculator'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setSheet(null)} className="h-11 w-11 items-center justify-center"><Feather name="x" size={21} color="#ffffff" /></Pressable></View>
          <ScrollView className="max-h-[300px]">
            {sheet === 'menu' && <Pressable accessibilityRole="button" onPress={goBack} className="border-b border-[#41444b] py-3"><Text className="text-lg text-[#f3f4f6]">Back to AVALTO</Text></Pressable>}
            {sheet === 'history' && (history.length ? history.map((item, index) => <Pressable key={index} onPress={() => { setState(setCalculatorEntry(initialCalculator, Number(item.result))); setSheet(null); }} className="border-b border-[#41444b] py-3"><Text className="py-1 text-sm text-[#aeb0ba]">{item.expression}</Text><Text className="text-lg text-[#f3f4f6]">{display(item.result)}</Text></Pressable>) : <Text className="py-1.5 text-sm text-[#aeb0ba]">No calculations yet.</Text>)}
            {sheet === 'memory' && (memory.length ? memory.map((value, index) => <Pressable key={index} onPress={() => { setState(setCalculatorEntry(state, value)); setSheet(null); }} className="border-b border-[#41444b] py-3"><Text className="text-lg text-[#f3f4f6]">{display(String(value))}</Text></Pressable>) : <Text className="py-1.5 text-sm text-[#aeb0ba]">Memory is empty.</Text>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}


import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { formatAmount, type LedgerTransaction } from '../utils/ledger';
import { useAppearance } from '../utils/appearance';
import { EChart } from './EChart';

const incomeColor = '#24b87a';
const expenseColor = '#ed5364';
export function SpendingChart({ transactions, month }: { transactions: LedgerTransaction[]; month: Date }) {
  const { dark } = useAppearance();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const year = month.getFullYear(), monthIndex = month.getMonth();
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const points = useMemo(() => {
    return transactions.filter((tx) => {
      const date = new Date(tx.date);
      return tx.currency === 'MAD' && date.getFullYear() === year && date.getMonth() === monthIndex;
    }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).map((tx) => {
      const date = new Date(tx.date);
      const x = date.getDate() + (date.getHours() * 60 + date.getMinutes()) / 1440;
      return { tx, x };
    });
  }, [transactions, year, monthIndex]);
  const option = useMemo(() => {
    const end = year === new Date().getFullYear() && monthIndex === new Date().getMonth() ? new Date().getDate() : days;
    const income: (number | null)[] = [], expense: (number | null)[] = [];
    for (let day = 1; day <= days; day++) {
      const daily = points.filter((point) => Math.floor(point.x) === day);
      income.push(day > end ? null : daily.filter((point) => point.tx.kind === 'income').reduce((sum, point) => sum + point.tx.amount, 0));
      expense.push(day > end ? null : daily.filter((point) => point.tx.kind === 'expense').reduce((sum, point) => sum + point.tx.amount, 0));
    }
    const bars = (data: (number | null)[], color: string) => ({
      type: 'bar', data, barMaxWidth: 7, barGap: '20%',
      itemStyle: { color, borderRadius: [3, 3, 0, 0] },
    });
    return {
      grid: { left: 43, right: 12, top: 15, bottom: 26 },
      xAxis: { type: 'category', data: Array.from({ length: days }, (_, i) => String(i + 1)), axisLabel: { color: dark ? '#a3a3a3' : '#666666', fontSize: 10, interval: 6 }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } },
      yAxis: { type: 'value', min: 0, axisLabel: { color: dark ? '#a3a3a3' : '#666666', fontSize: 9, formatter: (v: number) => v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : `${v}` }, splitLine: { lineStyle: { color: dark ? '#303039' : '#e4e2e9', type: 'dashed' } } },
      series: [bars(income, incomeColor), bars(expense, expenseColor)],
    };
  }, [points, days, dark, year, monthIndex]);
  const selected = points.find((point) => point.tx.id === selectedId);
  return <View>
    <View className="mt-3 flex-row gap-4"><Text className="text-xs font-semibold" style={{ color: incomeColor }}>Income</Text><Text className="text-xs font-semibold" style={{ color: expenseColor }}>Spending</Text><Text className="text-xs text-copy/55">Daily MAD</Text></View>
    <EChart height={220} option={option} onPosition={(fraction) => {
      const x = 1 + Math.max(0, Math.min(1, (fraction - 0.12) / 0.85)) * (days - 0.1);
      const nearest = points.reduce<typeof points[number] | undefined>((best, point) => !best || Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best, undefined);
      setSelectedId(nearest?.tx.id ?? null);
    }} />
    <View className="rounded-xl bg-ink px-3 py-2"><Text className="text-xs text-copy/60">{selected ? new Date(selected.tx.date).toLocaleDateString() : 'Tap the chart to inspect a transaction'}</Text>
      {selected && <Text className="mt-1 font-semibold" style={{ color: selected.tx.kind === 'income' ? incomeColor : expenseColor }}>{selected.tx.title} · {selected.tx.kind === 'income' ? '+' : '−'}{formatAmount(selected.tx.amount, 'MAD')}</Text>}
    </View>
  </View>;
}

import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { EChart } from './EChart';
import { useAppearance } from '../utils/appearance';

const colors = ['#8e60fe', '#3d91ff', '#22b982', '#f5a340', '#ef659d', '#5e72cf', '#43bfc1'];
export function AllocationChart({ items, height = 165 }: { items: { name: string; value: number }[]; height?: number }) {
  const { accentColor } = useAppearance();
  const palette = [accentColor, ...colors.slice(1)];
  const positive = items.filter((item) => item.value > 0 && Number.isFinite(item.value));
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  const option = useMemo(() => ({ color: palette, series: [{ type: 'pie', radius: ['63%', '90%'], center: ['50%', '50%'], avoidLabelOverlap: false, label: { show: false }, labelLine: { show: false }, itemStyle: { borderRadius: 4, borderWidth: 2, borderColor: 'transparent' }, data: positive.map((item) => ({ name: item.name, value: item.value })) }] }), [JSON.stringify(positive), accentColor]);
  if (!total) return null;
  return <View><EChart option={option} height={height} />
    {positive.map((item, index) => <View key={`${item.name}-${index}`} className="mt-2 flex-row items-center">
      <View style={{ backgroundColor: palette[index % palette.length], width: 10, height: 10, borderRadius: 5 }} />
      <Text className="ml-2 flex-1 text-sm text-copy/75">{item.name}</Text><Text className="text-sm font-semibold text-copy">{+(item.value / total * 100).toFixed(1)}%</Text>
    </View>)}
  </View>;
}


import { View } from 'react-native';
import { useAppearance } from '../utils/appearance';

export function ProgressBar({ value, label, warning = false }: { value: number; label: string; warning?: boolean }) {
  const { dark, accentColor } = useAppearance();
  const percent = Number.isFinite(value) ? Math.max(0, Math.min(100, value * 100)) : 0;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
    style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: dark ? '#393541' : '#e2dfe9' }}>
    {percent > 0 && <View style={{ height: '100%', width: `${percent}%`, borderRadius: 4, backgroundColor: warning ? '#ed5364' : accentColor }} />}
  </View>;
}

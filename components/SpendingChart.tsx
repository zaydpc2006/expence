import { Text, View } from 'react-native';

export function SpendingChart({ labels, values }: { labels: string[]; values: number[] }) {
  const max = Math.max(...values, 1);

  return (
    <View className="h-[190px] w-full flex-row items-end justify-between px-2 pt-5">
      {labels.map((label, index) => {
        const height = Math.max(8, (values[index] / max) * 112);
        const isLatest = index === labels.length - 1;
        return (
          <View key={`${label}-${index}`} className="h-full flex-1 items-center justify-end">
            <View className="w-5 justify-end overflow-hidden rounded-t-lg bg-[#1b1a1e]" style={{ height: 116 }}>
              <View className={`w-full rounded-t-lg ${isLatest ? 'bg-[#a67aff]' : 'bg-[#583d83]'}`} style={{ height }} />
            </View>
            <Text className="mt-2 text-[10px] text-[#99949f]">{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

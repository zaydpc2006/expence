import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const purple = '#8e60fe';

function ActionButton({ icon, label }: { icon: string; label: string }) {
  return (
    <Pressable className="h-[104px] flex-1 items-center justify-center rounded-[22px] bg-surface">
      <View className="mb-2 h-10 w-10 items-center justify-center rounded-full bg-surface-raised">
        <MaterialCommunityIcons name={icon as never} size={27} color={purple} />
      </View>
      <Text className="text-sm font-medium text-copy">{label}</Text>
    </Pressable>
  );
}

export default function TransactionsPage() {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-plum">
      <ScrollView className="flex-1 bg-ink" contentContainerClassName="pb-4">
        <View className="rounded-b-[30px] bg-plum px-5 pb-5 pt-2">
          <View className="mb-6 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <ProfileAvatar />
              <View>
                <Text className="text-base text-copy/80">Hello 👋</Text>
                <Text className="text-xl font-bold text-copy">Esther</Text>
              </View>
            </View>
            <Pressable className="h-10 w-10 items-center justify-center rounded-full bg-paper/15">
              <Ionicons name="notifications" size={25} color="white" />
              <View className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#ff6e9e]" />
            </Pressable>
          </View>
          <Text className="text-base text-copy/80">Your Plum Value</Text>
          <View className="mt-1 flex-row items-center">
            <Text className="mr-3 text-[46px] font-bold leading-[54px] tracking-tight text-copy">$142.83</Text>
            <View className="rounded-full bg-paper/15 px-3 py-2">
              <Text className="text-sm text-copy/90">$0 Available</Text>
            </View>
          </View>
        </View>

        <View className="mx-2 mt-2 flex-row items-center rounded-[24px] bg-surface px-4 py-4">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-surface-raised">
            <MaterialCommunityIcons name="cash-multiple" size={27} color={purple} />
          </View>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-copy">Pocket</Text>
            <Text className="mt-0.5 text-sm text-copy/50">Easy Access</Text>
          </View>
          <Text className="text-lg font-bold text-copy">$20.55</Text>
        </View>

        <View className="mx-2 mt-2 flex-row gap-2">
          <ActionButton icon="plus" label="Deposit" />
          <ActionButton icon="minus" label="Withdraw" />
          <ActionButton icon="fire" label="Brain" />
          <ActionButton icon="view-grid" label="Splitter" />
        </View>

        <View className="mx-2 mt-2 flex-row gap-2">
          <View className="h-[150px] flex-1 justify-between rounded-[24px] bg-plum-light p-4">
            <View className="flex-row items-start justify-between">
              <Ionicons name="flame" size={20} color="white" />
              <View className="rounded-full bg-paper px-2.5 py-1">
                <Text className="text-xs font-semibold text-ink">New</Text>
              </View>
            </View>
            <View>
              <Text className="text-base font-medium text-copy">Cash ISA</Text>
              <Text className="mt-1 text-[24px] font-bold leading-8 text-copy">5.17% AER</Text>
              <Text className="mt-1 text-xs text-copy/70">Tax-free savings</Text>
            </View>
          </View>
          <View className="h-[150px] flex-1 justify-between rounded-[24px] bg-paper p-4">
            <Ionicons name="flame" size={20} color="#000000" />
            <View>
              <Text className="text-base font-medium text-ink">Plum Interest</Text>
              <Text className="mt-1 text-[24px] font-bold leading-8 text-ink">8.11%</Text>
              <Text className="mt-1 text-xs text-muted">Variable Annual rate</Text>
            </View>
          </View>
        </View>

        <Text className="mx-4 mb-2 mt-4 text-lg font-semibold text-copy">Get Started</Text>
        <Pressable className="mx-2 flex-row items-center rounded-[24px] bg-surface px-4 py-5">
          <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface-raised">
            <MaterialCommunityIcons name="medal-outline" size={25} color={purple} />
          </View>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-copy">1P Challenge</Text>
            <Text className="mt-1 text-sm text-copy/50">Set aside $667 in a year</Text>
          </View>
          <Feather name="chevron-right" size={22} color="white" />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

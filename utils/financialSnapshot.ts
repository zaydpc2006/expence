import { Platform, Share } from 'react-native';
import { getBudgets, getRecurringPayments, getSalaryDistributions, getSalaryPlan, getWallets } from './finance';
import { getTransactions } from './ledger';

export type SnapshotRecord = {
  entity: 'wallet' | 'transaction' | 'budget' | 'recurring' | 'salary-distribution';
  entityId: string;
  data: object;
};

export async function buildFinancialSnapshot(): Promise<SnapshotRecord[]> {
  const [wallets, transactions, budgets, recurring, distributions, plan] = await Promise.all([
    getWallets(), getTransactions(), getBudgets(), getRecurringPayments(), getSalaryDistributions(), getSalaryPlan(),
  ]);
  return [
    ...wallets.map((data): SnapshotRecord => ({ entity: 'wallet', entityId: data.id, data })),
    ...transactions.map((data): SnapshotRecord => ({ entity: 'transaction', entityId: data.id, data })),
    ...budgets.map((data): SnapshotRecord => ({ entity: 'budget', entityId: data.id, data })),
    ...recurring.map((data): SnapshotRecord => ({ entity: 'recurring', entityId: data.id, data })),
    ...distributions.map((data): SnapshotRecord => ({ entity: 'salary-distribution', entityId: data.id, data })),
    { entity: 'salary-distribution', entityId: 'salary-plan', data: plan },
  ];
}

export async function exportFinancialSnapshot(): Promise<'saved' | 'shared' | 'cancelled'> {
  const json = JSON.stringify(await buildFinancialSnapshot(), null, 2);
  const name = `AVALTO-backup-${new Date().toISOString().slice(0, 10)}`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = `${name}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'saved';
  }
  const files = await import('expo-file-system/legacy');
  if (Platform.OS === 'android') {
    const permission = await files.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) return 'cancelled';
    const uri = await files.StorageAccessFramework.createFileAsync(permission.directoryUri, name, 'application/json');
    await files.writeAsStringAsync(uri, json, { encoding: files.EncodingType.UTF8 });
    return 'saved';
  }
  if (!files.cacheDirectory) throw new Error('File storage is unavailable.');
  const uri = `${files.cacheDirectory}${name}.json`;
  await files.writeAsStringAsync(uri, json, { encoding: files.EncodingType.UTF8 });
  const result = await Share.share({ url: uri, title: 'AVALTO financial backup' });
  return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
}

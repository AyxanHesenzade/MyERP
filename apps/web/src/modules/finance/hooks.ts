import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAccess } from '../../core/registry/access';
import { financeApi } from './api';
import type { Account, TransactionFilter } from './types';

export const useAccounts = () => {
  const { canRead } = useAccess('finance');
  return useQuery({ queryKey: ['finance', 'accounts'], queryFn: () => financeApi.accounts(), enabled: canRead });
};
export const useArchivedAccounts = (enabled: boolean) => useQuery({
  queryKey: ['finance', 'accounts', 'archived'], enabled, queryFn: async () => (await financeApi.accounts(true)).filter((a) => a.archivedAt),
});
export const useCategories = () => useQuery({ queryKey: ['finance', 'categories'], queryFn: financeApi.categories });
export const useSummary = (month: string) => useQuery({ queryKey: ['finance', 'summary', month], queryFn: () => financeApi.summary(month) });
export const useDebts = (all = false) => useQuery({ queryKey: ['finance', 'debts', all], queryFn: () => financeApi.debts(all) });
export const useRecurring = () => useQuery({ queryKey: ['finance', 'recurring'], queryFn: financeApi.recurring });
export const useBudgets = () => useQuery({ queryKey: ['finance', 'budgets'], queryFn: financeApi.budgets });
export const useTransactions = (filter: TransactionFilter) => useInfiniteQuery({
  queryKey: ['finance', 'transactions', filter],
  queryFn: ({ pageParam, signal }) => financeApi.transactions(filter, pageParam, signal),
  initialPageParam: null as string | null,
  getNextPageParam: (last) => last.nextCursor,
});

/** BE ilə eyni qayda: əvvəl userin şəxsi standart hesabı, sonra ortaq. */
export function defaultAccount(accounts: Account[]): Account | undefined {
  return accounts.find((a) => a.isDefault && a.visibility === 'private') ?? accounts.find((a) => a.isDefault) ?? accounts[0];
}
/** Valyuta yalnız hesablar fərqli valyutada olanda yazılır. */
export function accountOptions(accounts: Account[]) {
  const mixed = new Set(accounts.map((a) => a.currency)).size > 1;
  return accounts.map((a) => ({ label: mixed ? `${a.name}, ${a.currency}` : a.name, value: a.id }));
}

import { http } from '../../core/api/client';
import type {
  Account, AccountType, Affordance, Budget, Category, Debt, FlowKind, Recurring, RecurringInput, Summary, TransactionFilter, TransactionPage, Visibility,
} from './types';

interface Written { id: string; balance: string }

export const financeApi = {
  accounts: (all = false) => http.get<Account[]>('/finance/accounts', { all: all || undefined }),
  createAccount: (b: { name: string; type: AccountType; currency: string; visibility: Visibility }) => http.post<{ id: string }>('/finance/accounts', b),
  updateAccount: ({ id, ...b }: { id: string; name?: string; archived?: boolean; isDefault?: true }) => http.patch(`/finance/accounts/${id}`, b),
  setBalance: ({ id, actual }: { id: string; actual: string }) => http.post(`/finance/accounts/${id}/balance`, { actual }),
  categories: () => http.get<Category[]>('/finance/categories'),

  add: ({ kind, ...b }: { kind: FlowKind; amount: string; description: string; accountId: string }, key: string) =>
    http.post<Written>(kind === 'expense' ? '/finance/expenses' : '/finance/incomes', b, key),
  transfer: (b: { fromAccountId: string; toAccountId: string; amount: string; toAmount?: string }, key: string) =>
    http.post<Written>('/finance/transfers', b, key),
  transactions: (filter: TransactionFilter, cursor: string | null, signal?: AbortSignal) =>
    http.get<TransactionPage>('/finance/transactions', { ...filter, cursor }, signal),
  updateTransaction: ({ id, ...b }: { id: string; description?: string; accountId?: string; categoryId?: string | null; occurredAt?: string }) =>
    http.patch(`/finance/transactions/${id}`, b),
  voidTransaction: (id: string) => http.post(`/finance/transactions/${id}/void`),
  summary: (month: string) => http.get<Summary>('/finance/summary', { month }),

  debts: (all: boolean) => http.get<Debt[]>('/finance/debts', { all: all || undefined }),
  createDebt: (b: {
    direction: Debt['direction']; contact: string; amount: string; origin: 'cash' | 'existing' | 'credit'; accountId?: string; currency?: string;
    dueOn?: string; visibility: Visibility; note?: string;
  }) => http.post<{ id: string }>('/finance/debts', b),
  payDebt: ({ id, ...b }: { id: string; amount: string; accountId: string }, key: string) => http.post(`/finance/debts/${id}/payments`, b, key),
  writeOffDebt: (id: string) => http.post(`/finance/debts/${id}/write-off`),
  cancelDebt: (id: string) => http.post(`/finance/debts/${id}/cancel`),

  recurring: () => http.get<Recurring[]>('/finance/recurring'),
  createRecurring: (b: RecurringInput) => http.post<{ id: string }>('/finance/recurring', b),
  updateRecurring: ({ id, ...b }: { id: string; isActive?: boolean } & Partial<RecurringInput>) => http.patch(`/finance/recurring/${id}`, b),
  confirmRecurring: ({ id, ...b }: { id: string; amount: string; accountId: string }, key: string) =>
    http.post<Written & { nextRunOn: string }>(`/finance/recurring/${id}/confirm`, b, key),
  skipRecurring: (id: string, key: string) => http.post(`/finance/recurring/${id}/skip`, {}, key),

  budgets: () => http.get<Budget[]>('/finance/budgets'),
  setBudget: (b: { categoryId: string | null; amount: string }) => http.put<{ id: string }>('/finance/budgets', b),
  removeBudget: (id: string) => http.delete(`/finance/budgets/${id}`),

  canAfford: (amount: string) => http.get<Affordance>('/finance/can-afford', { amount }),
};

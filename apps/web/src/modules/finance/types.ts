export type Kind = 'income' | 'expense' | 'transfer' | 'debt_in' | 'debt_out' | 'opening' | 'adjustment';
export type FlowKind = 'income' | 'expense';
export type Visibility = 'shared' | 'private';
export type AccountType = 'cash' | 'card' | 'bank' | 'savings';

export interface Account {
  id: string; name: string; type: AccountType; currency: string; visibility: Visibility; isDefault: boolean; balance: string; archivedAt: string | null;
}
export interface Category { id: string; parentId: string | null; kind: FlowKind; name: string }
export interface Entry { accountId: string; account: string; amount: string; currency: string; categoryId: string | null; category: string | null }
export interface Transaction {
  id: string; kind: Kind; occurredAt: string; description: string | null; hasPrivateSide: boolean; recurringId?: string | null;
  debt: { id: string; contact: string } | null; entries: Entry[];
}
export interface TransactionPage { items: Transaction[]; nextCursor: string | null }
export interface TransactionFilter { from?: string; to?: string; accountId?: string; q?: string; limit?: number }
export interface Summary { month: string; totals: { currency: string; income: string; expense: string; net: string }[] }
export interface Debt {
  id: string; direction: 'payable' | 'receivable'; contact: string; principal: string; paid: string; remaining: string; currency: string;
  status: 'open' | 'overdue' | 'closed' | 'written_off'; dueOn: string | null; visibility: Visibility; note: string | null;
}
export type Frequency = 'weekly' | 'monthly' | 'yearly';
export interface Recurring {
  id: string; name: string; kind: FlowKind; accountId: string; account: string; categoryId: string | null; amount: string; currency: string;
  frequency: Frequency; interval: number; nextRunOn: string; endOn: string | null; mode: 'auto' | 'confirm'; isActive: boolean; isDue: boolean;
}
export interface RecurringInput {
  name: string; kind: FlowKind; amount: string; accountId?: string; frequency: Frequency; interval: number; nextRunOn: string;
  endOn?: string | null; mode: 'auto' | 'confirm';
}
export interface Budget { id: string; categoryId: string | null; category: string | null; amount: string; currency: string; spent: string }
export interface Affordance {
  canAfford: boolean; balance: string; reservedRecurring: string; reservedDebts: string; available: string; after: string; until: string;
  items: { name: string; amount: string; dueOn: string; type: 'recurring' | 'debt' }[]; expectedIncome: string;
}

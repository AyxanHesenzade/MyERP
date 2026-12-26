import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';

export type ItemStatus = 'owned' | 'sold' | 'disposed';
export interface Item {
  id: string; name: string; category: string | null; purchasedOn: string | null; purchasePrice: string | null; currentValue: string | null;
  currency: string; visibility: 'shared' | 'private'; status: ItemStatus; closedOn: string | null; soldPrice: string | null; note: string | null;
}
export interface ItemList { items: Item[]; totals: { currency: string; value: string }[] }
export interface NewItem {
  name: string; category?: string; purchasedOn?: string; purchasePrice?: string; currentValue?: string; visibility: 'shared' | 'private'; note?: string; payFrom?: string;
}
type Editable = Pick<Item, 'name' | 'category' | 'purchasedOn' | 'currentValue' | 'note'>;

export const assetsApi = {
  create: (b: NewItem, key: string) => http.post<{ id: string }>('/assets/items', b, key),
  update: ({ id, ...b }: { id: string } & Partial<Editable>) => http.patch(`/assets/items/${id}`, b),
  sell: ({ id, ...b }: { id: string; price: string; accountId: string; note?: string }) => http.post(`/assets/items/${id}/sell`, b),
  dispose: ({ id, ...b }: { id: string; note?: string }) => http.post(`/assets/items/${id}/dispose`, b),
};
export const useItems = (status: ItemStatus | 'all') => useQuery({
  queryKey: ['assets', status], queryFn: () => http.get<ItemList>('/assets/items', { status }),
});

import { useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';

export type Status = 'talk' | 'active' | 'done' | 'cancelled';
export interface Payment { id: string; occurredAt: string; amount: string; currency: string; account: string }
/** `paid` və `remaining` Maliyyəni görmürsənsə, `null`-dur. */
export interface Project {
  id: string; name: string; client: { id: string; name: string; phone: string | null; email: string | null };
  price: string | null; currency: string; paid: string | null; remaining: string | null; dueOn: string | null; status: Status;
  link: string | null; note: string | null; visibility: 'shared' | 'private'; payments: Payment[];
}
export interface ProjectInput {
  client: { name: string; phone?: string | null; email?: string | null }; name: string; price?: string | null; currency?: string; dueOn?: string | null;
  status?: Status; link?: string | null; note?: string | null; visibility?: 'shared' | 'private';
}
export const clientsApi = {
  create: (b: ProjectInput) => http.post<{ id: string }>('/clients/projects', b),
  update: ({ id, ...b }: { id: string } & Partial<ProjectInput>) => http.patch(`/clients/projects/${id}`, b),
  remove: (id: string) => http.delete(`/clients/projects/${id}`),
  pay: ({ id, ...b }: { id: string; amount: string; accountId: string }, key: string) => http.post(`/clients/projects/${id}/payments`, b, key),
};
export const useProjects = () => useQuery({ queryKey: ['clients', 'projects'], queryFn: () => http.get<Project[]>('/clients/projects') });

export const STATUSES: { label: string; value: Status }[] = [
  { label: 'Danışılır', value: 'talk' }, { label: 'İşlənir', value: 'active' }, { label: 'Bitib', value: 'done' }, { label: 'Ləğv olunub', value: 'cancelled' },
];
export const statusName = (v: Status) => STATUSES.find((s) => s.value === v)!.label;

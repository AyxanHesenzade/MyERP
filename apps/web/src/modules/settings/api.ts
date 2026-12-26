import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { http } from '../../core/api/client';
import type { Access } from '../../core/registry/access';

export type Role = 'admin' | 'user';
export interface Member {
  id: string; userId: string; fullName: string; login: string; role: Role; disabledAt: string | null; lastLoginAt: string | null; modules: Record<string, Access>;
}
export interface AuditItem {
  id: string; at: string; user: string | null; moduleKey: string; entity: string; entityId: string | null; action: string;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
}
export const settingsApi = {
  rename: (name: string) => http.patch('/company', { name }),
  setModule: ({ key, isEnabled }: { key: string; isEnabled: boolean }) => http.patch(`/modules/${key}`, { isEnabled }),
  createMember: (b: { fullName: string; login: string; role: Role }) => http.post<{ id: string; temporaryPassword: string }>('/members', b),
  updateMember: ({ id, ...b }: { id: string; role?: Role; disabled?: boolean; modules?: Record<string, Access> }) => http.patch(`/members/${id}`, b),
  resetPassword: (id: string) => http.post<{ temporaryPassword: string }>(`/members/${id}/reset-password`),
};
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: () => http.get<Member[]>('/members') });
export const useAudit = () => useInfiniteQuery({
  queryKey: ['audit'],
  queryFn: ({ pageParam, signal }) => http.get<{ items: AuditItem[]; nextCursor: string | null }>('/audit', { limit: 50, cursor: pageParam }, signal),
  initialPageParam: null as string | null, getNextPageParam: (last) => last.nextCursor,
});

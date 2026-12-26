import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';

export type Access = 'none' | 'read' | 'write';
export interface ModuleInfo { key: string; name: string; isEnabled: boolean; access: Access }

export const useModules = () => useQuery({ queryKey: ['modules'], queryFn: () => http.get<ModuleInfo[]>('/modules') });

export const accessOf = (list: ModuleInfo[] | undefined, key: string): Access => {
  const m = list?.find((x) => x.key === key);
  return m?.isEnabled ? m.access : 'none';
};
export function useAccess(key: string) {
  const { data } = useModules();
  const access = accessOf(data, key);
  return { canRead: access !== 'none', canWrite: access === 'write' };
}

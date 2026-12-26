import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, http, onApiError } from '../api/client';
import { setZone } from '../ui/dates';

export interface Session {
  userId: string; fullName: string; login: string; role: 'admin' | 'user'; mustChangePassword: boolean; isPlatformAdmin: boolean;
  companyId: string; companyName: string; baseCurrency: string; timezone: string;
}
const ME = ['me'];

/** Başqa userin məlumatı yaddaşda qalmasın deyə sessiya dəyişəndə hər şey silinir. */
function setSession(client: QueryClient, next: Session | null) {
  if (next) setZone(next.timezone);
  client.setQueryData(ME, next);
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
}

export function watchSession(client: QueryClient) {
  onApiError((error, path) => {
    if (error.status === 401 && path !== '/auth/login' && path !== '/auth/me') setSession(client, null);
    if (error.status !== 403) return;
    if (error.code === 'PASSWORD_CHANGE_REQUIRED') {
      client.setQueryData<Session | null>(ME, (s) => s && { ...s, mustChangePassword: true });
    } else if (path !== '/modules') void client.invalidateQueries({ queryKey: ['modules'] });
  });
}

export function useSessionQuery() {
  const client = useQueryClient();
  return useQuery({
    queryKey: ME,
    queryFn: async () => {
      const before = client.getQueryData<Session | null>(ME);
      const next = await http.get<Session>('/auth/me').catch((e) => {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      });
      if (next) setZone(next.timezone);
      // Başqa tabda başqa user daxil ola bilər.
      if (before !== undefined && before?.userId !== next?.userId) client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      return next;
    },
  });
}

/** Yalnız girişdən sonrakı ekranlarda çağırılır. */
export function useSession(): Session {
  const { data } = useSessionQuery();
  if (!data) throw new Error('Sessiya yoxdur');
  return data;
}

export function useAuth() {
  const client = useQueryClient();
  return {
    login: async (input: { login: string; password: string }) => setSession(client, await http.post<Session>('/auth/login', input)),
    logout: async () => {
      await http.post('/auth/logout').catch((e) => { if (!(e instanceof ApiError && e.status === 401)) throw e; });
      setSession(client, null);
    },
    changePassword: (input: { currentPassword: string; newPassword: string }) => http.post('/auth/password', input),
    passwordChanged: () => client.setQueryData<Session | null>(ME, (s) => s && { ...s, mustChangePassword: false }),
  };
}

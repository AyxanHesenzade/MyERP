/** Serverin verdiyi hər xəta bu tipdə gəlir. `status: 0` cavab alınmadı deməkdir. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly fields: { field: string; message: string }[] = []) {
    super(message);
    this.name = 'ApiError';
  }
  /** Serverə çatıb-çatmadığı bilinmir. */
  get uncertain() { return this.status === 0 || this.status >= 500; }
}
export const toApiError = (e: unknown): ApiError => (e instanceof ApiError ? e : new ApiError('Gözlənilməz xəta oldu, səhifəni yenilə', -1));

type Query = Record<string, string | number | boolean | null | undefined>;
interface Options { query?: Query; body?: unknown; key?: string; signal?: AbortSignal }

let listener: (error: ApiError, path: string) => void = () => {};
/** Sessiya bitəndə və hüquq dəyişəndə tətbiq bir yerdən xəbər tutur. */
export const onApiError = (fn: typeof listener) => { listener = fn; };

const lost = (method: string, key?: string) => (method === 'GET' ? 'Server cavab vermir'
  : key ? 'Server cavab vermir. Bir də bas, iki dəfə yazılmayacaq' : 'Server cavab vermədi. Yazılıb-yazılmadığını siyahıda yoxla, sonra təkrar et');

async function request<T>(method: string, path: string, { query, body, key, signal }: Options = {}): Promise<T> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const search = params.size ? `?${params}` : '';
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;

  let res: Response;
  let text: string;
  try {
    res = await fetch(`/api${path}${search}`, {
      method, headers, signal, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body),
    });
    text = await res.text();
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(lost(method, key), 0);
  }
  let data: any;
  try { data = text ? JSON.parse(text) : undefined; } catch { data = undefined; }
  if (res.ok) return data as T;

  const own = typeof data?.message === 'string' && res.status < 500 ? data.message : undefined;
  const error = new ApiError(own ?? (res.status >= 500 ? lost(method, key) : 'Sorğu alınmadı'), res.status, data?.code,
    Array.isArray(data?.fields) ? data.fields : []);
  listener(error, path);
  throw error;
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>('GET', path, { query, signal }),
  post: <T = void>(path: string, body: unknown = {}, key?: string) => request<T>('POST', path, { body, key }),
  patch: (path: string, body: unknown) => request<void>('PATCH', path, { body }),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  delete: (path: string) => request<void>('DELETE', path),
};

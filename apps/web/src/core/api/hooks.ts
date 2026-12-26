import { useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useRef, useState } from 'react';
import { toApiError, type ApiError } from './client';

interface On<R> { done?: (result: R) => void; fail?: (error: ApiError) => void }

/**
 * Yazma əməliyyatı. Cavab gələnə qədər ikinci basış nəzərə alınmır.
 * `key` eyni məlumatın təkrar cəhdində dəyişmir, məlumat dəyişəndə və ya uğurdan sonra yenisi olur.
 */
export function useAction<I, R>(fn: (input: I, key: string) => Promise<R>) {
  const client = useQueryClient();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const attempt = useRef<{ print: string; key: string }>(undefined);

  const run = async (input: I, on: On<R> = {}) => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    const print = JSON.stringify(input) ?? '';
    if (attempt.current?.print !== print) attempt.current = { print, key: crypto.randomUUID() };
    try {
      const result = await fn(input, attempt.current.key);
      attempt.current = undefined;
      void client.invalidateQueries();
      on.done?.(result);
    } catch (e) {
      const error = toApiError(e);
      if (error.uncertain || error.status === 404 || error.status === 409) void client.invalidateQueries();
      if (on.fail) on.fail(error); else message.error(error.message);
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  return { run, busy };
}

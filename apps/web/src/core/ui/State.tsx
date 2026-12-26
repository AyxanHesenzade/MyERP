import type { UseQueryResult } from '@tanstack/react-query';
import { Button, Skeleton } from 'antd';
import { Component, type ReactNode } from 'react';
import { toApiError } from '../api/client';

export function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="failed" role="alert"><p>{toApiError(error).message}</p><Button onClick={retry}>Yenidən yoxla</Button></div>;
}

/** Yüklənir → xəta → məlumat. Köhnə məlumat varsa, yenilənmə xətası onu gizlətmir. */
export function Loaded<T>({ query, rows = 3, children }: {
  query: Pick<UseQueryResult<T>, 'data' | 'isError' | 'error' | 'refetch'>; rows?: number; children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  return <Loading rows={rows} />;
}
export const Loading = ({ rows = 3 }: { rows?: number }) => (
  <div aria-busy="true" aria-label="Yüklənir" className="loading"><Skeleton active title={false} paragraph={{ rows }} /></div>
);

/** Səhifə sınanda menyu işlək qalır. */
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (!this.state.failed) return this.props.children;
    return <div className="failed" role="alert"><p>Səhifə açılmadı.</p><Button onClick={() => location.reload()}>Yenilə</Button></div>;
  }
}

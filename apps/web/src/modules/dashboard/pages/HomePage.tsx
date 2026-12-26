import { Suspense } from 'react';
import { useOpenModules } from '../../../core/registry/registry';
import type { Widget } from '../../../core/registry/types';
import { Boundary, Loading } from '../../../core/ui/State';

export default function HomePage() {
  const widgets = useOpenModules().flatMap((m) => m.widgets ?? []);
  const column = (slot: Widget['slot']) => widgets.filter((w) => w.slot === slot).sort((a, b) => a.order - b.order).map((w) => (
    <div key={w.order} className="widget" style={{ order: w.order }}><Boundary><Suspense fallback={<Loading />}><w.component /></Suspense></Boundary></div>
  ));
  return <div className="home"><h1 className="sr">Baş səhifə</h1><div className="home-main">{column('main')}</div><div className="home-side">{column('side')}</div></div>;
}

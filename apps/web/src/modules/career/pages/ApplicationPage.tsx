import { Alert, Button, Input, Select } from 'antd';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date, due, moment } from '../../../core/ui/dates';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { careerApi, useApplication, useStages } from '../api';
import { ApplicationDialog, InterviewDialog, LetterDialog } from '../forms/dialogs';
import { CONTRACT, INTERVIEW, RESULT } from '../labels';
import type { ApplicationDetail, Interview } from '../types';

export default function ApplicationPage() {
  const query = useApplication(useParams().id!);
  return (
    <div className="page">
      <p className="back"><Link to="/career">Karyera</Link></p>
      <Loaded query={query} rows={8}>{(a) => <Detail a={a} />}</Loaded>
    </div>
  );
}

type Open = { type: 'edit' | 'letter' | 'interview' } | { type: 'interview'; item: Interview };

function Detail({ a }: { a: ApplicationDetail }) {
  const { canWrite } = useAccess('career');
  const { data: stages = [] } = useStages();
  const update = useAction(careerApi.update);
  const result = useAction(careerApi.updateInterview);
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const field = (label: string, value: ReactNode) => value && <div><dt>{label}</dt><dd>{value}</dd></div>;

  return (
    <>
      <div className="page-head">
        <div><h1>{a.title}</h1><p className="muted">{a.employerName}</p></div>
        {canWrite && <div className="acts"><Button onClick={() => setOpen({ type: 'letter' })}>Məktub hazırla</Button><Button onClick={() => setOpen({ type: 'edit' })}>Düzəlt</Button></div>}
      </div>

      {a.contractType === 'unknown' && a.stage.category === 'active' && (
        <Alert type="warning" className="ask" title="VÖEN ilə işləmək mümkündürmü, soruş." description={canWrite && (
          <span className="acts">
            <Button size="small" disabled={update.busy} onClick={() => void update.run({ id: a.id, contractType: 'contractor' })}>Mümkündür</Button>
            <Button size="small" disabled={update.busy} onClick={() => void update.run({ id: a.id, contractType: 'employment' })}>Yalnız ştat</Button>
          </span>
        )} />
      )}

      <dl className="facts">
        <div><dt>Mərhələ</dt><dd>{canWrite ? (
          <Select value={a.stage.id} aria-label="Mərhələ" disabled={update.busy} loading={update.busy} onChange={(stageId) => void update.run({ id: a.id, stageId })}
            options={(stages.length ? stages : [a.stage]).map((s) => ({ label: s.name, value: s.id }))} popupMatchSelectWidth={false} className="pick" />
        ) : a.stage.name}</dd></div>
        {field('Maaş', a.offeredSalary && <Money value={a.offeredSalary} currency={a.currency} />)}
        {field('İş forması', CONTRACT[a.contractType])}
        {field('Göndərilib', a.appliedOn && date(a.appliedOn))}
        {field('Yoxla', a.nextActionOn && `${date(a.nextActionOn)}, ${due(a.nextActionOn)}`)}
        {field('Əlaqə', a.contact && (
          <>{a.contact.name}{a.contact.phone && <>, <a href={`tel:${a.contact.phone.replace(/[^\d+]/g, '')}`}>{a.contact.phone}</a></>}
            {a.contact.email && <>, <a href={`mailto:${a.contact.email}`}>{a.contact.email}</a></>}</>
        ))}
        {field('Elan', a.url && /^https?:\/\//i.test(a.url) && <a href={a.url} target="_blank" rel="noreferrer">{a.url.replace(/^https?:\/\/(www\.)?/i, '')}</a>)}
      </dl>
      {a.note && <p className="note">{a.note}</p>}

      <section className="block">
        <div className="head"><h2>Müsahibələr</h2>{canWrite && <Button size="small" onClick={() => setOpen({ type: 'interview' })}>Müsahibə əlavə et</Button>}</div>
        {a.interviews.length ? (
          <ul>
            {a.interviews.map((i) => (
              <li key={i.id} className="item">
                <span className="item-main">
                  <b>{moment(i.scheduledAt)}</b>
                  <small className="muted">{[INTERVIEW[i.type], i.place, i.note].filter(Boolean).join(', ')}</small>
                </span>
                {i.result && <span className={i.result === 'passed' ? 'plus' : i.result === 'failed' ? 'late' : 'muted'}>{RESULT[i.result]}</span>}
                {canWrite && (
                  <span className="acts">
                    <Select size="small" className="pick-small" aria-label="Nəticə" placeholder="Nəticə" allowClear value={i.result ?? undefined} disabled={result.busy}
                      onChange={(v?: Interview['result']) => void result.run({ id: i.id, result: v ?? null })}
                      options={[{ label: 'Keçdim', value: 'passed' }, { label: 'Keçmədim', value: 'failed' }, { label: 'Ləğv olundu', value: 'cancelled' }]} />
                    <Button size="small" onClick={() => setOpen({ type: 'interview', item: i })}>Düzəlt</Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="empty">Müsahibə yoxdur.</p>}
      </section>

      <section className="block">
        <h2>Gedişat</h2>
        {canWrite && <NoteForm id={a.id} />}
        <ul>
          {a.events.map((e) => <li key={e.id} className="item"><span className="item-main pre">{e.text ?? 'Müraciət yaradıldı'}</span><small className="muted">{moment(e.at)}</small></li>)}
        </ul>
      </section>

      {open?.type === 'edit' && <ApplicationDialog item={a} onClose={close} />}
      {open?.type === 'letter' && <LetterDialog applicationId={a.id} onClose={close} />}
      {open?.type === 'interview' && <InterviewDialog applicationId={a.id} item={'item' in open ? open.item : undefined} onClose={close} />}
    </>
  );
}

function NoteForm({ id }: { id: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const { run, busy } = useAction(careerApi.addNote);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    void run({ id, text: text.trim() }, { done: () => setText(''), fail: (x) => setError(x.fields[0]?.message ?? x.message) });
  };
  return (
    <form className="line-form" onSubmit={submit}>
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nə baş verdi?" aria-label="Qeyd" maxLength={2000} />
      <Button htmlType="submit" loading={busy} disabled={!text.trim()}>Yaz</Button>
      {error && <p className="late" role="alert">{error}</p>}
    </form>
  );
}

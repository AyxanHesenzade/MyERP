import { CopyOutlined } from '@ant-design/icons';
import { App, Button, DatePicker, Form, Input, Modal, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useSession } from '../../../core/auth/session';
import { fromDate, fromPicker, toDate, toPicker } from '../../../core/ui/dates';
import { copyText } from '../../../core/ui/copy';
import { Dialog } from '../../../core/ui/Dialog';
import { AmountField, Choice, compact, CurrencyField, DateField, NoteField, orNull, TextField } from '../../../core/ui/fields';
import { parseAmount } from '../../../core/ui/format';
import { Loaded } from '../../../core/ui/State';
import { careerApi, useStages, useTemplates } from '../api';
import { contractOptions, interviewOptions, languageOptions } from '../labels';
import type { Application, ApplicationInput, ContractType, Interview, InterviewType, Language, Template } from '../types';

interface Values {
  title: string; employerName: string; url?: string; stageId?: string; contractType: ContractType; offeredSalary?: string; currency: string;
  appliedOn?: Dayjs | null; nextActionOn?: Dayjs | null; note?: string; contact?: { name?: string; phone?: string; email?: string };
}

export function ApplicationDialog({ item, onClose }: { item?: Application; onClose: () => void }) {
  const { baseCurrency } = useSession();
  const { data: stages = [] } = useStages();
  const navigate = useNavigate();

  const save = async (v: Values): Promise<{ id: string } | undefined> => {
    const name = orNull(v.contact?.name);
    const salary = parseAmount(v.offeredSalary);
    const body: ApplicationInput = {
      title: v.title.trim(), employerName: v.employerName.trim(), url: orNull(v.url), contractType: v.contractType,
      offeredSalary: salary, ...(salary && { currency: v.currency }),
      appliedOn: fromDate(v.appliedOn), nextActionOn: fromDate(v.nextActionOn), note: orNull(v.note),
      contact: name ? { name, phone: orNull(v.contact?.phone), email: orNull(v.contact?.email) } : null,
    };
    if (!item) return careerApi.create(compact({ ...body, stageId: v.stageId }));
    const changed = Object.fromEntries(Object.entries(body).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(item[k as keyof ApplicationInput & keyof Application] ?? null)));
    if (Object.keys(changed).length) await careerApi.update({ id: item.id, ...changed });
    return undefined;
  };

  return (
    <Dialog<Values, { id: string } | undefined> title={item ? 'Müraciəti düzəlt' : 'Yeni müraciət'} ok={item ? 'Yadda saxla' : 'Əlavə et'} width={560}
      onClose={onClose} save={save} onDone={(r) => { if (r) void navigate(`/career/${r.id}`); }}
      initial={item ? {
        title: item.title, employerName: item.employerName, url: item.url ?? undefined, contractType: item.contractType, note: item.note ?? undefined,
        offeredSalary: item.offeredSalary ?? undefined, currency: item.currency ?? baseCurrency, appliedOn: toDate(item.appliedOn), nextActionOn: toDate(item.nextActionOn),
        contact: item.contact ? { name: item.contact.name, phone: item.contact.phone ?? undefined, email: item.contact.email ?? undefined } : undefined,
      } : { contractType: 'unknown', currency: baseCurrency, stageId: stages[0]?.id }}>
      <TextField name="title" label="Vəzifə" message="Vəzifəni yaz" max={200} autoFocus={!item} />
      <TextField name="employerName" label="Şirkət" message="Şirkətin adını yaz" max={200} />
      <Form.Item name="url" label="Elanın linki (istəyə görə)" rules={[{ pattern: /^\s*https?:\/\/\S+\s*$/i, message: 'Link http:// və ya https:// ilə başlamalıdır' }]}>
        <Input inputMode="url" autoComplete="off" placeholder="https://" />
      </Form.Item>
      {!item && (
        <Form.Item name="stageId" label="Mərhələ"><Select options={stages.map((s) => ({ label: s.name, value: s.id }))} /></Form.Item>
      )}
      <Form.Item name="contractType" label="İş forması"><Choice options={contractOptions} /></Form.Item>
      <div className="pair">
        <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => <AmountField name="offeredSalary" label="Maaş (istəyə görə)" currency={getFieldValue('currency')} optional />}</Form.Item>
        <CurrencyField base={baseCurrency} />
        <DateField name="appliedOn" label="Göndərilən tarix" />
        <DateField name="nextActionOn" label="Nə vaxt xatırlat" />
        <Form.Item name={['contact', 'name']} label="Əlaqə: ad" dependencies={[['contact', 'phone'], ['contact', 'email']]} rules={[({ getFieldValue }) => ({
          validator: (_, v) => (!v?.trim() && (getFieldValue(['contact', 'phone'])?.trim() || getFieldValue(['contact', 'email'])?.trim())
            ? Promise.reject(new Error('Adını da yaz')) : Promise.resolve()),
        })]}><Input autoComplete="off" maxLength={100} /></Form.Item>
        <TextField name={['contact', 'phone']} label="Telefon" optional max={50} />
      </div>
      <Form.Item name={['contact', 'email']} label="E-poçt" rules={[{ type: 'email', message: 'E-poçt düzgün deyil' }]}><Input inputMode="email" autoComplete="off" maxLength={200} /></Form.Item>
      <NoteField />
    </Dialog>
  );
}

export function InterviewDialog({ applicationId, item, onClose }: { applicationId: string; item?: Interview; onClose: () => void }) {
  return (
    <Dialog<{ scheduledAt: Dayjs; type: InterviewType; place?: string; note?: string }> title={item ? 'Müsahibəni düzəlt' : 'Müsahibə'} ok={item ? 'Yadda saxla' : 'Əlavə et'}
      onClose={onClose} initial={item ? { scheduledAt: toPicker(item.scheduledAt), type: item.type, place: item.place ?? undefined, note: item.note ?? undefined } : { type: 'online' }}
      save={(v) => {
        const body = { scheduledAt: fromPicker(v.scheduledAt), type: v.type, place: orNull(v.place), note: orNull(v.note) };
        return item ? careerApi.updateInterview({ id: item.id, ...body })
          : careerApi.addInterview({ id: applicationId, scheduledAt: body.scheduledAt, type: body.type, ...compact({ place: body.place, note: body.note }) });
      }}>
      <Form.Item name="scheduledAt" label="Tarix və saat" rules={[{ required: true, message: 'Tarix və saatı seç' }]}>
        <DatePicker className="wide" showTime={{ format: 'HH:mm', minuteStep: 5 }} format="DD.MM.YYYY HH:mm" />
      </Form.Item>
      <Form.Item name="type" label="Necə olacaq?"><Choice options={interviewOptions} /></Form.Item>
      <TextField name="place" label="Ünvan və ya link (istəyə görə)" optional max={500} />
      <NoteField />
    </Dialog>
  );
}

export function TemplateDialog({ item, onClose }: { item?: Template; onClose: () => void }) {
  return (
    <Dialog<{ name: string; language: Language; content: string }> title={item ? 'Şablonu düzəlt' : 'Yeni şablon'} ok="Yadda saxla" width={600} onClose={onClose}
      initial={item ?? { language: 'az' }}
      save={(v) => {
        const body = { name: v.name.trim(), language: v.language, content: v.content };
        return item ? careerApi.updateTemplate({ id: item.id, ...body }) : careerApi.createTemplate(body);
      }}>
      <TextField name="name" label="Ad" message="Şablonun adını yaz" autoFocus={!item} />
      <Form.Item name="language" label="Dil"><Select options={languageOptions} /></Form.Item>
      <Form.Item name="content" label="Mətn" rules={[{ required: true, whitespace: true, message: 'Mətni yaz' }]}
        extra="{sirket}, {vezife}, {ad} və {tarix} yazılan yer müraciətə görə dolacaq.">
        <Input.TextArea autoSize={{ minRows: 8, maxRows: 18 }} />
      </Form.Item>
    </Dialog>
  );
}

export function LetterDialog({ applicationId, onClose }: { applicationId: string; onClose: () => void }) {
  const { message } = App.useApp();
  const templates = useTemplates();
  const { run, busy } = useAction(careerApi.render);
  const [picked, setPicked] = useState<string>();
  const [text, setText] = useState<string>();
  const [error, setError] = useState('');
  const pick = (id: string) => {
    setPicked(id); setError('');
    void run({ id, applicationId }, { done: (r) => setText(r.text), fail: (e) => { setText(undefined); setError(e.message); } });
  };
  return (
    <Modal open title="Məktub" onCancel={onClose} width={600} mask={{ closable: false }} footer={[
      <Button key="close" onClick={onClose}>Bağla</Button>,
      <Button key="copy" type="primary" icon={<CopyOutlined />} disabled={!text} onClick={() => void copyText(text!).then((ok) => (ok
        ? message.success('Kopyalandı') : message.error('Kopyalanmadı, mətni əl ilə seç')))}>Kopyala</Button>,
    ]}>
      <Loaded query={templates}>{(list) => (list.length ? (
        <div className="quick">
          <label className="field"><span>Şablon</span>
            <Select value={picked} disabled={busy} loading={busy} onChange={pick} placeholder="Seç" options={list.map((t) => ({ label: t.name, value: t.id }))} />
          </label>
          {error && <p className="late" role="alert">{error}</p>}
          {text !== undefined && <label className="field"><span>Göndərməzdən əvvəl oxu, lazım olsa düzəlt</span>
            <Input.TextArea value={text} onChange={(e) => setText(e.target.value)} autoSize={{ minRows: 8, maxRows: 18 }} /></label>}
        </div>
      ) : <p className="empty">Əvvəlcə Karyera, Şablonlar bölməsində şablon yaz.</p>)}</Loaded>
    </Modal>
  );
}

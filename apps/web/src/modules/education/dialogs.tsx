import { DeleteOutlined } from '@ant-design/icons';
import { Button, Form, Select, TimePicker } from 'antd';
import type { Dayjs } from 'dayjs';
import { useSession } from '../../core/auth/session';
import { fromDate, fromTime, toDate, toTime, today } from '../../core/ui/dates';
import { Dialog } from '../../core/ui/Dialog';
import { AmountField, Choice, compact, DateField, NoteField, orNull, TextField } from '../../core/ui/fields';
import { parseAmount } from '../../core/ui/format';
import { educationApi, type Course, type Level, type Program, type Slot, type Work } from './api';
import { LEVELS, points, WEEKDAYS, ZONES, zoneName } from './labels';

const number = (v?: string | null) => parseAmount(v, { zero: true });
const TimeField = ({ name, label, required }: { name: string | (string | number)[]; label: string; required?: boolean }) => (
  <Form.Item name={name} label={label} rules={required ? [{ required: true, message: 'Saatı seç' }] : []}>
    <TimePicker className="wide" format="HH:mm" minuteStep={5} needConfirm={false} showNow={false} />
  </Form.Item>
);

export function ProgramDialog({ item, onClose }: { item?: Program; onClose: () => void }) {
  const { timezone } = useSession();
  const zones = ZONES.some((z) => z.value === (item?.timezone ?? timezone)) ? ZONES : [...ZONES, { label: item?.timezone ?? timezone, value: item?.timezone ?? timezone }];
  return (
    <Dialog<{ level: Level; name: string; school: string; period?: string; timezone: string; gpa?: string; status: Program['status'] }>
      title={item ? 'Təhsili düzəlt' : 'Yeni təhsil'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose}
      initial={item ? { ...item, period: item.period ?? undefined, gpa: item.gpa ? points(item.gpa) : undefined } : { level: 'phd', timezone, status: 'active' }}
      save={(v): Promise<unknown> => {
        const body = {
          level: v.level, name: v.name.trim(), school: v.school.trim(), period: orNull(v.period), timezone: v.timezone, gpa: number(v.gpa), status: v.status,
        };
        return item ? educationApi.updateProgram({ id: item.id, ...body }) : educationApi.createProgram(compact(body));
      }}>
      <Form.Item name="level" label="Pillə"><Select options={LEVELS} /></Form.Item>
      <TextField name="name" label="İxtisas" message="İxtisası yaz" max={200} />
      <TextField name="school" label="Universitet və ya kurs" message="Adını yaz" max={200} />
      <TextField name="period" label="İllər (istəyə görə), məsələn 2024–2026" max={40} optional />
      <Form.Item name="timezone" label="Dərs saatları hansı şəhərin vaxtı ilədir?"><Select options={zones} /></Form.Item>
      <Form.Item name="status" label="Vəziyyət"><Choice<Program['status']> options={[{ label: 'Oxuyuram', value: 'active' }, { label: 'Bitib', value: 'finished' }, { label: 'Dayanıb', value: 'dropped' }]} /></Form.Item>
      <AmountField name="gpa" label="Ümumi bal, 100-dən (istəyə görə)" zero optional max="100" />
    </Dialog>
  );
}

type SlotForm = { weekday: number; startsAt: Dayjs; endsAt: Dayjs };
export function CourseDialog({ program, item, onClose }: { program: Program; item?: Course; onClose: () => void }) {
  const { timezone } = useSession();
  return (
    <Dialog<{ name: string; teacher?: string; term?: string; link?: string; note?: string; startsOn?: Dayjs | null; endsOn?: Dayjs | null; slots?: SlotForm[] }>
      title={item ? 'Fənni düzəlt' : 'Yeni fənn'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose} width={520}
      initial={item ? {
        name: item.name, teacher: item.teacher ?? undefined, term: item.term ?? undefined, link: item.link ?? undefined, note: item.note ?? undefined,
        startsOn: toDate(item.startsOn), endsOn: toDate(item.endsOn),
        slots: item.slots.map((s) => ({ weekday: s.weekday, startsAt: toTime(s.startsAt), endsAt: toTime(s.endsAt) })),
      } : { slots: [] }}
      save={(v): Promise<unknown> => {
        const slots: Slot[] = (v.slots ?? []).map((s) => ({ weekday: s.weekday, startsAt: fromTime(s.startsAt), endsAt: fromTime(s.endsAt) }));
        const body = {
          name: v.name.trim(), teacher: orNull(v.teacher), term: orNull(v.term), link: orNull(v.link), note: orNull(v.note),
          startsOn: fromDate(v.startsOn), endsOn: fromDate(v.endsOn), slots,
        };
        return item ? educationApi.updateCourse({ id: item.id, ...body }) : educationApi.createCourse({ programId: program.id, ...compact(body) });
      }}>
      <TextField name="name" label="Fənn" message="Fənnin adını yaz" max={200} autoFocus={!item} />
      <TextField name="teacher" label="Müəllim (istəyə görə)" max={200} optional />
      <Form.Item label="Dərs günləri" extra={program.timezone === timezone ? undefined
        : `Saatı universitetin dediyi kimi yaz (${zoneName(program.timezone)} vaxtı). ${zoneName(timezone)} vaxtına sistem özü çevirir.`}>
        <Form.List name="slots">{(fields, { add, remove }) => (
          <>
            {fields.map((f) => (
              <div key={f.key} className="slot">
                <Form.Item name={[f.name, 'weekday']} label="Gün" rules={[{ required: true, message: 'Günü seç' }]}><Select options={WEEKDAYS} /></Form.Item>
                <TimeField name={[f.name, 'startsAt']} label="Başlayır" required />
                <TimeField name={[f.name, 'endsAt']} label="Bitir" required />
                <Button type="text" icon={<DeleteOutlined />} aria-label="Günü çıxar" onClick={() => remove(f.name)} />
              </div>
            ))}
            <Button onClick={() => add()}>Gün əlavə et</Button>
          </>
        )}</Form.List>
      </Form.Item>
      <TextField name="link" label="Onlayn dərsin linki (istəyə görə)" max={1000} optional />
      <TextField name="term" label="Semestr (istəyə görə), məsələn 2026–2027 payız" max={60} optional />
      <div className="pair"><DateField name="startsOn" label="Dərslər başlayır" /><DateField name="endsOn" label="Dərslər bitir" /></div>
      <NoteField />
    </Dialog>
  );
}

export function WorkDialog({ course, item, onClose }: { course: Course; item?: Work; onClose: () => void }) {
  return (
    <Dialog<{ kind: Work['kind']; title: string; dueOn?: Dayjs | null; startsAt?: Dayjs | null; weight?: string; score?: string }>
      title={item ? 'Düzəliş et' : 'İmtahan və ya tapşırıq'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose}
      initial={item ? {
        kind: item.kind, title: item.title, dueOn: toDate(item.dueOn), startsAt: item.startsAt ? toTime(item.startsAt) : undefined,
        weight: item.weight ? points(item.weight) : undefined, score: item.score ? points(item.score) : undefined,
      } : { kind: 'exam' }}
      save={(v): Promise<unknown> => {
        const body = {
          kind: v.kind, title: v.title.trim(), dueOn: fromDate(v.dueOn), startsAt: v.dueOn && v.startsAt ? fromTime(v.startsAt) : null,
          weight: number(v.weight), score: number(v.score),
        };
        return item ? educationApi.updateWork({ id: item.id, ...body }) : educationApi.createWork({ courseId: course.id, ...compact(body) });
      }}>
      <Form.Item name="kind" label="Növ"><Choice<Work['kind']> options={[{ label: 'İmtahan', value: 'exam' }, { label: 'Tapşırıq', value: 'assignment' }]} /></Form.Item>
      <TextField name="title" label="Ad, məsələn Vize, Final, Məqalə" message="Adını yaz" max={200} autoFocus={!item} />
      <div className="pair"><DateField name="dueOn" label="Tarix" /><TimeField name="startsAt" label="Saat (universitetin vaxtı)" /></div>
      <div className="pair">
        <AmountField name="weight" label="Yekundakı payı, %" optional max="100" />
        <AmountField name="score" label="Balım, 100-dən" zero optional max="100" />
      </div>
    </Dialog>
  );
}

export function ExtraLessonDialog({ course, onClose }: { course: Course; onClose: () => void }) {
  return (
    <Dialog<{ onDay: Dayjs; startsAt: Dayjs; endsAt: Dayjs }> title="Əlavə dərs" ok="Əlavə et" onClose={onClose} initial={{ onDay: toDate(today()) }}
      save={(v) => educationApi.addChange({ courseId: course.id, kind: 'extra', onDay: fromDate(v.onDay)!, startsAt: fromTime(v.startsAt), endsAt: fromTime(v.endsAt) })}>
      <DateField name="onDay" label="Tarix" required />
      <div className="pair"><TimeField name="startsAt" label="Başlayır (universitetin vaxtı)" required /><TimeField name="endsAt" label="Bitir" required /></div>
    </Dialog>
  );
}

export function GradeDialog({ course, onClose }: { course: Course; onClose: () => void }) {
  return (
    <Dialog<{ grade?: string }> title="Fənni bitir" ok="Bitir" onClose={onClose} initial={{ grade: course.grade ?? undefined }}
      save={(v) => educationApi.updateCourse({ id: course.id, status: 'finished', grade: orNull(v.grade) })}>
      <p className="muted lead">Fənn cədvəldən çıxacaq, balları qalacaq.</p>
      <TextField name="grade" label="Yekun qiymət (istəyə görə), məsələn AA və ya 85" max={20} optional autoFocus />
    </Dialog>
  );
}

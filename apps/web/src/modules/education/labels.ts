import { dayjs } from '../../core/ui/dates';
import type { Course, Level, Slot } from './api';

export const LEVELS: { label: string; value: Level }[] = [
  { label: 'Bakalavr', value: 'bachelor' }, { label: 'Magistr', value: 'master' }, { label: 'Doktorantura (PhD)', value: 'phd' }, { label: 'Kurs', value: 'course' },
];
export const levelName = (v: Level) => LEVELS.find((l) => l.value === v)!.label;
export const ZONES = [
  { label: 'Bakı', value: 'Asia/Baku' }, { label: 'İstanbul', value: 'Europe/Istanbul' }, { label: 'Berlin', value: 'Europe/Berlin' }, { label: 'London', value: 'Europe/London' },
];
export const zoneName = (v: string) => ZONES.find((z) => z.value === v)?.label ?? v;
/** 1 = bazar ertəsi. 2024-01-01 bazar ertəsi idi. */
export const weekday = (n: number) => dayjs(`2024-01-0${n}`).format('dddd');
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ label: weekday(n), value: n }));
export const slotText = (s: Slot) => `${weekday(s.weekday).toLocaleLowerCase('az')} ${s.startsAt}–${s.endsAt}`;
/** "72.50" → "72.5", "40.00" → "40" */
export const points = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v);
export const result = (c: Course) => c.grade ?? (c.average && points(c.average));

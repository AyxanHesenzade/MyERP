import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/az';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.locale('az');
export { dayjs };

/** Bütün tarixlər şirkətin saat qurşağındadır, brauzerinkində yox. */
let zone = 'Asia/Baku';
export const setZone = (value: string) => { zone = value; };

const DATE = 'YYYY-MM-DD';
const at = (iso: string) => dayjs(iso).tz(zone);
export const today = () => dayjs().tz(zone).format(DATE);
export const time = (iso: string) => at(iso).format('HH:mm');

/** Anın şirkət qurşağındakı günü. */
export const dayOf = (iso: string) => at(iso).format(DATE);
export const plusDays = (value: string, n: number) => dayjs(value).add(n, 'day').format(DATE);
export const daysLeft = (value: string) => dayjs(value).diff(dayjs(today()), 'day');
const sameYear = (value: string) => value.slice(0, 4) === today().slice(0, 4);

export function day(iso: string): string {
  const d = at(iso).format(DATE);
  const n = daysLeft(d);
  if (n === 0) return 'Bu gün';
  if (n === -1) return 'Dünən';
  if (n === 1) return 'Sabah';
  return dayjs(d).format(sameYear(d) ? 'D MMMM, dddd' : 'D MMMM YYYY, dddd');
}
/** "2026-12-31" → "31 dekabr" */
export const date = (value: string) => dayjs(value).format(sameYear(value) ? 'D MMMM' : 'D MMMM YYYY');
export const moment = (iso: string) => `${day(iso)}, ${time(iso)}`;
export const monthName = (month: string) => dayjs(`${month}-01`).format('MMMM');

export function due(value: string): string {
  const n = daysLeft(value);
  if (n === 0) return 'bu gün';
  if (n === 1) return 'sabah';
  return n > 0 ? `${n} gün qalıb` : `${-n} gün gecikir`;
}
export const monthRange = (month: string) => ({ from: `${month}-01`, to: dayjs(`${month}-01`).endOf('month').format(DATE) });

/** Tarix seçən sahə yalnız divar saatını bilir: göstərəndə və göndərəndə qurşaq burada nəzərə alınır. */
export const toPicker = (iso: string) => dayjs(at(iso).format('YYYY-MM-DDTHH:mm'));
export const fromPicker = (v: Dayjs) => dayjs.tz(v.format('YYYY-MM-DDTHH:mm'), zone).toISOString();
export const toDate = (value?: string | null) => (value ? dayjs(value) : undefined);
/** "18:30" kimi divar saatı, qurşaqsız. */
export const toTime = (value: string) => dayjs(`2024-01-01T${value}`);
export const fromTime = (v: Dayjs) => v.format('HH:mm');
export const fromDate = (v?: Dayjs | null) => v?.format(DATE) ?? null;

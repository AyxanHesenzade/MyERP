/** Gün `YYYY-MM-DD` mətnidir, şirkətin saat qurşağı ilə. Hesab UTC ilə aparılır ki, kompüterin qurşağı təsir etməsin. */
export type Frequency = 'weekly' | 'monthly' | 'yearly';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const parts = (day: string) => day.split('-').map(Number) as [number, number, number];

export const dayIn = (timezone: string, at = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export function addDays(day: string, n: number): string {
  const [y, m, d] = parts(day);
  return iso(new Date(Date.UTC(y, m - 1, d + n)));
}

/** `anchor` ayın əsl günüdür: 31 fevralda 28 olur, martda yenə 31. */
export function addMonths(day: string, n: number, anchor = parts(day)[2]): string {
  const [y, m] = parts(day);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(anchor, last))));
}

export const nextDate = (day: string, frequency: Frequency, interval: number, anchor?: number | null) =>
  frequency === 'weekly' ? addDays(day, 7 * interval)
    : addMonths(day, frequency === 'yearly' ? 12 * interval : interval, anchor ?? undefined);

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
export const monthEnd = (day: string) => addDays(addMonths(monthStart(day), 1), -1);

/** Divar saatını (`18:30`) həmin qurşaqda dəqiq ana çevirir. */
export function instantOf(day: string, time: string, timezone: string): Date {
  const guess = new Date(`${day}T${time}:00Z`);
  const shown = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(guess);
  const p = (type: string) => Number(shown.find((x) => x.type === type)!.value);
  const offset = Date.UTC(p('year'), p('month') - 1, p('day'), p('hour'), p('minute')) - guess.getTime();
  return new Date(guess.getTime() - offset);
}

/** Gündəlik yazının vaxtı: həmin gün saat 12, hələ çatmayıbsa, indi. */
export const noonOf = (day: string, timezone: string) =>
  new Date(Math.min(instantOf(day, '12:00', timezone).getTime(), Date.now()));

export const showDay = (day: string) => day.split('-').reverse().join('.');
export function showNear(day: string, today: string): string {
  if (day === today) return 'Bu gün';
  if (day === addDays(today, 1)) return 'Sabah';
  return showDay(day);
}

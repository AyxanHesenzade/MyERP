/** Pul mətndir, hesab qəpiklə və BigInt ilə aparılır. */
export function toCents(value: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!m) return 0n;
  const cents = BigInt(m[2]!) * 100n + BigInt((m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}
export function fromCents(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}
export const unsigned = (value: string) => value.replace('-', '');
export const subtract = (a: string, b: string) => fromCents(toCents(a) - toCents(b));

export interface Total { currency: string; value: string }
/** Valyutalar bir-birinə qatılmır. Heç nə yoxdursa, `base` üzrə sıfır. */
export function totals(rows: Total[], base: string): Total[] {
  const map = new Map<string, bigint>();
  if (!rows.length || rows.some((r) => r.currency === base)) map.set(base, 0n);
  for (const r of rows) map.set(r.currency, (map.get(r.currency) ?? 0n) + toCents(r.value));
  return [...map].map(([currency, cents]) => ({ currency, value: fromCents(cents) }));
}
/** Yalnız zolağın eni üçün: 0-100. */
export function percent(part: string, whole: string): number {
  const w = toCents(whole);
  if (w <= 0n) return toCents(part) > 0n ? 100 : 0;
  return Math.min(100, Math.max(0, Number((toCents(part) * 1000n) / w) / 10));
}

export function format(value: string, sign = false): string {
  const [whole, part = ''] = value.replace('-', '').split('.');
  const text = `${whole!.replace(/\B(?=(\d{3})+$)/g, '\u00a0')}.${part.padEnd(2, '0')}`;
  return value.startsWith('-') ? `−${text}` : sign && /[1-9]/.test(value) ? `+${text}` : text;
}
/** "6,50" və "1 200" → "6.50" və "1200.00"; səhvdirsə null. */
export function parseAmount(raw: string | null | undefined, opts: { signed?: boolean; zero?: boolean } = {}): string | null {
  const v = (raw ?? '').replace(/\s/g, '').replace('−', '-').replace(',', '.');
  if (!(opts.signed ? /^-?\d{1,12}(\.\d{1,2})?$/ : /^\d{1,12}(\.\d{1,2})?$/).test(v)) return null;
  return opts.zero || /[1-9]/.test(v) ? fromCents(toCents(v)) : null;
}

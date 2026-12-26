/** Pul hesabı qəpiklə, BigInt ilə aparılır. `number` işlədilmir. */
export function toCents(value: string): bigint {
  const m = /^(-?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value);
  if (!m) throw new Error(`Səhv məbləğ: ${value}`);
  const cents = BigInt(m[2]!) * 100n + BigInt((m[3] ?? '').padEnd(2, '0'));
  return m[1] ? -cents : cents;
}

export function fromCents(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

export const negate = (value: string) => fromCents(-toCents(value));

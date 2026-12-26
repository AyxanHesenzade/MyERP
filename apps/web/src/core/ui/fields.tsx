import { Checkbox, DatePicker, Form, Input, Segmented, Select } from 'antd';
import { today } from './dates';
import { format, parseAmount, toCents } from './format';

interface AmountProps {
  name?: string; label?: string; currency?: string | null; max?: string; signed?: boolean; zero?: boolean; optional?: boolean; autoFocus?: boolean;
}
export function AmountField({ name = 'amount', label = 'Məbləğ', currency, max, signed, zero, optional, autoFocus }: AmountProps) {
  return (
    <Form.Item name={name} label={label} rules={[{
      validator: (_, raw?: string | null) => {
        if (optional && !raw?.trim()) return Promise.resolve();
        const v = parseAmount(raw, { signed, zero });
        if (!v) return Promise.reject(new Error('Rəqəm yaz, məsələn 6 və ya 6.50'));
        if (max && toCents(v) > toCents(max)) return Promise.reject(new Error(`Ən çoxu ${format(max)} ${currency ?? ''}`));
        return Promise.resolve();
      },
    }]}>
      <Input autoFocus={autoFocus} inputMode={signed ? 'text' : 'decimal'} autoComplete="off" suffix={currency ?? undefined} />
    </Form.Item>
  );
}

export function TextField({ name, label, message, max = 100, autoFocus, optional }: {
  name: string | string[]; label: string; message?: string; max?: number; autoFocus?: boolean; optional?: boolean;
}) {
  return (
    <Form.Item name={name} label={label} rules={optional ? [] : [{ required: true, whitespace: true, message }]}>
      <Input autoFocus={autoFocus} autoComplete="off" maxLength={max} />
    </Form.Item>
  );
}
export const NoteField = ({ label = 'Qeyd (istəyə görə)', max = 500 }: { label?: string; max?: number }) => (
  <Form.Item name="note" label={label}><Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={max} /></Form.Item>
);
export const DateField = ({ name, label, required, past }: { name: string; label: string; required?: boolean; past?: boolean }) => (
  <Form.Item name={name} label={label} rules={required ? [{ required: true, message: 'Tarixi seç' }] : []}>
    <DatePicker className="wide" format="DD.MM.YYYY" disabledDate={past ? (d) => d.format('YYYY-MM-DD') > today() : undefined} />
  </Form.Item>
);
export const PrivateField = () => (
  <Form.Item name="private" valuePropName="checked"><Checkbox>Yalnız mən görüm</Checkbox></Form.Item>
);
export const visibility = (isPrivate?: boolean) => (isPrivate ? 'private' as const : 'shared' as const);

const CURRENCIES = ['AZN', 'USD', 'EUR', 'TRY', 'RUB', 'GBP'];
export function CurrencyField({ base, label = 'Valyuta' }: { base: string; label?: string }) {
  return (
    <Form.Item name="currency" label={label}>
      <Select options={[...new Set([base, ...CURRENCIES])].map((c) => ({ label: c, value: c }))} />
    </Form.Item>
  );
}

/** Az və qısa seçim düymə kimi, çox seçim siyahı kimi göstərilir. */
export function Choice<T extends string>({ value, onChange, options, label, id, block = true }: {
  value?: T; onChange?: (v: T) => void; options: { label: string; value: T }[]; label?: string; id?: string; block?: boolean;
}) {
  const short = options.length <= 4 && options.reduce((n, o) => n + o.label.length + 4, 0) <= 42;
  return short
    ? <Segmented<T> id={id} block={block} value={value as T} onChange={onChange} options={options} aria-label={label} />
    : <Select<T> id={id} className={block ? 'wide' : 'pick'} value={value} onChange={onChange} options={options} aria-label={label} />;
}

/** Boş sətir göndərilmir, sahə təmizlənir. */
export const orNull = (v?: string | null) => v?.trim() || null;
/** POST sxemlərində `null` yox, sahənin olmaması gözlənilir. */
export function compact<T extends object>(body: T): { [K in keyof T]?: NonNullable<T[K]> } {
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null && v !== undefined)) as never;
}

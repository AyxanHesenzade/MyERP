import { z } from 'zod';

/** Modulların ortaq sahələri. Pul mətn kimi gəlir: "6", "6.50" və ya "6,50". */
const decimal = z.string().trim().transform((v) => v.replace(',', '.'));
export const amount = decimal.pipe(z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Rəqəm yaz, məsələn 6 və ya 6.50')
  .refine((v) => /[1-9]/.test(v), 'Sıfırdan böyük olmalıdır'));
export const signed = decimal.pipe(z.string().regex(/^-?\d{1,12}(\.\d{1,2})?$/, 'Rəqəm yaz, məsələn 412 və ya 412.50'));
export const positiveOrZero = decimal.pipe(z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Rəqəm yaz, məsələn 412 və ya 412.50'));
export const id = z.uuid();
export const at = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
export const day = z.iso.date('Tarix səhvdir')
  .refine((v) => v >= '1950-01-01' && v < '2100-01-01', 'Tarix səhvdir');
export const text = (max = 500) => z.string().trim().min(1, 'Boş olmaz').max(max, `Ən çox ${max} simvol`);
export const currency = z.string().regex(/^[A-Z]{3}$/, 'Məsələn: AZN');
export const visibility = z.enum(['shared', 'private']);
export const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
export const idempotencyKey = z.string().min(8).max(100).optional();

export type In<S extends z.ZodType> = z.infer<S>;

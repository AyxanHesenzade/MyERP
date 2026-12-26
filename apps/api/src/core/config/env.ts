import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().default(5432),
  DB_NAME: z.string().min(1).default('postgres'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  APP_TIMEZONE: z.string().default('Asia/Baku'),
});

/** Vercel bunu özü qoyur. */
export const ON_VERCEL = !!process.env.VERCEL;

export type Env = z.infer<typeof schema>;

export function loadEnv(): Env {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    // Yalnız sahə adları göstərilir, dəyərlər yox.
    const fields = result.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`.env-də boş və ya səhv sahələr: ${fields}`);
  }
  return result.data;
}

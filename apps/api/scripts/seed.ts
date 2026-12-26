import { hash } from '@node-rs/argon2';
import { z } from 'zod';
import { loadEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { seed } from '../src/seed/initial.js';

const env = loadEnv();
const admin = z.object({
  ADMIN_LOGIN: z.string().trim().toLowerCase().min(3).regex(/^\S+$/),
  ADMIN_PASSWORD: z.string().min(10),
}).safeParse(process.env);
if (!admin.success) {
  console.error('.env-də səhv sahələr:', admin.error.issues.map((i) => i.path.join('.')).join(', '));
  process.exit(1);
}

const { sql, db } = createDb(env, 1);
try {
  const created = await seed(db, {
    login: admin.data.ADMIN_LOGIN,
    passwordHash: await hash(admin.data.ADMIN_PASSWORD),
  });
  console.log(created ? 'İlk məlumat yazıldı' : 'Admin artıq var, heç nə dəyişmədi');
} finally {
  await sql.end();
}

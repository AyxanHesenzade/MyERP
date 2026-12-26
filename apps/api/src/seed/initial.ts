import { eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { accounts, categories } from '../modules/finance/db/schema.js';
import { companies, companyModules, memberships, modules, users } from '../core/db/schema.js';

const EXPENSE = ['Ərzaq', 'Nəqliyyat', 'Ev və kommunal', 'Telefon və internet', 'Təhsil', 'Əyləncə', 'Digər'];
const INCOME = ['Maaş', 'Əlavə iş'];

/** İlk admin yoxdursa, başlanğıc məlumatı yazır. Varsa, heç nəyə toxunmur. */
export async function seed<T extends PgQueryResultHKT>(
  db: PgDatabase<T>,
  admin: { login: string; passwordHash: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: users.id }).from(users).where(eq(users.isPlatformAdmin, true)).limit(1);
    if (existing.length) return false;

    const [user] = await tx.insert(users).values({
      fullName: 'Ayxan', login: admin.login, passwordHash: admin.passwordHash, isPlatformAdmin: true,
    }).returning({ id: users.id });
    const [company] = await tx.insert(companies).values({ name: 'Ayxan MMC' }).returning({ id: companies.id });
    const companyId = company!.id;
    const createdBy = user!.id;

    await tx.insert(memberships).values({ companyId, userId: createdBy, role: 'admin' });
    await tx.insert(modules).values({ key: 'finance', name: 'Maliyyə', version: '1.0.0' }).onConflictDoNothing();
    await tx.insert(companyModules).values({ companyId, moduleKey: 'finance' });
    await tx.insert(accounts).values([
      { companyId, createdBy, name: 'Nağd', type: 'cash', isDefault: true, sortOrder: 1 },
      { companyId, createdBy, name: 'Kart', type: 'card', sortOrder: 2 },
    ]);
    await tx.insert(categories).values([
      ...EXPENSE.map((name) => ({ companyId, createdBy, name, kind: 'expense' as const })),
      ...INCOME.map((name) => ({ companyId, createdBy, name, kind: 'income' as const })),
    ]);
    return true;
  });
}

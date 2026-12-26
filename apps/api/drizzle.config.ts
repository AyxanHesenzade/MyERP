import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/core/db/schema.ts', './src/modules/*/db/schema.ts'],
  out: './drizzle',
  casing: 'snake_case',
  schemaFilter: ['core', 'finance', 'clients', 'career', 'education', 'learning', 'assets', 'goals'],
});

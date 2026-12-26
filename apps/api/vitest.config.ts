import { defineConfig } from 'vitest/config';

// Hər test faylı öz Postgres-ini (PGlite) qaldırır: hamısı bir anda başlayanda kompüter yavaşlayır.
export default defineConfig({ test: { maxWorkers: 4, hookTimeout: 60_000, testTimeout: 30_000 } });

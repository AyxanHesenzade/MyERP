import { WEB_DIST } from '../src/core/web/web.js';
import { ADMIN, PASSWORD, startApp } from './app.js';

/** Brauzer sınağı üçün: yaddaşda baza, Supabase-ə toxunmur. Dayananda hər şey silinir. */
const port = Number(process.env.MEMORY_PORT ?? 3100);
const app = await startApp(port, 'api', WEB_DIST);
await app.activate(ADMIN.login, ADMIN.password).catch(() => {});
console.log(`http://127.0.0.1:${port}/api  login: ${ADMIN.login}  parol: ${ADMIN.password} və ya ${PASSWORD}`);

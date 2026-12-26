# Vercel-ə çıxarmaq

Son yenilənmə: 26.12.2026. Bir GitHub reposu, içindən iki Vercel layihəsi.

| | FE | BE |
|---|---|---|
| Layihənin adı | `ayxan-erp` | `ayxan-erp-api` |
| Root Directory | `apps/web` | `apps/api` |
| Ayar faylı | `apps/web/vercel.json` | `apps/api/vercel.json` |

Brauzer yalnız FE ünvanını görür. `/api/...` sorğularını Vercel BE-yə ötürür, ona görə cookie eyni saytda qalır və CORS lazım deyil.

## BE layihəsinin dəyişənləri (Production)

| Ad | Dəyər |
|---|---|
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | `apps/api/.env`-dəki ilə eyni |
| `DB_PORT` | `6543` (transaction pooler; kompüterdə 5432 qalır). 5432 yazılsa, `EMAXCONNSESSION` xətası ilə 500 verir |
| `CRON_SECRET` | Uzun təsadüfi mətn, ən azı 16 simvol |
| `VAPID_PRIVATE_KEY` | Bildiriş açarı, `apps/api/.env`-dəki ilə eyni. Dəyişsə, cihazlarda bildirişi yenidən açmaq lazımdır |

`ADMIN_LOGIN`, `ADMIN_PASSWORD` və `PORT` ora yazılmır.

## Addımlar

1. Kodu private GitHub reposuna göndər. `.env` `.gitignore`-dadır.
2. Vercel-də əvvəl BE layihəsini yarat, dəyişənləri yaz, deploy et. `https://ayxan-erp-api-blue.vercel.app/api/health` `{"status":"ok"}` verməlidir.
3. Ünvan başqa cür alınıbsa, `apps/web/vercel.json`-da `destination`-u dəyiş.
4. FE layihəsini yarat və deploy et.

Yeni migration: əvvəl kompüterdə `pnpm db:migrate`, sonra `git push`. Bu əmr yeni modulları da bazaya yazır.

## Kompüterdəkindən fərqi

- Avtomatik işləri cron çağırır: `/api/jobs/run`, hər gecə 00:00-00:59 Bakı vaxtı (pulsuz planda dəqiqəsi təxminidir).
- Səhər bildirişi: `/api/jobs/morning`, hər gün 08:00-08:59 Bakı vaxtı. Kompüterdəki BE onu göndərmir.
- Backup yazılmır. Lazım olanda kompüterdə `pnpm db:backup`.

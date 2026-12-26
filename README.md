# AyxanERP

Şəxsi ERP: maliyyə, karyera, əmlak və hədəflər bir şirkətin şöbələri kimi idarə olunur. Evdə vebdən, çöldə Telegramdan işlədilir.

Son yenilənmə: 26.12.2026. Bu fayl ümumi mənzərəni verir, detallar [docs/](docs/) qovluğundadır.

## 1. Hazırkı vəziyyət

| Hissə | Yer | Vəziyyət |
|---|---|---|
| BE | `apps/api` | Maliyyə, müştərilər, karyera, təhsil, əmlak, hədəflər |
| FE | `apps/web` | Bütün bu şöbələrin ekranları |
| DB | `apps/api/drizzle` | Supabase, migration 0000-0004 |
| Vercel | [docs/deploy.md](docs/deploy.md) | Canlıdır: https://ayxan-erp.vercel.app |
| Telegram bot | | Yalnız dizayn var |

İşə salmaq: `pnpm app`, sonra http://127.0.0.1:3000.

## 2. Arxitektura

Modullu monolit: bir BE prosesi, içində bir-birindən ayrılmış modullar. Sxem hədəfi göstərir, hazır olan hissələr yuxarıdakı cədvəldədir.

```
 Veb (React)      Telegram        Cron / Event
     |               |                 |
  REST API      Bot adapter      Agent runtime (mərhələ 2)
     |               |                 |
     +---------------+-----------------+
                     |
             Modul servisləri      bütün biznes qaydaları burada
                     |
            Supabase PostgreSQL
```

**Əsas qayda:** biznes qaydası yalnız modulun servisində yazılır. Veb, Telegram və agent eyni servisi çağırır.

| Hissə | Seçim | Status |
|---|---|---|
| BE | NestJS, TypeScript | qurulub |
| ORM | Drizzle | qurulub |
| Baza | Supabase, yalnız PostgreSQL kimi | qurulub |
| Repo | pnpm workspace | qurulub |
| Test | Vitest, PGlite | qurulub |
| FE | React, Vite, Ant Design, TanStack Query | təklif |

## 3. Qovluqlar

```
AyxanERP/
  apps/
    api/
      src/core/         config, db, health; sonra auth, registry, events, telegram
      src/modules/      şöbələr: hazırda yalnız finance (db sxemi)
      src/seed/         ilk məlumat
      drizzle/          migration-lar
      scripts/          check, migrate, seed
      test/             baza qaydalarının testləri
    web/                FE (boş)
  packages/shared/      FE və BE-nin ortaq tipləri (boş)
  docs/baza/            sxem sənədləri
  docs/dizayn/          interfeys dizaynı
  backups/              git-ə düşmür
```

## 4. Core və modullar

- **Core** heç bir şöbəni tanımır. Burada hamıya lazım olan hissələr var: userlər, şirkətlər, hüquqlar, modul reyestri, event-lər, bildirişlər, audit.
- **Modul** bir şöbədir. Özünü core-a manifestlə təqdim edəcək: ad, hüquqlar, event-lər, Telegram formaları, cron işləri.
- Hər modulun ayrıca Postgres sxemi var.
- Modul başqa modulun cədvəlinə birbaşa toxunmur: ya onun servisini çağırır, ya da event işlədir.
- Yeni şöbə əlavə olunanda mövcud modulların kodu dəyişmir.

**Yeni şöbə:** `apps/api/src/modules/<ad>` və `apps/web/src/modules/<ad>` yazılır, manifestlər reyestrə əlavə olunur, migration işə salınır, admin modulu aktiv edir.

## 5. Baza qaydaları

- Şöbə məlumatının əsası şirkətdir: `company_id` ilə ayrılır və başqa şirkətin yazısına FK səviyyəsində bağlana bilmir.
- Pul `numeric(14,2)` və valyuta kodudur. `float` işlədilmir, kodda pul `number`-ə çevrilmir.
- Qalıq saxlanmır, əməliyyatlardan hesablanır.
- `transactions` hadisədir, `transaction_entries` isə hesabdakı işarəli pul hərəkətidir (`+` daxil olan, `-` çıxan).
- Maliyyə yazısı silinmir, ləğv edilir (`voided_at`).
- `private` məlumatı yalnız sahibi görür, admin də görmür.
- Struktur yalnız migration ilə dəyişir, Supabase panelindən əl ilə yox.

## 6. Hüquq və təhlükəsizlik

- Şirkət daxilində iki rol var: `admin` və `user`. Modul üzrə istisna: `none`, `read`, `write`.
- BE `user_id` və `company_id`-ni sessiyadan götürəcək, klientin göndərdiyinə inanmayacaq.
- Parollar argon2id ilə hash-lənir. Sirlər yalnız `apps/api/.env`-dədir və git-ə düşmür.
- Serverə çıxmazdan əvvəl BE bazaya məhdud `erp_app` rolu ilə qoşulmalıdır.

## 7. İşə salmaq

`apps/api/.env` doldurulmalıdır: `DB_HOST`, `DB_USER`, `DB_PASSWORD`, seed üçün `ADMIN_LOGIN` və `ADMIN_PASSWORD`.

Kök qovluqda:

```
pnpm install
pnpm api          # BE: http://127.0.0.1:3000/api/health
pnpm test
pnpm typecheck
```

`apps/api` içində:

```
pnpm db:check     # qoşulmanı və cədvəl sayını göstərir
pnpm db:generate  # sxem dəyişəndən sonra migration yaradır
pnpm db:migrate   # migration-ları bazaya tətbiq edir
pnpm db:seed      # ilk məlumat, admin varsa heç nə dəyişmir
```

`db:migrate` və `db:seed` `.env`-dəki real bazaya yazır.

## 8. Mərhələlər

1. **AI-sız:** core, maliyyə, karyera, Telegram bot, səhər mesajı.
2. **AI agentləri:** Mühasib, İş agenti, Direktor. Yalnız Ayxan qərar verəndə başlayır.
3. **Sonra:** əmlak və hədəflər.

**Bot kodu (Telegram və vakansiya yığan bot) Ayxanın açıq icazəsi olmadan yazılmır.**

## 9. Sənədlər

| Sənəd | Mövzu | Status |
|---|---|---|
| [core.md](docs/baza/core.md) | User, şirkət, hüquq, event, audit | təsdiqlənib |
| [finance.md](docs/baza/finance.md) | Hesab, əməliyyat, borc, büdcə | təsdiqlənib |
| [career.md](docs/baza/career.md) | Vakansiya, profil, müraciət | təsdiq gözləyir |
| [agents.md](docs/baza/agents.md) | AI agentləri | mərhələ 2-yə saxlanılıb |
| [telegram.md](docs/dizayn/telegram.md) | Bot menyusu və formalar | prinsip təsdiqlənib, detallar gözləyir |

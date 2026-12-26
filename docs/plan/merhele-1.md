# Mərhələ 1: tapşırıq (BE + FE)

26.12.2026. Bu sənəd BE və FE arasında müqavilədir. Mövcud API: `docs/arxitektura/api.md`. Arxitektura: `HumanAI/AyxanERP.md`. Sxemlər: `docs/baza/*.md`.

## Hüdudlar

**Yazılmır:** Telegram bot, AI agentləri, vakansiya yığan bot (heç bir saytdan avtomatik oxuma). Karyera yalnız əl ilə işləyir.

**Toxunulmur:** Supabase (real baza), `.env`. Bütün sınaqlar yaddaşdakı baza ilədir: `pnpm test` və `pnpm dev:memory` (`apps/api`). Real migration-ı koordinator işə salır.

**Sahiblik:** BE agenti yalnız `apps/api`, FE agenti yalnız `apps/web`.

## Ümumi qaydalar

- `/api` prefiksi, `erp_sid` cookie, JSON. Pul mətndir (`"6.50"`), tarix `YYYY-MM-DD`, vaxt ISO 8601.
- Xəta: `{ message, fields?: [{field, message}], code? }`. Mesajlar Azərbaycan dilində, istifadəçiyə göstərilə bilən.
- POST yaradır və ən azı `{ id }` qaytarır (201). PATCH və əməl endpoint-ləri, başqa cür yazılmayıbsa, 204. PATCH-də yalnız göndərilən sahə dəyişir, `null` sahəni təmizləyir.
- `visibility: 'shared' | 'private'`: `private` yalnız sahibinə görünür, admin də görmür, başqasına 404.
- Hər dəyişiklik eyni transaction-da `audit_log`-a yazılır, `private` olanda `privateToUserId` ilə.
- Modul başqa modulun cədvəlinə toxunmur, servisini çağırır.

## Core

| Endpoint | Məzmun |
|---|---|
| `GET /modules` | `[{ key, name, isEnabled, access: none/read/write }]`, cari user üçün |
| `PATCH /modules/:key` | admin: `{ isEnabled }`. Məlumat silinmir |
| `PATCH /company` | admin: `{ name }` |
| `GET /audit?limit&cursor` | admin: `{ items: [{ id, at, user, moduleKey, entity, entityId, action, before, after }], nextCursor }`. Başqasının `private` yazısı çıxmır |

Modullar koddakı manifestlərdən BE açılanda bazaya yazılır (yeni modul mövcud şirkətlərə aktiv əlavə olunur, admin söndürübsə, söndürülü qalır). Açarlar: `finance`, `career`, `assets`, `goals`.

**Scheduler:** `core/scheduler`, `job_state` cədvəli ilə. BE açılanda və sonra intervalla yoxlayır. Kilid (`locked_until`) eyni işin iki dəfə getməsinin qarşısını alır. Bir işin xətası serveri salmır.

**Backup:** həftədə bir və `pnpm db:backup` ilə `%LOCALAPPDATA%\AyxanERP\backups` qovluğuna `.json.gz`. Sessiyalar, birdəfəlik kodlar və parol hash-ləri yazılmır. Son 8 fayl qalır, yalnız öz yaratdığı fayllar silinir. `pnpm db:restore <fayl>` yalnız boş bazaya bərpa edir. Bərpa testlə yoxlanır.

**Statik:** `apps/web/dist` varsa, BE onu `/api`-dən kənar ünvanlarda verir, naməlum ünvan `index.html`-ə düşür. Naməlum `/api/...` JSON 404 qalır.

## Finance (əlavələr)

**Daimi ödənişlər**

| Endpoint | Məzmun |
|---|---|
| `GET /finance/recurring` | `[{ id, name, kind, accountId, account, categoryId, amount, currency, frequency, interval, nextRunOn, endOn, mode, isActive, isDue }]` |
| `POST /finance/recurring` | `{ name, kind, amount, accountId?, categoryId?, frequency (weekly, monthly, yearly), interval?=1, nextRunOn, endOn?, mode?=confirm }` |
| `PATCH /finance/recurring/:id` | həmin sahələr və `isActive` |
| `POST /finance/recurring/:id/confirm` | `{ amount?, accountId? }` → `{ id, balance, nextRunOn }`. Yalnız `isDue` olanda |
| `POST /finance/recurring/:id/skip` | Bu dəfəni ötürür |

- `auto` olanı scheduler yazır (`channel: system`), buraxılmış hər dövr ayrıca yazılır. `confirm` olan istifadəçini gözləyir.
- Ayın 31-i fevralda ayın son günü olur, martda yenə 31.
- Görünüş hesabdan miras alınır. Əməliyyatın izahı `name`-dir.

**Limitlər** (cari ay, yalnız ortaq hesabların xərci)

| Endpoint | Məzmun |
|---|---|
| `GET /finance/budgets` | `[{ id, categoryId, category, amount, currency, spent }]`, `categoryId: null` ümumi limitdir |
| `PUT /finance/budgets` | `{ categoryId, amount }` → `{ id }`. Varsa, bu aydan dəyişir, keçmiş ayların limiti qalır |
| `DELETE /finance/budgets/:id` | Bu aydan bağlayır |

**`GET /finance/can-afford?amount=200`** → `{ canAfford, balance, reservedRecurring, reservedDebts, available, after, until, items: [{ name, amount, dueOn, type: recurring/debt }], expectedIncome }`
Baza valyutası. `available` = görünən hesabların qalığı − ayın sonuna qədər daimi xərclər − ayın sonuna qədər vaxtı çatan və gecikən `payable` borclar. Gözlənilən gəlir hesaba qatılmır, ayrıca göstərilir.

**`GET /finance/transactions`**: `q` (izah və görünən borcun adamı üzrə axtarış) və cavabda `recurringId`.

## Career (əl ilə, həmişə yalnız sahibinə görünür)

| Endpoint | Məzmun |
|---|---|
| `GET /career/stages` | `[{ id, name, category: active/won/lost, sortOrder }]`. İlkin: Hazırlanır, Göndərildi, Müsahibə, Təklif, Qəbul, Rədd, Cavab yoxdur |
| `GET /career/applications?state=active/closed/all` | `[{ id, title, employerName, url, stage, contractType, offeredSalary, currency, appliedOn, nextActionOn, contact: {name, phone, email} / null, note, nextInterviewAt, updatedAt }]` |
| `POST /career/applications` | `{ title, employerName, url?, stageId?, contractType?=unknown (employment, contractor, unknown), offeredSalary?, currency?, appliedOn?, nextActionOn?, contact?: {name, phone?, email?}, note? }` |
| `GET /career/applications/:id` | Yuxarıdakı + `events: [{ id, type (created, stage, note, interview), text, at }]`, `interviews: [...]` |
| `PATCH /career/applications/:id` | həmin sahələr. `stageId` dəyişəndə event yazılır |
| `POST /career/applications/:id/notes` | `{ text }` |
| `POST /career/applications/:id/interviews` | `{ scheduledAt, type (phone, online, onsite), place?, note? }` |
| `PATCH /career/interviews/:id` | `{ scheduledAt?, type?, place?, note?, result? (passed, failed, cancelled, null) }` |
| `GET /career/interviews/upcoming` | `[{ id, applicationId, title, employerName, scheduledAt, type, place }]` |
| `GET, POST, PATCH, DELETE /career/templates[/:id]` | `{ id, name, language (az, en, ru, tr, de), content }` |
| `POST /career/templates/:id/render` | `{ applicationId }` → `{ text }`. `{sirket}`, `{vezife}`, `{ad}`, `{tarix}` doldurulur |

- "Göndərildi" mərhələsinə keçəndə `appliedOn` boşdursa, bu gün, `nextActionOn` verilməyibsə, 5 gün sonra yazılır. `won` və `lost`-da `nextActionOn` təmizlənir.
- `url` yalnız `http` və `https`.

## Assets

| Endpoint | Məzmun |
|---|---|
| `GET /assets/items?status=owned/sold/disposed/all` | `{ items: [{ id, name, category, purchasedOn, purchasePrice, currentValue, currency, visibility, status, closedOn, soldPrice, note }], totals: [{ currency, value }] }` |
| `POST /assets/items` | `{ name, category?, purchasedOn?, purchasePrice?, currentValue?, visibility?, note?, payFrom?: accountId }` |
| `PATCH /assets/items/:id` | `name, category, purchasedOn, currentValue, note` |
| `POST /assets/items/:id/sell` | `{ price, accountId?, note? }` → `{ balance }` |
| `POST /assets/items/:id/dispose` | `{ note? }`: atıldı, bağışlandı, itdi |

- `payFrom` verilibsə, əşya və xərc bir transaction-da yazılır (`source_module: assets`). Verilməyibsə, pula toxunmur (köhnə əşya). Satış gəlir yazır.
- Pul hərəkəti üçün userin finance-da `write` hüququ lazımdır.
- `currentValue` yoxdursa, `purchasePrice` götürülür.
- Şəxsi əşya ortaq hesabdan alınıb-satılanda əməliyyatın izahı "Şəxsi alış" / "Şəxsi satış" olur.

## Goals

| Endpoint | Məzmun |
|---|---|
| `GET /goals?status=active/done/dropped/all` | `[{ id, name, metric, accountId, target, current, percent, currency, dueOn, status, visibility, note }]` |
| `POST /goals`, `PATCH /goals/:id` | `{ name, metric (balance, account, monthly_income, manual), accountId?, target, current? (yalnız manual), dueOn?, visibility?, note?, status? }` |
| `GET /goals/tasks?state=open/done/all` | `[{ id, goalId, goal, title, dueOn, doneAt }]` |
| `POST /goals/tasks`, `PATCH /goals/tasks/:id`, `DELETE /goals/tasks/:id` | `{ title, goalId?, dueOn?, done? }`. Hədəfsiz tapşırıq yalnız sahibinə görünür |

`current` serverdə maliyyə servisindən hesablanır, saxlanmır (manual istisna). `monthly_income` cari ayın gəliridir. Finance hüququ yoxdursa, `current: null`.

## Overview

`GET /overview/today` → `[{ type, severity (high, normal), title, detail, link }]`, ən vacib birinci, ən çox 8. AI yoxdur, qayda ilə:
gecikən borc → bu gün və ya sabah müsahibə → vaxtı çatan daimi ödəniş → vaxtı 3 günə çatan borc → aşılmış limit → `nextActionOn` çatmış müraciət → vaxtı çatmış tapşırıq.
Yalnız userin hüququ olan aktiv modullardan. `link` FE ünvanıdır: `/finance?tab=debts`, `/finance?tab=recurring`, `/finance?tab=budgets`, `/career/<id>`, `/goals`.

## FE

Mövcud dizayn (rəng, şrift, düzülüş, `+` düyməsi) saxlanılır, istifadəçiyə göstərilib. `mock.ts` və "Nümunə məlumat" silinir, hər şey API-dəndir.

| Ünvan | Ekran |
|---|---|
| giriş | Əsl giriş. `PASSWORD_CHANGE_REQUIRED` olanda məcburi parol dəyişmə ekranı |
| `/` | Qalıq, tez yazma, "Bu gün" siyahısı (overview), son əməliyyatlar, yaxın borclar, hədəflər |
| `/finance` | Tablar: `list`, `debts`, `recurring`, `budgets`, `accounts`. "Ala bilərəm?" düyməsi. Kateqoriya yalnız əməliyyatın menyusundan, istəyə görə |
| `/career`, `/career/:id` | Müraciətlər mərhələ üzrə, müsahibələr, şablonlar. `contractType: unknown` olanda "VÖEN ilə işləmək mümkündürmü, soruş" qeydi |
| `/assets` | Əşyalar, ümumi dəyər, al, sat, sil |
| `/goals` | Hədəflər və tapşırıqlar |
| `/settings` | Parolu dəyiş. Admin: şirkət adı, userlər, şöbə hüquqları, modullar, tarixçə |

- Menyu `GET /modules`-dan: deaktiv və ya `none` modul görünmür, `read` olanda yazma düymələri gizlənir.
- 401 olanda girişə qaytarır. Xəta mesajı formada görünür, yazılan məlumat itmir.
- Yazma sorğularında `Idempotency-Key` (dəstəklənən yerdə): hər forma göndərişi üçün bir açar, təkrar cəhddə eyni açar.
- Pul `number` ilə toplanmır. Boş, yüklənən və xətalı vəziyyət hər ekranda var. 390px-də üfüqi daşma yoxdur.
- Mətnlər qısa, sadə Azərbaycan dilində, "sən" ilə.

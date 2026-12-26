# API

Son yenilənmə: 26.12.2026. Bütün ünvanlar `/api` ilə başlayır. Giriş `erp_sid` cookie-si ilədir.

| Metod | Ünvan | İş |
|---|---|---|
| GET | `/health` | Yoxlama, açıqdır |
| POST | `/auth/login` | `login, password` |
| GET, POST | `/auth/me`, `/auth/logout` | |
| POST | `/auth/password` | `currentPassword, newPassword` |
| GET, POST | `/members` | Admin: siyahı, yeni user (müvəqqəti parol bir dəfə qayıdır) |
| PATCH | `/members/:id` | Admin: `role, disabled, modules` |
| POST | `/members/:id/reset-password` | Admin |
| GET, POST | `/finance/accounts` | Hesablar və qalıqlar (`?all=true` arxivdəkilərlə), yeni hesab |
| PATCH | `/finance/accounts/:id` | `name, archived, isDefault` |
| POST | `/finance/accounts/:id/balance` | `actual`: faktiki qalıq, fərqi sistem yazır |
| GET | `/finance/categories` | |
| POST | `/finance/expenses`, `/finance/incomes` | `amount, description`, istəyə görə `accountId, categoryId, occurredAt` |
| POST | `/finance/transfers` | `fromAccountId, toAccountId, amount`, valyuta fərqlidirsə `toAmount` |
| GET | `/finance/transactions` | `from, to, accountId, kind, q, includeVoided, limit, cursor`. `q` izahda və görünən borcun adamında axtarır. Cavabda `recurringId` var |
| PATCH | `/finance/transactions/:id` | `description, accountId, categoryId, occurredAt`. Məbləğ dəyişmir |
| POST | `/finance/transactions/:id/void` | `reason` |
| GET | `/finance/summary?month=2026-12` | Gəlir, xərc, fərq |
| GET, POST | `/finance/debts` | `direction, contact, amount, origin (cash, existing, credit), dueOn, visibility, note` |
| POST | `/finance/debts/:id/payments` | `amount` yoxdursa, qalan borcun hamısı |
| POST | `/finance/debts/:id/write-off`, `/cancel` | Bağışla, səhv borcu ləğv et |

## Core

| Metod | Ünvan | İş |
|---|---|---|
| GET | `/modules` | `[{ key, name, isEnabled, access }]`, menyu sırası ilə. Söndürülmüş modulda `access: none` |
| PATCH | `/modules/:key` | Admin: `isEnabled` |
| PATCH | `/company` | Admin: `name` |
| GET | `/audit?limit&cursor` | Admin: `{ items, nextCursor }`. `user` addır, sistem yazıbsa `null` |
| GET | `/overview/today` | `[{ type, severity, title, detail, link }]`, ən çox 8 |

`type`, sıra ilə: `debt_overdue`, `interview` (ikisi `high`), `recurring_due`, `debt_due`, `budget_exceeded`, `application_action`, `task_due`.

## Maliyyə planları

| Metod | Ünvan | İş |
|---|---|---|
| GET, POST | `/finance/recurring` | `name, kind, amount, accountId, categoryId, frequency, interval, nextRunOn, endOn, mode` |
| PATCH | `/finance/recurring/:id` | Həmin sahələr və `isActive` |
| POST | `/finance/recurring/:id/confirm` | `amount, accountId` istəyə görə. Cavab `{ id, balance, nextRunOn }` |
| POST | `/finance/recurring/:id/skip` | Bu dəfəni ötürür |
| GET, PUT | `/finance/budgets` | PUT: `categoryId` (null ümumidir), `amount`. Cavab `{ id }`, 200 |
| DELETE | `/finance/budgets/:id` | Bu aydan bağlayır |
| GET | `/finance/can-afford?amount=200` | Bax: `docs/plan/merhele-1.md` |

- `isDue` yalnız `confirm` planda `true` olur. `auto` planı istifadəçi təsdiqləmir və ötürmür (400), tarixi PATCH ilə dəyişir.
- `nextRunOn` ən çox 366 gün əvvəl ola bilər. Son dövrdən sonra plan özü `isActive: false` olur.
- Dayandırılmış plan yenidən açılanda keçmiş dövrlər yazılmır, növbəti tarix bu gün və ya sonradır.
- Eyni dövr artıq yazılıbsa, təsdiq 409 qaytarır, `skip` işləyir.
- Aktiv planı olan hesab arxivlənmir.

## Karyera

Həmişə yalnız sahibinindir.

| Metod | Ünvan | İş |
|---|---|---|
| GET | `/career/stages` | |
| GET, POST | `/career/applications?state=active/closed/all` | Standart `active`. Cavabda `stage: { id, name, category }` |
| GET, PATCH | `/career/applications/:id` | `events` yenidən köhnəyə, `interviews` tarix sırası ilə |
| POST | `/career/applications/:id/notes`, `/interviews` | |
| PATCH | `/career/interviews/:id` | `scheduledAt, type, place, note, result` |
| GET | `/career/interviews/upcoming` | Nəticəsi olmayan, vaxtı keçməmiş, müraciəti aktiv olan |
| GET, POST | `/career/templates` | |
| GET, PATCH, DELETE | `/career/templates/:id` | |
| POST | `/career/templates/:id/render` | `applicationId` → `{ text }`, 200 |

## Əmlak və hədəflər

| Metod | Ünvan | İş |
|---|---|---|
| GET, POST | `/assets/items?status=owned/sold/disposed/all` | Standart `owned`. `totals` həmişə əldə olan əşyalarındır |
| PATCH | `/assets/items/:id` | |
| POST | `/assets/items/:id/sell` | `price, accountId, note` → `{ balance }`, 200. Hesab yazılmayıbsa, standart hesab |
| POST | `/assets/items/:id/dispose` | `note` |
| GET, POST | `/goals?status=active/done/dropped/all` | Standart `active`. `percent` 0-100 tam ədəddir, `current` yoxdursa `null` |
| PATCH | `/goals/:id` | |
| GET, POST | `/goals/tasks?state=open/done/all` | Standart `open` |
| PATCH, DELETE | `/goals/tasks/:id` | `title, goalId, dueOn, done` |

- Artıq satılmış və ya çıxarılmış əşya: 409. Finance `write` hüququ yoxdursa, pul hərəkəti 403.
- Ortaq hədəfdə yalnız ortaq hesablar sayılır, şəxsi hədəfdə userin gördüyü hamısı.
- Ortaq hədəfi və tapşırığı yalnız yaradan şəxsi edə bilər (403).

## Müştərilər

| Metod | Ünvan | İş |
|---|---|---|
| GET, POST | `/clients/projects` | `client {name, phone, email}, name, price, currency, dueOn, status, link, note, visibility` |
| PATCH, DELETE | `/clients/projects/:id` | Ödənişi varsa, silinmir: 409 |
| POST | `/clients/projects/:id/payments` | `amount, accountId`, `Idempotency-Key`. Maliyyəyə gəlir yazır |

## Təhsil

| Metod | Ünvan | İş |
|---|---|---|
| GET | `/education` | Təhsillər, içində fənlər, cədvəl, imtahan və ballar |
| GET | `/education/schedule?from&to` | Dərslər, ən çox iki ay. `startsAt` dəqiq andır, `day` universitetin günüdür |
| POST, PATCH, DELETE | `/education/programs`, `/:id` | Fənni varsa, silinmir: 409 |
| POST, PATCH, DELETE | `/education/courses`, `/:id` | `slots` göndərilibsə, bütün cədvəli əvəz edir |
| POST | `/education/courses/:id/changes` | `kind=cancelled, onDay` və ya `kind=extra, onDay, startsAt, endsAt` |
| DELETE | `/education/changes/:id` | |
| POST | `/education/courses/:id/works` | `kind, title, dueOn, startsAt, weight, score, done` |
| PATCH, DELETE | `/education/works/:id` | |

## Bildiriş

| Metod | Ünvan | İş |
|---|---|---|
| GET | `/push/key` | Açıq açar. Qoyulmayıbsa, `null` |
| POST | `/push/subscribe` | `endpoint, p256dh, auth`. Cihaz hazırkı sessiyaya bağlanır |
| POST | `/push/unsubscribe`, `/push/test` | `endpoint` |

## Öyrənmə

| Metod | Yol | Qeyd |
|---|---|---|
| GET | `/learning` | İstiqamətlər, son mövzu, dalbadal günlər, 35 günlük təqvim |
| GET | `/learning/reviews` | Vaxtı çatmış təkrarlar |
| GET | `/learning/tracks/:id/entries` | İstiqamətin mövzuları |
| POST, PATCH, DELETE | `/learning/tracks`, `/:id` | Mövzusu varsa, silinmir: 409 |
| POST, PATCH, DELETE | `/learning/entries`, `/:id` | `trackId, topic, note, onDay`. Gələcək gün: 400 |
| POST | `/learning/entries/:id/review` | `remembered`. Vaxtı çatmayıbsa: 409 |

## Ümumi

- Məbləğ mətn kimi göndərilir: `"6"`, `"6.50"`, `"6,50"`.
- `Idempotency-Key` başlığı təkrar yazılmanın qarşısını alır: xərc, gəlir, köçürmə, borc ödənişi, daimi ödənişin təsdiqi və ötürülməsi, yeni əşya.
- Müvəqqəti parol dəyişilməyibsə, cavab `403 PASSWORD_CHANGE_REQUIRED`-dir.
- `apps/web/dist` varsa, BE onu `/api`-dən kənarda verir. Yoxlama BE açılanda olur.

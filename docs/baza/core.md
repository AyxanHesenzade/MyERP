# `core` sxemi

Status: Ayxan təsdiqləyib. Son yenilənmə: 26.12.2026.

Core heç bir şöbəni tanımır. Burada yalnız hamıya lazım olan hissələr var.

## 1. Model

```
users --< memberships >-- companies --< company_modules >-- modules
  |            |              |
  |            +--< member_modules
  |                           +--< contacts
  +--< sessions               +--< events --< event_deliveries
  +--< telegram_links         +--< audit_log
  +--< telegram_link_codes
  +--< notifications                          job_state (sistem üzrə)
```

## 2. İstifadəçi və şirkət

### companies

| Sütun | Tip | Qeyd |
|---|---|---|
| id | uuid | |
| name | text | "Ayxan MMC" |
| base_currency | char(3) | AZN |
| timezone | text | Asia/Baku |
| settings | jsonb | Səhər mesajının saatı və s. |
| archived_at | timestamptz, null | |

### users

| Sütun | Tip | Qeyd |
|---|---|---|
| id | uuid | |
| full_name | text | |
| login | text | Kiçik hərflə, təkrarsız |
| password_hash | text | argon2id |
| must_change_password | boolean | Admin müvəqqəti parol verir, ilk girişdə dəyişilir |
| is_platform_admin | boolean | Bax: bölmə 3 |
| failed_logins, locked_until | int, timestamptz | Parol sınaqlarına qarşı |
| last_login_at, disabled_at | timestamptz, null | User silinmir, deaktiv edilir |

### memberships

| Sütun | Tip | Qeyd |
|---|---|---|
| id | uuid | |
| company_id, user_id | uuid | Cüt təkrarsızdır |
| role | text | admin, user |
| disabled_at | timestamptz, null | |

### sessions

`id, user_id, token_hash, user_agent, ip, expires_at, revoked_at`. Cookie-də tokenin özü, bazada yalnız hash-i olur. User deaktiv ediləndə sessiyaları da bağlanır.

## 3. Hüquqlar

- Rol iki dənədir: **admin** və **user**. Rol şirkət daxilindədir.
- `is_platform_admin` rol deyil, sistem sahibinin işarəsidir: yeni şirkət açmaq, AI limitləri, vakansiya mənbələri. Yalnız Ayxanda olur və paneldən verilmir.
- Hər modul manifestində rol üzrə standart hüquqlarını yazır.
- `member_modules` istisnalar üçündür: `membership_id, module_key, access` (none, read, write). Məsələn, həyat yoldaşı Maliyyəni yazır, Karyeranı görmür. Sətir yoxdursa, standart hüquq işləyir.
- Şirkətin sonuncu admini deaktiv edilə və ya user-ə çevrilə bilməz.
- `private` məlumat rola baxmır, yalnız sahibinə açıqdır.

## 4. Modul reyestri

| Cədvəl | Sütunlar | Qeyd |
|---|---|---|
| modules | key (PK), name, version, icon, is_available | BE açılanda manifestlərdən özü yenilənir |
| company_modules | company_id, module_key, is_enabled, settings, sort_order | Admin aktiv və deaktiv edir |

Kodda: `core/registry`. Manifest `key, name, version`, Nest modulu, cron işləri (`jobs`), "Bu gün" sətirləri (`today`) və ilkin məlumatı (`setupCompany`) verir. Siyahı `modules/index.ts`-dədir, core modulları import etmir. Açılışda yeni modul bütün şirkətlərə aktiv əlavə olunur, adminin söndürdüyü söndürülü qalır.

Modul deaktiv olanda menyusu, Telegram əmrləri, agent tool-ları və cron işləri birlikdə dayanır. Məlumatı silinmir.

## 5. Telegram

| Cədvəl | Sütunlar | Qeyd |
|---|---|---|
| telegram_links | id, user_id, telegram_user_id (bigint), chat_id (bigint), active_company_id, linked_at, revoked_at | Bir Telegram hesabı bir aktiv userə bağlanır |
| telegram_link_codes | id, user_id, code_hash, expires_at, used_at | Kod vebdən alınır, 10 dəqiqə keçərlidir, bir dəfə işlənir |
| telegram_form_state | user_id (PK), form_key, step, data jsonb, expires_at | Yarımçıq forma, 30 dəqiqə yaşayır |

Bot yalnız şəxsi çatda cavab verir, qrupda yox.

## 6. Contacts

`id, company_id, name, type (person, organization), phone, email, note, visibility, owner_user_id, archived_at`

Borc verən adam, HR və müştəri eyni yerdədir. Maliyyə də, Karyera da buranı işlədir.

## 7. Bildirişlər

`id, company_id, user_id, type, title, body, payload jsonb, scheduled_for, sent_at, read_at, dedupe_key`

- Modul yalnız "bunu bildir" deyir, Telegram və ya veb seçimini core edir.
- `dedupe_key` eyni xatırlatmanın iki dəfə getməsinin qarşısını alır.

## 8. Event-lər (outbox)

| Cədvəl | Sütunlar |
|---|---|
| events | id, company_id, name, payload jsonb, occurred_at |
| event_deliveries | event_id, handler, status, attempts, next_attempt_at, last_error |

- Event əsas dəyişikliklə eyni DB transaction-ında yazılır, ona görə itmir.
- Hər dinləyicinin nəticəsi ayrıdır: biri xəta versə, o birilər təkrar işləmir.
- Dinləyici eyni event-i iki dəfə alsa da nəticə dəyişməməlidir.

## 9. Cron işləri

`job_state: job_key (PK), last_success_at, last_error, locked_until`

BE kompüterdə işlədiyi dövrdə vacibdir: kompüter bağlı olubsa, açılanda buraxılmış iş **bir dəfə** işləyir. Üç gün bağlı qalsa, üç səhər mesajı yox, bir dənə gəlir.

Kodda: `core/scheduler`, 5 dəqiqədən bir yoxlayır. Kilid 15 dəqiqəlikdir. Xəta `last_error`-a yazılır, iş növbəti yoxlamada təkrar olunur. Modul işi yalnız modulun aktiv olduğu şirkətlər üçün gedir.

| İş | Nə vaxt |
|---|---|
| `finance.recurring` | 15 dəqiqədən bir, `auto` ödənişləri yazır. Buraxılmış hər dövr ayrıca yazılır |
| `core.backup` | Həftədə bir |

### Backup

- `%LOCALAPPDATA%\AyxanERP\backups\ayxanerp-<vaxt>.json.gz` (`BACKUP_DIR` ilə dəyişir; şifrəsizdir, ona görə OneDrive-dan kənardadır), son 8 fayl qalır. Əl ilə: `pnpm db:backup`.
- Sessiyalar, birdəfəlik kodlar, `telegram_form_state`, `job_state` və parol hash-ləri yazılmır. Qalan məlumat şifrələnmir.
- Hər modulun sxemi açarı ilə eyni adlı olmalıdır: backup sxemləri manifestlərdən götürür.
- `pnpm db:restore <fayl>`: əvvəlcə boş bazada migration, sonra bərpa. Hamısı bir transaction-dadır. Sistem sahibinə müvəqqəti parol çap olunur, qalan userlərin parolu paneldən sıfırlanır.

## 10. Audit

`id, company_id, user_id, actor (user, agent, system), agent_run_id, module_key, entity, entity_id, action, before jsonb, after jsonb, created_at`

- Yalnız əlavə olunur, dəyişmir.
- `private` məlumatın audit yazısını da yalnız sahibi görür.
- Parol, token və kodlar bura yazılmır.

## 11. Təhlükəsizlik

- BE hər sorğuda `user_id` və `company_id`-ni sessiyadan və ya `telegram_links`-dən götürür, klientin göndərdiyinə inanmır.
- Bazaya ayrıca `erp_app` rolu qoşulur, cədvəl yarada və silə bilmir. Migration ayrı rolla işləyir.
- Supabase Data API bağlıdır.
- Token və parollar yalnız `.env`-dədir, git-ə düşmür.

## 12. İlk məlumat

- Şirkət: Ayxan MMC, AZN, Asia/Baku
- User: Ayxan, admin, `is_platform_admin`
- Aktiv modullar: finance, career, assets, goals

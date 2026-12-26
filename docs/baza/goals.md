# `goals` sxemi

Son yenilənmə: 26.12.2026. Migration: 0002.

## goals

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, created_by | uuid | |
| owner_user_id | uuid, null | `private` hədəfdə məcburi |
| name, note | text | |
| metric | text | balance, account, monthly_income, manual |
| account_id | uuid, null | Yalnız `account`. Başqa modulun cədvəlidir, FK yoxdur, servis yoxlayır |
| target | numeric(14,2) | `> 0` |
| manual_current | numeric(14,2), null | Yalnız `manual`. Qalanları maliyyədən hesablanır, saxlanmır |
| currency | char(3) | Hesabın və ya şirkətin valyutası |
| due_on | date, null | |
| status | text | active, done, dropped. Əl ilə dəyişir |
| visibility | text | shared, private |

## tasks

`id, company_id, goal_id (null), title, due_on, done_at, created_by`

## Qaydalar

- Tapşırıq hədəfin görünüşünü alır. Hədəfsiz tapşırığı yalnız yaradan görür.
- Şəxsi hesabın hədəfi yalnız şəxsi ola bilər.
- Ortaq hədəfdə yalnız ortaq hesablar sayılır ki, hamı eyni rəqəmi görsün.
- Dayandırılmış və bitmiş hədəfin tapşırığı "Bu gün" siyahısına düşmür.

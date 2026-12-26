# `assets` sxemi

Son yenilənmə: 26.12.2026. Migration: 0002.

## items

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| owner_user_id | uuid, null | `private` əşyada məcburi |
| name, category | text | Kateqoriya sərbəst mətndir |
| purchased_on | date, null | |
| purchase_price | numeric(14,2), null | |
| current_value | numeric(14,2), null | Boşdursa, alış qiyməti götürülür |
| currency | char(3) | Ödənilən hesabın valyutası, hesab yoxdursa, şirkətinki |
| visibility | text | shared, private. Sonradan dəyişmir |
| status | text | owned, sold, disposed |
| closed_on, sold_price | null | `sold_price` yalnız satılanda |
| note | text, null | Satış və çıxarma qeydi altına əlavə olunur |
| idempotency_key | text, null | Şirkət üzrə təkrarsız |

## Qaydalar

- Pul hərəkəti maliyyə servisi ilə eyni transaction-da yazılır: `source_module: assets`, `source_id` əşyadır.
- Şəxsi əşya ortaq hesabdan alınıb-satılanda izah "Şəxsi alış" / "Şəxsi satış" olur, qalan halda "Alış: ad" / "Satış: ad".
- Satışda hesabın valyutası əşyanınkı ilə eyni olmalıdır.
- Maliyyədə alış və ya satış əməliyyatı ləğv olunsa, əşyanın vəziyyəti dəyişmir.

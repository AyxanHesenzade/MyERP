# `learning` sxemi

Son yenilənmə: 26.12.2026. Migration: 0005. Öyrənmə şəxsidir, yalnız `user_id` görür.

- `tracks`: `id, company_id, user_id, name, status (active, paused)`
- `entries`: `id, company_id, track_id, on_day, topic, note, review_step, review_on`

## Qaydalar

- Mövzu 1, 3, 7 və 21 gün aralıqla təkrara qayıdır. "Unutmuşam" aralığı əvvəldən başladır. `review_on` boşdursa, təkrarlar bitib.
- Dayandırılmış istiqamətin təkrarı "Bu gün" siyahısına düşmür.
- Mövzusu olan istiqamət silinmir, dayandırılır.

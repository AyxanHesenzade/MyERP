# `clients` sxemi

Son yenilənmə: 26.12.2026. Migration: 0004.

`projects`: müştərinin (`core.contacts`) layihəsi. Ad, qiymət (danışılmayıbsa, boş), valyuta, təhvil tarixi, status (talk, active, done, cancelled), link, qeyd, görünüş.

## Qaydalar

- Ödəniş burada saxlanmır: maliyyədə gəlirdir (`source_module: clients`, `source_id` layihə). Orada ləğv olunanda "Ödənilib" və "Qalıb" özü düzəlir.
- Hesabın valyutası layihəninki ilə eyni olmalıdır. Ortaq layihənin ödənişi şəxsi hesaba yazılmır.
- Ödənişi olan layihə silinmir, valyutası dəyişmir.
- "Bu gün": işlənən layihənin təhvilinə 3 gün qalanda və gecikəndə; bitmiş, amma tam ödənilməmiş layihə.
- Maliyyəni görməyən userə ödənilən və qalan məbləğ göstərilmir.

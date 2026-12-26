# `education` sxemi

Son yenilənmə: 26.12.2026. Migration: 0003.

Təhsil şəxsidir: hər sorğu yalnız userin öz yazılarını qaytarır, admin də başqasınınkını görmür.

| Cədvəl | Nə saxlayır |
|---|---|
| programs | Universitet və ya kurs: pillə, ixtisas, illər, saat qurşağı, ümumi bal, status |
| courses | Fənn: müəllim, semestr, link, başlama və bitmə tarixi, yekun qiymət, status |
| slots | Həftəlik cədvəl: gün (1 = bazar ertəsi), başlama, bitmə |
| changes | Bir günlük dəyişiklik: `cancelled` (dərs olmayacaq) və ya `extra` (əlavə dərs) |
| works | İmtahan və tapşırıq: tarix, saat, yekundakı payı (%), bal (0-100) |

## Qaydalar

- Saatlar təhsilin öz qurşağı ilə saxlanır (Beykent: `Europe/Istanbul`), ekranda şirkətin vaxtı ilə göstərilir.
- Dərs cədvəldən hesablanır, bazada ayrıca saxlanmır. Yalnız davam edən təhsil və fənn, yalnız semestr daxilində.
- Orta bal: payı yazılan işlər varsa, yalnız onlar payına görə; heç birində pay yoxdursa, sadə orta. Balı olmayan iş sayılmır.
- "Bu gün": imtahan 7 gün, tapşırıq 3 gün əvvəl. Gecikən tapşırıq qalır, keçmiş imtahan düşür. Bal yazılanda və ya iş bitəndə xatırlatma dayanır.
- Fənn silinəndə cədvəli və balları da silinir (tarixçədə qalır). Fənni olan təhsil silinmir.

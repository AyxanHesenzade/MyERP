# `career` sxemi

Status: layihə, Ayxanın təsdiqini gözləyir. Son yenilənmə: 26.12.2026.

**Mərhələ 1 AI-sızdır.** Balı kod verir (bölmə 4), məktub şablondan hazırlanır. `agent_run_id` sütunları mərhələ 2-də əlavə olunur.

**Hazırda bazada olan (0002):** `application_stages`, `applications`, `application_events`, `interviews`, `templates`. Yalnız əl ilə işləyir. `sources`, `vacancies`, `profiles`, `filter_rules`, `vacancy_matches`, `letters` və `vacancy_id` sütunu yaradılmayıb, aşağıda layihə kimi qalır.

## 1. Model

```
sources --< vacancies --< vacancy_matches >-- profiles --< profile_skills
 (ortaq)     (ortaq)           |                 |
                               |                 +--< filter_rules
                               v
                         applications --< application_events
                           |    |   |
                           |    |   +--< interviews
                           |    +--< letters
                           +--> application_stages, core.contacts
```

- `sources` və `vacancies` platforma üzrə ortaqdır, `company_id` yoxdur: elan bir dəfə yığılır.
- Qalan hər şey **userə aiddir və həmişə `private`-dır**, şirkətin o biri üzvləri görmür.

## 2. Vakansiyalar

### sources

`id, key, name, base_url, adapter, is_enabled, interval_minutes, min_delay_ms, robots_checked_at, last_success_at, last_error`

`adapter` kodda bir sinifdir. Yeni sayt = yeni adapter + bir sətir.

### vacancies

| Sütun | Tip | Qeyd |
|---|---|---|
| id, source_id | uuid | |
| external_id | text | `UNIQUE (source_id, external_id)` |
| url, title, employer_name | text | |
| description | text | |
| salary_min, salary_max, currency | null | Yazılmayıbsa null, təxmin edilmir |
| location, work_mode | text, null | onsite, hybrid, remote |
| contract_type | text, null | employment, contractor. Çox vaxt məlum olmur |
| posted_on, expires_on | date, null | |
| content_hash | text | Elan dəyişibsə, yenidən qiymətləndirilir |
| duplicate_of_id | uuid, null | Eyni elan başqa saytda |
| first_seen_at, last_seen_at, closed_at | timestamptz | |

## 3. Profil

### profiles

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, user_id | uuid | Bir userin bir neçə profili ola bilər: "React Native", "Java" |
| title, summary | text | |
| min_salary, currency | | |
| locations, work_modes | text[] | |
| contract_types | text[] | Qəbul etdiyi iş formaları |
| languages | jsonb | dil və səviyyə |
| version | int | Profil dəyişəndə artır |
| is_active | boolean | |

`profile_skills`: `profile_id, name, aliases text[], level (learning, working, strong), years`

`contract_types` vacibdir: Ayxan hazırda VÖEN ilə işləyə bilir. Elanda forma yazılmayıbsa, elan atılmır, "VÖEN mümkündürmü, soruş" qeydi ilə gəlir. Səbəb sistemdə saxlanmır və məktuba yazılmır.

### filter_rules

`id, profile_id, field (title, employer, description, location), pattern, action (exclude, boost), origin (user, learned), is_active`

"Keç" düymələrindən çıxan qayda əvvəl təklif olunur: "Satış elanlarını həmişə keçirsən, gizlədim?" Təsdiqsiz aktiv olmur, yoxsa yaxşı elanlar səssizcə itər.

## 4. Qiymətləndirmə

### vacancy_matches

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, vacancy_id, profile_id | uuid | `UNIQUE (vacancy_id, profile_id)` |
| profile_version, content_hash | | Köhnəlmiş balı tapmaq üçün |
| stage | text | filtered_out, scored |
| filter_reason | text, null | Niyə atıldı |
| score | int, null | 0-100 |
| breakdown | jsonb | Meyarlar üzrə |
| reasons, gaps | jsonb | Niyə uyğundur, nə çatmır |
| decision | text | new, interested, skipped, applied |
| skip_reason | text, null | |
| agent_run_id, notified_at | null | |

**Mərhələlər:**

Mərhələ 1:

1. **Süzgəc:** təkrar elan, vaxtı keçmiş, `filter_rules`, maaş, yer.
2. **Bal:** elandakı sözlər `profile_skills.aliases` ilə tutuşdurulur, "3 il təcrübə" kimi yazılar şablonla oxunur, aşağıdakı çəkilərlə bal hesablanır. Oxuna bilməyən meyar hesabdan çıxır.
3. Elanda çox az məlumat varsa, bal əvəzinə "özün bax" qeydi ilə gəlir.

Mərhələ 2 (AI ilə):

1. **Kod:** təkrar elan, vaxtı keçmiş, `filter_rules`, maaş, yer. Pulsuzdur.
2. **AI:** qalanları 5-10-luq paketlərlə oxuyur, hər meyara bal verir. Tool-u yoxdur.
3. **Kod:** yekun balı hesablayır.

| Meyar | Çəki |
|---|---|
| Bacarıqlar | 50 |
| Təcrübə səviyyəsi | 20 |
| Maaş | 20 |
| Şərtlər (yer, forma) | 10 |

Maaş yazılmayıbsa, bu meyar hesabdan çıxır və qalanların çəkisi 100-ə gətirilir. 70-dən yuxarı bildirilir, çəkilər və hədd paneldən dəyişir.

**Keyfiyyət yoxlaması:** işə salmazdan əvvəl Ayxan 30 real elana "hə" və ya "yox" deyir, agentin balı bununla müqayisə olunur. Model və ya təlimat dəyişəndə test təkrarlanır.

## 5. Müraciətlər

### applications

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, user_id | uuid | |
| vacancy_id | uuid, null | Tanışdan gələn iş də əlavə olunur |
| title, employer_name | text | Elan bağlansa da qalır |
| contact_id | uuid, null | HR |
| stage_id | uuid | |
| url | text, null | Yalnız http və https |
| contract_type | text | employment, contractor, unknown |
| applied_on, next_action_on | date, null | |
| offered_salary, currency | null | |
| note | text, null | |

| Cədvəl | Sütunlar |
|---|---|
| application_stages | id, company_id, key, name, category (active, won, lost), sort_order. `key` koddakı qayda üçündür (`sent`), ad dəyişsə də işləyir |
| application_events | id, application_id, type (created, stage, note, interview), from_stage_id, to_stage_id, text, created_at |
| interviews | id, application_id, scheduled_at, type, place, note, result |
| templates | id, user_id, name, language (az, en, ru, tr, de), content |
| letters (hələ yoxdur) | id, application_id (null), vacancy_id (null), language, content, status (draft, final), agent_run_id |

İlk mərhələlər: Hazırlanır, Göndərildi, Müsahibə, Təklif (active), Qəbul (won), Rədd, Cavab yoxdur (lost).

Mərhələləri BE açılanda manifest yazır, şirkətin mərhələsi varsa, toxunmur. HR `core.contacts`-da şəxsi yazıdır.

`next_action_on` göndəriləndən 5 gün sonraya qoyulur: "Cavab yoxdur, yenidən yazaq?"

## 6. Mənbələr (`robots.txt` yoxlaması, 26.12.2026)

| Sayt | Nəticə | Qərar |
|---|---|---|
| hellojob.az | Hamısına icazə, AI botları ayrıca icazəlidir, `sitemap.xml` və `llms.txt` var | İlk mənbə |
| jobsearch.az | Səhifələrə icazə, `/api/` qadağandır, `sitemap.xml` var | İkinci mənbə, yalnız səhifələr |
| busy.az | Əsas səhifələrə icazə, `/remote` və əksər parametrli ünvanlar qadağandır | Bota qoşulmur, Ayxan özü baxır |
| djinni.co | `/q`, `/jobs2`, `/developers` qadağandır | Bota qoşulmur, Ayxan özü baxır |
| boss.az | Avtomatik sorğu bloklanır (403) | Götürülmür, bloku aşmırıq |

`robots.txt` istifadə şərtlərini əvəz etmir. Adapter yazılanda hər saytın şərtləri də oxunur.

**Oxuma qaydası:** yalnız yeni elanlar, sorğular arasında ən azı 3 saniyə, xəta olsa interval uzanır. Sayt 24 saat boş nəticə versə, bildiriş gəlir: böyük ehtimalla quruluşu dəyişib.

## 7. Event-lər və tool-lar

**Event:** `vacancy.matched`, `application.stage_changed`, `application.won`, `interview.upcoming`

`application.won` olanda sistem soruşur: "Maaş planı yenilənsin?" Maliyyəni özü dəyişmir.

**Tool-lar:** `list_matches`, `explain_match`, `decide_match`, `draft_letter`, `create_application`, `move_application`, `list_applications`, `add_interview`

Məktub yalnız qaralamadır. Göndərmə tool-u birinci versiyada yoxdur, göndərən Ayxandır.

## 8. İndekslər

- `vacancies (first_seen_at DESC) WHERE closed_at IS NULL`
- `vacancy_matches (profile_id, decision, score DESC)`
- `applications (user_id, stage_id)`, `applications (next_action_on)`
- `interviews (scheduled_at)`

# `finance` sxemi

Status: Ayxan təsdiqləyib. Son yenilənmə: 26.12.2026.

## 1. Model

```
core.companies
   |
   +-- accounts ------------+
   |                        |
   +-- categories ------+   |
   |   (parent_id)      |   |
   |                    v   v
   +-- transactions --< transaction_entries
   |       |
   |       +--> debts --> core.contacts
   |       +--> recurring
   |
   +-- budgets --> categories
```

`transactions` hadisədir ("marketə getdim"), `transaction_entries` isə pulun hesablarda hərəkətidir. Entry məbləği işarəlidir: daxil olan `+`, çıxan `-`.

Bunun faydası:

- Qalıq bir `SUM(amount)`-dur, tipə görə `CASE` lazım deyil.
- Köçürmə iki entry-dir.
- Bir çek bir neçə kateqoriyaya bölünə bilir: 40 ərzaq, 10 ev.

## 2. Ortaq qaydalar

- `id`: `uuid`. Bütün cədvəllərdə `company_id` var (`transaction_entries` daxil).
- FK-lar cüt sütunludur: `(company_id, account_id)` → `accounts (company_id, id)`. Bir şirkətin əməliyyatı başqa şirkətin hesabına baza səviyyəsində bağlana bilmir. Hədəf cədvəllərdə bunun üçün `UNIQUE (company_id, id)` var.
- Pul `numeric(14,2)`, valyuta `char(3)`. Vaxt `timestamptz`, gün `date` (Asia/Baku).
- Ortaq sütunlar: `created_by`, `created_at`, `updated_at`, `metadata jsonb default '{}'`. Aşağıda təkrar yazılmır.

## 3. Cədvəllər

### accounts

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| owner_user_id | uuid, null | `private` hesabda məcburi |
| name | text | "Nağd", "Kart" |
| type | text | cash, card, bank, savings |
| currency | char(3) | Yaradıldıqdan sonra dəyişmir |
| visibility | text | shared, private |
| is_default | boolean | Bot hesab deyilməyəndə bunu götürür |
| sort_order | int | |
| archived_at | timestamptz, null | Hesab silinmir, arxivlənir |

### categories

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| parent_id | uuid, null | Alt kateqoriya, ən çox 2 səviyyə |
| kind | text | income, expense |
| name | text | Eyni parent və kind daxilində təkrarsız |
| aliases | text[] | Hələlik işlədilmir: bot kateqoriya təxmin etmir |
| icon, color | text, null | |
| archived_at | timestamptz, null | |

### transactions

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| kind | text | Bax: bölmə 4 |
| occurred_at | timestamptz | Hadisənin tarixi və saatı. Telegramda mesajın göndərildiyi an |
| description | text, null | "Nəyə verdin?" cavabı, yazıldığı kimi. Xərc və gəlirdə məcburi |
| debt_id | uuid, null | |
| recurring_id, recurring_due_on | uuid, date, null | Hansı daimi ödənişin hansı günü |
| channel | text | web, telegram, agent, system |
| source_module, source_id | text, uuid, null | Məsələn: assets və əşyanın id-si. FK yoxdur |
| agent_run_id | uuid, null | Agent yazıbsa |
| idempotency_key | text, null | Telegram `update_id`: eyni mesaj iki dəfə yazılmır |
| voided_at, voided_by, void_reason | null | Silmə əvəzinə ləğv |

### transaction_entries

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| transaction_id | uuid | |
| account_id | uuid | |
| category_id | uuid, null | |
| amount | numeric(14,2) | İşarəli, `<> 0` |
| note | text, null | |

Valyuta burada saxlanmır, hesabdan götürülür.

### debts

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| direction | text | payable (mən borcluyam), receivable (mənə borcludur) |
| contact_id | uuid | `core.contacts` |
| principal | numeric(14,2) | `> 0` |
| currency | char(3) | |
| opened_on | date | |
| due_on | date, null | Xatırlatma üçün |
| visibility | text | shared, private |
| owner_user_id | uuid, null | `private` borcda məcburi |
| written_off_at | timestamptz, null | Bağışlanan və ya qaytarılmayan |
| note | text, null | |

Status saxlanmır, qalan məbləğdən və `due_on`-dan hesablanır: açıq, gecikir, bağlanıb.

### budgets

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| category_id | uuid, null | null: ümumi aylıq limit |
| amount, currency | | Aylıq |
| valid_from | date | Ayın 1-i |
| valid_to | date, null | Limit dəyişəndə köhnəsi bağlanır, yenisi açılır |

Bu ay açılmış limit dəyişəndə həmin sətir yenilənir, silinəndə sətir silinir. Əvvəlki aylardan qalan limit isə bağlanır, keçmiş ayların rəqəmi dəyişmir.

### recurring

Maaş, kirayə, internet, abunəliklər.

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| name | text | |
| kind | text | income, expense |
| account_id, category_id | uuid | |
| amount | numeric(14,2) | Müsbət, işarəni servis qoyur |
| frequency, interval | text, int | weekly, monthly, yearly |
| next_run_on | date | |
| anchor_day | int, null | Ayın əsl günü. 31 fevralda ayın son günü olur, martda yenə 31 |
| end_on | date, null | |
| mode | text | auto: özü yazır, confirm: soruşur |
| is_active | boolean | `end_on` keçəndə özü `false` olur |

## 4. Əməliyyat tipləri

Kateqoriya məcburi deyil (Ayxanın qərarı, 26.12.2026). İstəsə, vebdə sonradan qoyulur. Kateqoriya üzrə limit yalnız kateqoriyası olan xərcləri sayır, ümumi limit hamısını.

`kind` cədvəldə yox, `CHECK`-dədir: hər tipin kodda öz qaydası var, paneldən yeni tip əlavə etmək mənasızdır.

| kind | Entry | Kateqoriya | debt_id | Hesabatda |
|---|---|---|---|---|
| income | hamısı `+` | istəyə görə | yox | gəlir |
| expense | hamısı `-` | istəyə görə | ola bilər | xərc |
| transfer | iki entry: `-` və `+` | yox | yox | sayılmır |
| debt_in | bir entry, `+` | yox | məcburi | sayılmır |
| debt_out | bir entry, `-` | yox | məcburi | sayılmır |
| opening | bir entry | yox | yox | sayılmır |
| adjustment | bir entry | yox | yox | ayrıca göstərilir |

- **opening:** hesabın ilk qalığı. Hər hesabda ən çox bir aktiv dənə.
- **adjustment:** "nağdım 40-dır, sistem 47 deyir" halı, fərqi yazır.
- **transfer:** eyni valyutada cəm 0 olmalıdır. Fərqli valyutada hər tərəfin öz məbləği yazılır, məzənnə ondan çıxır.

## 5. Borc ssenariləri

| Hadisə | Nə yazılır |
|---|---|
| Elçindən 50 aldım | debts (payable, 50) + debt_in +50 |
| Elçinə 20 qaytardım | debt_out -20, qalan 30 |
| Dosta 100 verdim | debts (receivable, 100) + debt_out -100 |
| Dost 100 qaytardı | debt_in +100, qalan 0 |
| Sistemdən əvvəlki borc | yalnız debts, pul hərəkəti yoxdur |
| Nisyə telefon, 600 | debts (payable, 600), hər ödəniş `expense` + debt_id |

Qalan məbləğ = `principal` minus ödənişlər. Ödəniş: payable üçün borca bağlı `-` entry-lər, receivable üçün `+` entry-lər.

Nisyə alışda xərc pul çıxan ayda sayılır (cash basis).

## 6. Görünüş hüququ

- Əməliyyatın ayrıca `visibility`-si yoxdur, **hesabdan miras alır**. Ortaq hesabda gizli əməliyyat olsaydı, qalıq o biri üzv üçün düz gəlməzdi.
- Şəxsi xərc şəxsi hesabdan edilir.
- Ortaq və şəxsi hesab arasında köçürmədə o biri üzv yalnız ortaq tərəfi görür: "Şəxsi hesab, -50".
- Borc `private`-dırsa, ortaq hesabdakı ödənişi görünür, borcun özü və adam görünmür.
- Filtr servisdə bir yerdə tətbiq olunur. Agent də onu çağıran userin hüququ ilə oxuyur.

- Şəxsi hesabın daimi ödənişi ortaq hesabdan təsdiqlənsə, izahı "Şəxsi ödəniş" olur, kateqoriyası yazılmır.
- Axtarış yalnız userin görə bildiyi izah və adamda aparılır.
- Limit yalnız ortaq hesabların xərcini sayır.

## 7. Yoxlamalar harada olur

| Qayda | Yer |
|---|---|
| Valyuta, məbləğ `<> 0`, tiplər, şirkət uyğunluğu | CHECK və FK |
| Transfer balansı, entry işarəsi | servis + deferred trigger |
| Kateqoriyanın kind-ı, 2 səviyyə, limit tarixləri | servis |
| Ləğv olunmuş əməliyyat dəyişmir | servis |

Əməliyyat və entry-lər bir DB transaction-ında yazılır. Köhnə dəyər `core.audit_log`-a düşür.

## 8. View-lar

- `v_account_balances`: hesab üzrə qalıq
- `v_debt_status`: qalan məbləğ və status
- `v_monthly_totals`: ay, kateqoriya və valyuta üzrə gəlir-xərc

Hamısı `voided_at IS NULL` ilə işləyir.

## 9. İndekslər

- `transactions (company_id, occurred_at DESC) WHERE voided_at IS NULL`
- `transactions (debt_id)`
- `UNIQUE transactions (company_id, idempotency_key)`
- `UNIQUE transactions (recurring_id, recurring_due_on) WHERE voided_at IS NULL`
- `transaction_entries (transaction_id)`, `(account_id)`, `(category_id)`
- `debts (company_id, due_on)`, `recurring (next_run_on) WHERE is_active`

## 10. Event-lər və tool-lar

**Event:** `transaction.created`, `transaction.voided`, `debt.due_soon`, `budget.exceeded`

**Agent tool-ları:** `add_transaction`, `void_transaction`, `transfer`, `get_balance`, `get_summary`, `list_debts`, `add_debt`, `pay_debt`, `can_afford`

`can_afford` = qalıq, minus ayın sonuna qədər gözlənilən daimi xərclər, minus vaxtı çatan borclar. Hesabı kod aparır, agent yalnız nəticəni izah edir.

## 11. Birinci versiyada yoxdur

- Valyuta məzənnəsi cədvəli: hesabatlar valyuta üzrə ayrı göstərilir.
- Bank inteqrasiyası, çek şəkli, kredit faizi cədvəli.

## 12. İlk məlumat (Ayxanın cavabı, 26.12.2026)

- **Hesablar:** Nağd (cash), Kart (card), ikisi də AZN. Yeni hesab paneldən yaradılır.
- **Xərc kateqoriyaları:** Ərzaq, Nəqliyyat, Ev və kommunal, Telefon və internet, Təhsil, Əyləncə, Digər.
- **Gəlir kateqoriyaları:** Maaş, Əlavə iş.
- **recurring:** Maaş, aylıq, `confirm`. Məbləği və günü Ayxan paneldə yazır. Əlavə iş gəliri daimi deyil, gələndə yazılır.
- Hesabların ilk qalığı `opening` ilə ilk girişdə yazılır.

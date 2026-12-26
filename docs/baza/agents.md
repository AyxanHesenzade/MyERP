# `agents` sxemi

Status: **mərhələ 2-yə saxlanılıb**. Birinci mərhələdə bu cədvəllər yaradılmır. Son yenilənmə: 26.12.2026.

## 1. Model

```
agents --< agent_versions
   |
   +--< agent_tools            (tool-un özü kodda, modulun manifestindədir)
   +--< agent_subscriptions >-- users
   +--< agent_runs --< agent_run_steps
   |         |
   |         +--< approvals
   +--< conversations --< messages
   +--< agent_memory

ai_models, ai_limits           (platforma üzrə)
```

## 2. Agentin tərifi

### agents

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id | uuid | |
| key | text | Şirkət daxilində təkrarsız: `accountant`, `job_agent`, `director` |
| name, icon | text | |
| module_key | text | Aid olduğu şöbə |
| active_version_id | uuid | |
| triggers | jsonb | message, schedule (cron), event (adlar) |
| max_steps | int | Sonsuz dövrəyə qarşı, standart 8 |
| monthly_limit_usd | numeric(8,2) | |
| is_enabled | boolean | |

### agent_versions

`id, agent_id, version, instructions, model_tier (small, standard), created_by, created_at`

Təlimat dəyişəndə yeni versiya yaranır. Agent pisləşsə, köhnəsinə qayıtmaq olur, hər run hansı versiya ilə işlədiyini bilir.

### agent_tools

`agent_id, tool_key, approval (none, ask)`

Tool-un kodda risk səviyyəsi var:

| Risk | Nümunə | Təsdiq |
|---|---|---|
| read | qalığı oxumaq | lazım deyil |
| write | xərc yazmaq | istifadəçi özü istəyibsə yox, agent özü qərar veribsə hə |
| danger | ləğv, silmə, xaricə göndərmə | **həmişə**, paneldən söndürülmür |

### agent_subscriptions

`agent_id, user_id, settings jsonb, is_enabled`

Cədvəllə işləyən agent hər abunə user üçün ayrıca və **həmin userin hüquqları ilə** işləyir. Direktor həyat yoldaşına Ayxanın `private` məlumatını göstərə bilməz.

## 3. İşləmə

### agent_runs

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, agent_id, version_id, user_id | uuid | |
| trigger | text | message, schedule, event, manual |
| status | text | running, waiting_approval, done, failed, limit_reached |
| model_key | text | |
| tokens_in, tokens_out | int | |
| cost_usd | numeric(10,6) | |
| error | text, null | |
| started_at, finished_at | timestamptz | |

### agent_run_steps

`id, run_id, step_no, tool_key, input jsonb, output jsonb, status, duration_ms`

"Bunu niyə yazdın?" sualının cavabı buradadır. 90 gündən sonra `input` və `output` təmizlənir, xərc statistikası qalır.

### approvals

| Sütun | Tip | Qeyd |
|---|---|---|
| id, company_id, run_id, user_id | uuid | |
| tool_key | text | |
| input | jsonb | Təsdiqdən sonra **məhz bu** icra olunur, AI yenidən çağırılmır |
| summary | text | İnsan üçün: "Elçinə 50 AZN ödəniş" |
| status | text | pending, approved, rejected, expired, failed |
| expires_at, decided_at | timestamptz | Standart müddət 48 saat |

Düyməyə iki dəfə basmaq iki icra yaratmır: status yalnız `pending`-dən dəyişir.

## 4. Söhbət və yaddaş

| Cədvəl | Sütunlar | Qeyd |
|---|---|---|
| conversations | id, company_id, user_id, agent_id, channel, last_message_at | |
| messages | id, conversation_id, role, content, run_id, created_at | Modelə yalnız son 10-15 mesaj gedir |
| agent_memory | id, company_id, user_id, agent_id (null: hamısı), content, source_run_id, expires_at | "Bolt həmişə nəqliyyatdır" |

Yaddaş paneldə görünür və silinir. Agent rəqəmi yaddaşdan yox, həmişə tool-dan götürür.

## 5. Xərc nəzarəti

| Cədvəl | Sütunlar |
|---|---|
| ai_models | key, provider, model_id, tier, price_in, price_out, is_enabled |
| ai_limits | company_id, user_id (null: bütün şirkət), monthly_usd |

- Limit run başlamazdan **əvvəl** yoxlanır. 80%-də xəbərdarlıq, 100%-də AI dayanır.
- AI dayansa da, sistem işləyir: "taksi 6" kodla oxunur, veb formalar açıqdır.
- Agent modelin adını bilmir, yalnız `tier` bilir. Model `ai_models`-dən dəyişir, lokal model də ora əlavə oluna bilər.

## 6. Təhlükəsizlik

- Tool çağırışı Zod ilə yoxlanır, sonra adi servisə gedir: hüquq yoxlaması orada təkrar olunur.
- `company_id` və `user_id` tool-un parametri deyil, run-dan götürülür. Model onları dəyişə bilmir.
- Kənardan gələn mətn (vakansiya, məktub) **məlumatdır, təlimat deyil**. Onu oxuyan çağırışa heç bir tool verilmir, yalnız strukturlu cavab alınır.
- Deaktiv modulun tool-ları agentə görünmür.

## 7. Yeni agent

Paneldən: ad, şöbə, təlimat, tool-lar, cədvəl, limit. Yeni agentin bütün `write` tool-ları `ask` rejimində başlayır, güvəndikcə açılır.

## 8. İlk agentlər

| Agent | Tier | Trigger | Tool-lar |
|---|---|---|---|
| Mühasib | small | message | finance tool-ları |
| İş agenti | small, məktub üçün standard | cron, gündə 3 dəfə | career tool-ları |
| Direktor | small, həftəlik üçün standard | cron: səhər, bazar 20:00 | bütün modulların read tool-ları |

Səhər mesajındakı rəqəmləri kod yığır, AI yalnız "bugünkü əsas iş" cümləsini yazır. AI işləməsə, mesaj onsuz gedir.

CREATE SCHEMA "core";
--> statement-breakpoint
CREATE SCHEMA "finance";
--> statement-breakpoint
CREATE TABLE "core"."audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"company_id" uuid,
	"user_id" uuid,
	"actor" text NOT NULL,
	"private_to_user_id" uuid,
	"module_key" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_actor_ck" CHECK ("core"."audit_log"."actor" IN ('user','agent','system'))
);
--> statement-breakpoint
CREATE TABLE "core"."companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"base_currency" char(3) DEFAULT 'AZN' NOT NULL,
	"timezone" text DEFAULT 'Asia/Baku' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "companies_currency_ck" CHECK ("core"."companies"."base_currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "core"."company_modules" (
	"company_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "company_modules_company_id_module_key_pk" PRIMARY KEY("company_id","module_key")
);
--> statement-breakpoint
CREATE TABLE "core"."contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text DEFAULT 'person' NOT NULL,
	"phone" text,
	"email" text,
	"note" text,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"owner_user_id" uuid,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "contacts_type_ck" CHECK ("core"."contacts"."type" IN ('person','organization')),
	CONSTRAINT "contacts_visibility_ck" CHECK ("core"."contacts"."visibility" = 'shared' OR ("core"."contacts"."visibility" = 'private' AND "core"."contacts"."owner_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "core"."event_deliveries" (
	"event_id" bigint NOT NULL,
	"handler" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	CONSTRAINT "event_deliveries_event_id_handler_pk" PRIMARY KEY("event_id","handler"),
	CONSTRAINT "event_deliveries_status_ck" CHECK ("core"."event_deliveries"."status" IN ('pending','done','failed'))
);
--> statement-breakpoint
CREATE TABLE "core"."events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."job_state" (
	"job_key" text PRIMARY KEY NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "core"."member_modules" (
	"membership_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"access" text NOT NULL,
	CONSTRAINT "member_modules_membership_id_module_key_pk" PRIMARY KEY("membership_id","module_key"),
	CONSTRAINT "member_modules_access_ck" CHECK ("core"."member_modules"."access" IN ('none','read','write'))
);
--> statement-breakpoint
CREATE TABLE "core"."memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_company_user_uq" UNIQUE("company_id","user_id"),
	CONSTRAINT "memberships_role_ck" CHECK ("core"."memberships"."role" IN ('admin','user'))
);
--> statement-breakpoint
CREATE TABLE "core"."modules" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"version" text NOT NULL,
	"icon" text,
	"is_available" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"scheduled_for" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"dedupe_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupe_uq" UNIQUE("user_id","dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "core"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"user_agent" text,
	"ip" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "core"."telegram_form_state" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"form_key" text NOT NULL,
	"step" integer DEFAULT 0 NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."telegram_link_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_link_codes_codeHash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "core"."telegram_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"telegram_user_id" bigint NOT NULL,
	"chat_id" bigint NOT NULL,
	"active_company_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "core"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"login" text NOT NULL,
	"password_hash" text NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"is_platform_admin" boolean DEFAULT false NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_login_unique" UNIQUE("login"),
	CONSTRAINT "users_login_ck" CHECK ("core"."users"."login" = lower("core"."users"."login") AND "core"."users"."login" !~ '\s' AND "core"."users"."login" <> '')
);
--> statement-breakpoint
CREATE TABLE "finance"."accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"owner_user_id" uuid,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "accounts_type_ck" CHECK ("finance"."accounts"."type" IN ('cash','card','bank','savings')),
	CONSTRAINT "accounts_currency_ck" CHECK ("finance"."accounts"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "accounts_visibility_ck" CHECK ("finance"."accounts"."visibility" = 'shared' OR ("finance"."accounts"."visibility" = 'private' AND "finance"."accounts"."owner_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "finance"."budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"category_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budgets_amount_ck" CHECK ("finance"."budgets"."amount" > 0),
	CONSTRAINT "budgets_dates_ck" CHECK (extract(day from "finance"."budgets"."valid_from") = 1 AND ("finance"."budgets"."valid_to" IS NULL OR "finance"."budgets"."valid_to" >= "finance"."budgets"."valid_from"))
);
--> statement-breakpoint
CREATE TABLE "finance"."categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"parent_id" uuid,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"icon" text,
	"color" text,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "categories_name_uq" UNIQUE NULLS NOT DISTINCT("company_id","kind","parent_id","name"),
	CONSTRAINT "categories_kind_ck" CHECK ("finance"."categories"."kind" IN ('income','expense'))
);
--> statement-breakpoint
CREATE TABLE "finance"."debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"contact_id" uuid NOT NULL,
	"principal" numeric(14, 2) NOT NULL,
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"opened_on" date NOT NULL,
	"due_on" date,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"owner_user_id" uuid,
	"written_off_at" timestamp with time zone,
	"note" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debts_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "debts_direction_ck" CHECK ("finance"."debts"."direction" IN ('payable','receivable')),
	CONSTRAINT "debts_principal_ck" CHECK ("finance"."debts"."principal" > 0),
	CONSTRAINT "debts_currency_ck" CHECK ("finance"."debts"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "debts_visibility_ck" CHECK ("finance"."debts"."visibility" = 'shared' OR ("finance"."debts"."visibility" = 'private' AND "finance"."debts"."owner_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "finance"."recurring" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"account_id" uuid NOT NULL,
	"category_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"frequency" text NOT NULL,
	"interval" integer DEFAULT 1 NOT NULL,
	"next_run_on" date NOT NULL,
	"end_on" date,
	"mode" text DEFAULT 'confirm' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "recurring_kind_ck" CHECK ("finance"."recurring"."kind" IN ('income','expense')),
	CONSTRAINT "recurring_amount_ck" CHECK ("finance"."recurring"."amount" > 0),
	CONSTRAINT "recurring_frequency_ck" CHECK ("finance"."recurring"."frequency" IN ('weekly','monthly','yearly') AND "finance"."recurring"."interval" > 0),
	CONSTRAINT "recurring_mode_ck" CHECK ("finance"."recurring"."mode" IN ('auto','confirm'))
);
--> statement-breakpoint
CREATE TABLE "finance"."transaction_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"category_id" uuid,
	"amount" numeric(14, 2) NOT NULL,
	"note" text,
	CONSTRAINT "entries_amount_ck" CHECK ("finance"."transaction_entries"."amount" <> 0)
);
--> statement-breakpoint
CREATE TABLE "finance"."transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"description" text,
	"debt_id" uuid,
	"recurring_id" uuid,
	"recurring_due_on" date,
	"channel" text NOT NULL,
	"source_module" text,
	"source_id" uuid,
	"idempotency_key" text,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "transactions_idempotency_uq" UNIQUE("company_id","idempotency_key"),
	CONSTRAINT "transactions_kind_ck" CHECK ("finance"."transactions"."kind" IN ('income','expense','transfer','debt_in','debt_out','opening','adjustment')),
	CONSTRAINT "transactions_channel_ck" CHECK ("finance"."transactions"."channel" IN ('web','telegram','agent','system')),
	CONSTRAINT "transactions_description_ck" CHECK ("finance"."transactions"."kind" NOT IN ('income','expense') OR btrim(coalesce("finance"."transactions"."description", '')) <> ''),
	CONSTRAINT "transactions_debt_ck" CHECK (CASE WHEN "finance"."transactions"."kind" IN ('debt_in','debt_out') THEN "finance"."transactions"."debt_id" IS NOT NULL
    WHEN "finance"."transactions"."kind" = 'expense' THEN true ELSE "finance"."transactions"."debt_id" IS NULL END),
	CONSTRAINT "transactions_recurring_ck" CHECK (("finance"."transactions"."recurring_id" IS NULL) = ("finance"."transactions"."recurring_due_on" IS NULL)),
	CONSTRAINT "transactions_source_ck" CHECK (("finance"."transactions"."source_module" IS NULL) = ("finance"."transactions"."source_id" IS NULL)),
	CONSTRAINT "transactions_void_ck" CHECK (("finance"."transactions"."voided_at" IS NULL) = ("finance"."transactions"."voided_by" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "core"."audit_log" ADD CONSTRAINT "audit_log_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."audit_log" ADD CONSTRAINT "audit_log_private_to_user_id_users_id_fk" FOREIGN KEY ("private_to_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."company_modules" ADD CONSTRAINT "company_modules_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."company_modules" ADD CONSTRAINT "company_modules_module_key_modules_key_fk" FOREIGN KEY ("module_key") REFERENCES "core"."modules"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."contacts" ADD CONSTRAINT "contacts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."contacts" ADD CONSTRAINT "contacts_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."contacts" ADD CONSTRAINT "contacts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."event_deliveries" ADD CONSTRAINT "event_deliveries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "core"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."events" ADD CONSTRAINT "events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."member_modules" ADD CONSTRAINT "member_modules_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "core"."memberships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."member_modules" ADD CONSTRAINT "member_modules_module_key_modules_key_fk" FOREIGN KEY ("module_key") REFERENCES "core"."modules"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."memberships" ADD CONSTRAINT "memberships_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."notifications" ADD CONSTRAINT "notifications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."telegram_form_state" ADD CONSTRAINT "telegram_form_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."telegram_link_codes" ADD CONSTRAINT "telegram_link_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."telegram_links" ADD CONSTRAINT "telegram_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."telegram_links" ADD CONSTRAINT "telegram_links_membership_fk" FOREIGN KEY ("active_company_id","user_id") REFERENCES "core"."memberships"("company_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."accounts" ADD CONSTRAINT "accounts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."accounts" ADD CONSTRAINT "accounts_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."accounts" ADD CONSTRAINT "accounts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."budgets" ADD CONSTRAINT "budgets_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."budgets" ADD CONSTRAINT "budgets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."budgets" ADD CONSTRAINT "budgets_category_fk" FOREIGN KEY ("company_id","category_id") REFERENCES "finance"."categories"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."categories" ADD CONSTRAINT "categories_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."categories" ADD CONSTRAINT "categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."categories" ADD CONSTRAINT "categories_parent_fk" FOREIGN KEY ("company_id","parent_id") REFERENCES "finance"."categories"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."debts" ADD CONSTRAINT "debts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."debts" ADD CONSTRAINT "debts_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."debts" ADD CONSTRAINT "debts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."debts" ADD CONSTRAINT "debts_contact_fk" FOREIGN KEY ("company_id","contact_id") REFERENCES "core"."contacts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD CONSTRAINT "recurring_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD CONSTRAINT "recurring_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD CONSTRAINT "recurring_account_fk" FOREIGN KEY ("company_id","account_id") REFERENCES "finance"."accounts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD CONSTRAINT "recurring_category_fk" FOREIGN KEY ("company_id","category_id") REFERENCES "finance"."categories"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transaction_entries" ADD CONSTRAINT "transaction_entries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transaction_entries" ADD CONSTRAINT "entries_transaction_fk" FOREIGN KEY ("company_id","transaction_id") REFERENCES "finance"."transactions"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transaction_entries" ADD CONSTRAINT "entries_account_fk" FOREIGN KEY ("company_id","account_id") REFERENCES "finance"."accounts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transaction_entries" ADD CONSTRAINT "entries_category_fk" FOREIGN KEY ("company_id","category_id") REFERENCES "finance"."categories"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transactions" ADD CONSTRAINT "transactions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transactions" ADD CONSTRAINT "transactions_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transactions" ADD CONSTRAINT "transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transactions" ADD CONSTRAINT "transactions_debt_fk" FOREIGN KEY ("company_id","debt_id") REFERENCES "finance"."debts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance"."transactions" ADD CONSTRAINT "transactions_recurring_fk" FOREIGN KEY ("company_id","recurring_id") REFERENCES "finance"."recurring"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_entity_ix" ON "core"."audit_log" USING btree ("company_id","entity","entity_id");--> statement-breakpoint
CREATE INDEX "event_deliveries_pending_ix" ON "core"."event_deliveries" USING btree ("next_attempt_at") WHERE "core"."event_deliveries"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "memberships_user_ix" ON "core"."memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_pending_ix" ON "core"."notifications" USING btree ("scheduled_for") WHERE "core"."notifications"."sent_at" IS NULL;--> statement-breakpoint
CREATE INDEX "sessions_user_ix" ON "core"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "telegram_links_active_uq" ON "core"."telegram_links" USING btree ("telegram_user_id") WHERE "core"."telegram_links"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_default_uq" ON "finance"."accounts" USING btree ("company_id") WHERE "finance"."accounts"."is_default" AND "finance"."accounts"."visibility" = 'shared';--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_private_default_uq" ON "finance"."accounts" USING btree ("company_id","owner_user_id") WHERE "finance"."accounts"."is_default" AND "finance"."accounts"."visibility" = 'private';--> statement-breakpoint
CREATE UNIQUE INDEX "budgets_open_uq" ON "finance"."budgets" USING btree ("company_id",coalesce("category_id", '00000000-0000-0000-0000-000000000000'::uuid),"currency") WHERE "finance"."budgets"."valid_to" IS NULL;--> statement-breakpoint
CREATE INDEX "debts_due_ix" ON "finance"."debts" USING btree ("company_id","due_on");--> statement-breakpoint
CREATE INDEX "recurring_next_ix" ON "finance"."recurring" USING btree ("next_run_on") WHERE "finance"."recurring"."is_active";--> statement-breakpoint
CREATE INDEX "entries_transaction_ix" ON "finance"."transaction_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "entries_account_ix" ON "finance"."transaction_entries" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "entries_category_ix" ON "finance"."transaction_entries" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_recurring_uq" ON "finance"."transactions" USING btree ("recurring_id","recurring_due_on") WHERE "finance"."transactions"."voided_at" IS NULL;--> statement-breakpoint
CREATE INDEX "transactions_occurred_ix" ON "finance"."transactions" USING btree ("company_id","occurred_at" DESC NULLS LAST) WHERE "finance"."transactions"."voided_at" IS NULL;--> statement-breakpoint
CREATE INDEX "transactions_debt_ix" ON "finance"."transactions" USING btree ("debt_id");
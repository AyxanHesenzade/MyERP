CREATE SCHEMA "assets";
--> statement-breakpoint
CREATE SCHEMA "career";
--> statement-breakpoint
CREATE SCHEMA "goals";
--> statement-breakpoint
CREATE TABLE "assets"."items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"owner_user_id" uuid,
	"name" text NOT NULL,
	"category" text,
	"purchased_on" date,
	"purchase_price" numeric(14, 2),
	"current_value" numeric(14, 2),
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"status" text DEFAULT 'owned' NOT NULL,
	"closed_on" date,
	"sold_price" numeric(14, 2),
	"note" text,
	"idempotency_key" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "items_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "items_idempotency_uq" UNIQUE("company_id","idempotency_key"),
	CONSTRAINT "items_currency_ck" CHECK ("assets"."items"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "items_prices_ck" CHECK ("assets"."items"."purchase_price" >= 0 AND "assets"."items"."current_value" >= 0 AND "assets"."items"."sold_price" >= 0),
	CONSTRAINT "items_visibility_ck" CHECK ("assets"."items"."visibility" = 'shared' OR ("assets"."items"."visibility" = 'private' AND "assets"."items"."owner_user_id" IS NOT NULL)),
	CONSTRAINT "items_status_ck" CHECK ("assets"."items"."status" IN ('owned','sold','disposed')
    AND ("assets"."items"."status" = 'owned') = ("assets"."items"."closed_on" IS NULL) AND ("assets"."items"."status" = 'sold') = ("assets"."items"."sold_price" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "career"."application_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"type" text NOT NULL,
	"text" text NOT NULL,
	"from_stage_id" uuid,
	"to_stage_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_events_type_ck" CHECK ("career"."application_events"."type" IN ('created','stage','note','interview'))
);
--> statement-breakpoint
CREATE TABLE "career"."application_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_stages_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "application_stages_key_uq" UNIQUE("company_id","key"),
	CONSTRAINT "application_stages_category_ck" CHECK ("career"."application_stages"."category" IN ('active','won','lost'))
);
--> statement-breakpoint
CREATE TABLE "career"."applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"employer_name" text NOT NULL,
	"url" text,
	"contact_id" uuid,
	"stage_id" uuid NOT NULL,
	"contract_type" text DEFAULT 'unknown' NOT NULL,
	"offered_salary" numeric(14, 2),
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"applied_on" date,
	"next_action_on" date,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "applications_contract_ck" CHECK ("career"."applications"."contract_type" IN ('employment','contractor','unknown')),
	CONSTRAINT "applications_salary_ck" CHECK ("career"."applications"."offered_salary" > 0),
	CONSTRAINT "applications_currency_ck" CHECK ("career"."applications"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "applications_url_ck" CHECK ("career"."applications"."url" ~* '^https?://')
);
--> statement-breakpoint
CREATE TABLE "career"."interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"type" text NOT NULL,
	"place" text,
	"note" text,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interviews_type_ck" CHECK ("career"."interviews"."type" IN ('phone','online','onsite')),
	CONSTRAINT "interviews_result_ck" CHECK ("career"."interviews"."result" IN ('passed','failed','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "career"."templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"language" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "templates_language_ck" CHECK ("career"."templates"."language" IN ('az','en','ru','tr','de'))
);
--> statement-breakpoint
CREATE TABLE "goals"."goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"owner_user_id" uuid,
	"name" text NOT NULL,
	"metric" text NOT NULL,
	"account_id" uuid,
	"target" numeric(14, 2) NOT NULL,
	"manual_current" numeric(14, 2),
	"currency" char(3) DEFAULT 'AZN' NOT NULL,
	"due_on" date,
	"status" text DEFAULT 'active' NOT NULL,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goals_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "goals_metric_ck" CHECK ("goals"."goals"."metric" IN ('balance','account','monthly_income','manual')
    AND ("goals"."goals"."metric" = 'account') = ("goals"."goals"."account_id" IS NOT NULL) AND ("goals"."goals"."metric" = 'manual') = ("goals"."goals"."manual_current" IS NOT NULL)),
	CONSTRAINT "goals_target_ck" CHECK ("goals"."goals"."target" > 0),
	CONSTRAINT "goals_currency_ck" CHECK ("goals"."goals"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "goals_status_ck" CHECK ("goals"."goals"."status" IN ('active','done','dropped')),
	CONSTRAINT "goals_visibility_ck" CHECK ("goals"."goals"."visibility" = 'shared' OR ("goals"."goals"."visibility" = 'private' AND "goals"."goals"."owner_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "goals"."tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"goal_id" uuid,
	"title" text NOT NULL,
	"due_on" date,
	"done_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD COLUMN "anchor_day" integer;--> statement-breakpoint
ALTER TABLE "assets"."items" ADD CONSTRAINT "items_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets"."items" ADD CONSTRAINT "items_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets"."items" ADD CONSTRAINT "items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."application_events" ADD CONSTRAINT "application_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."application_events" ADD CONSTRAINT "application_events_application_fk" FOREIGN KEY ("company_id","application_id") REFERENCES "career"."applications"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."application_events" ADD CONSTRAINT "application_events_from_fk" FOREIGN KEY ("company_id","from_stage_id") REFERENCES "career"."application_stages"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."application_events" ADD CONSTRAINT "application_events_to_fk" FOREIGN KEY ("company_id","to_stage_id") REFERENCES "career"."application_stages"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."application_stages" ADD CONSTRAINT "application_stages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."applications" ADD CONSTRAINT "applications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."applications" ADD CONSTRAINT "applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."applications" ADD CONSTRAINT "applications_stage_fk" FOREIGN KEY ("company_id","stage_id") REFERENCES "career"."application_stages"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."applications" ADD CONSTRAINT "applications_contact_fk" FOREIGN KEY ("company_id","contact_id") REFERENCES "core"."contacts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."interviews" ADD CONSTRAINT "interviews_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."interviews" ADD CONSTRAINT "interviews_application_fk" FOREIGN KEY ("company_id","application_id") REFERENCES "career"."applications"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."templates" ADD CONSTRAINT "templates_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "career"."templates" ADD CONSTRAINT "templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."goals" ADD CONSTRAINT "goals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."goals" ADD CONSTRAINT "goals_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."goals" ADD CONSTRAINT "goals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."tasks" ADD CONSTRAINT "tasks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."tasks" ADD CONSTRAINT "tasks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals"."tasks" ADD CONSTRAINT "tasks_goal_fk" FOREIGN KEY ("company_id","goal_id") REFERENCES "goals"."goals"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "items_status_ix" ON "assets"."items" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "application_events_application_ix" ON "career"."application_events" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE INDEX "applications_user_ix" ON "career"."applications" USING btree ("user_id","stage_id");--> statement-breakpoint
CREATE INDEX "applications_next_action_ix" ON "career"."applications" USING btree ("next_action_on");--> statement-breakpoint
CREATE INDEX "interviews_application_ix" ON "career"."interviews" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "interviews_scheduled_ix" ON "career"."interviews" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "templates_user_ix" ON "career"."templates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tasks_goal_ix" ON "goals"."tasks" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "tasks_due_ix" ON "goals"."tasks" USING btree ("company_id","due_on") WHERE "goals"."tasks"."done_at" IS NULL;--> statement-breakpoint
ALTER TABLE "finance"."recurring" ADD CONSTRAINT "recurring_anchor_ck" CHECK ("finance"."recurring"."anchor_day" BETWEEN 1 AND 31);
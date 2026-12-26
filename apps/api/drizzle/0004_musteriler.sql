CREATE SCHEMA "clients";
--> statement-breakpoint
CREATE TABLE "clients"."projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price" numeric(14, 2),
	"currency" char(3) NOT NULL,
	"due_on" date,
	"status" text DEFAULT 'active' NOT NULL,
	"link" text,
	"note" text,
	"visibility" text DEFAULT 'shared' NOT NULL,
	"owner_user_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "projects_price_ck" CHECK ("clients"."projects"."price" > 0),
	CONSTRAINT "projects_currency_ck" CHECK ("clients"."projects"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "projects_status_ck" CHECK ("clients"."projects"."status" IN ('talk','active','done','cancelled')),
	CONSTRAINT "projects_visibility_ck" CHECK ("clients"."projects"."visibility" = 'shared' OR ("clients"."projects"."visibility" = 'private' AND "clients"."projects"."owner_user_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "clients"."projects" ADD CONSTRAINT "projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients"."projects" ADD CONSTRAINT "projects_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients"."projects" ADD CONSTRAINT "projects_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients"."projects" ADD CONSTRAINT "projects_contact_fk" FOREIGN KEY ("company_id","contact_id") REFERENCES "core"."contacts"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projects_status_ix" ON "clients"."projects" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "projects_contact_ix" ON "clients"."projects" USING btree ("contact_id");
CREATE SCHEMA "learning";
--> statement-breakpoint
CREATE TABLE "learning"."entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"track_id" uuid NOT NULL,
	"on_day" date NOT NULL,
	"topic" text NOT NULL,
	"note" text,
	"review_step" integer DEFAULT 0 NOT NULL,
	"review_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entries_step_ck" CHECK ("learning"."entries"."review_step" >= 0)
);
--> statement-breakpoint
CREATE TABLE "learning"."tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracks_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "tracks_status_ck" CHECK ("learning"."tracks"."status" IN ('active','paused'))
);
--> statement-breakpoint
ALTER TABLE "learning"."entries" ADD CONSTRAINT "entries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."entries" ADD CONSTRAINT "entries_track_fk" FOREIGN KEY ("company_id","track_id") REFERENCES "learning"."tracks"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."tracks" ADD CONSTRAINT "tracks_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."tracks" ADD CONSTRAINT "tracks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_track_ix" ON "learning"."entries" USING btree ("track_id","on_day");--> statement-breakpoint
CREATE INDEX "tracks_user_ix" ON "learning"."tracks" USING btree ("user_id");
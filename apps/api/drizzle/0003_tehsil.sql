CREATE SCHEMA "education";
--> statement-breakpoint
CREATE TABLE "education"."changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"on_day" date NOT NULL,
	"starts_at" text,
	"ends_at" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "changes_kind_ck" CHECK (("education"."changes"."kind" = 'cancelled' AND "education"."changes"."starts_at" IS NULL AND "education"."changes"."ends_at" IS NULL)
    OR ("education"."changes"."kind" = 'extra' AND "education"."changes"."starts_at" IS NOT NULL AND "education"."changes"."ends_at" IS NOT NULL
      AND "education"."changes"."starts_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "education"."changes"."ends_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "education"."changes"."ends_at" > "education"."changes"."starts_at"))
);
--> statement-breakpoint
CREATE TABLE "education"."courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"name" text NOT NULL,
	"teacher" text,
	"term" text,
	"link" text,
	"note" text,
	"starts_on" date,
	"ends_on" date,
	"grade" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "courses_dates_ck" CHECK ("education"."courses"."ends_on" >= "education"."courses"."starts_on"),
	CONSTRAINT "courses_status_ck" CHECK ("education"."courses"."status" IN ('active','finished'))
);
--> statement-breakpoint
CREATE TABLE "education"."programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"level" text NOT NULL,
	"name" text NOT NULL,
	"school" text NOT NULL,
	"period" text,
	"timezone" text NOT NULL,
	"gpa" numeric(5, 2),
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "programs_company_id_uq" UNIQUE("company_id","id"),
	CONSTRAINT "programs_level_ck" CHECK ("education"."programs"."level" IN ('bachelor','master','phd','course')),
	CONSTRAINT "programs_status_ck" CHECK ("education"."programs"."status" IN ('active','finished','dropped')),
	CONSTRAINT "programs_gpa_ck" CHECK ("education"."programs"."gpa" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "education"."slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"starts_at" text NOT NULL,
	"ends_at" text NOT NULL,
	CONSTRAINT "slots_weekday_ck" CHECK ("education"."slots"."weekday" BETWEEN 1 AND 7),
	CONSTRAINT "slots_time_ck" CHECK ("education"."slots"."starts_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "education"."slots"."ends_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "education"."slots"."ends_at" > "education"."slots"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "education"."works" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"due_on" date,
	"starts_at" text,
	"weight" numeric(5, 2),
	"score" numeric(5, 2),
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "works_kind_ck" CHECK ("education"."works"."kind" IN ('exam','assignment')),
	CONSTRAINT "works_time_ck" CHECK ("education"."works"."starts_at" IS NULL OR ("education"."works"."due_on" IS NOT NULL AND "education"."works"."starts_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')),
	CONSTRAINT "works_score_ck" CHECK ("education"."works"."score" BETWEEN 0 AND 100),
	CONSTRAINT "works_weight_ck" CHECK ("education"."works"."weight" > 0 AND "education"."works"."weight" <= 100)
);
--> statement-breakpoint
ALTER TABLE "education"."changes" ADD CONSTRAINT "changes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."changes" ADD CONSTRAINT "changes_course_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "education"."courses"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."courses" ADD CONSTRAINT "courses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."courses" ADD CONSTRAINT "courses_program_fk" FOREIGN KEY ("company_id","program_id") REFERENCES "education"."programs"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."programs" ADD CONSTRAINT "programs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."programs" ADD CONSTRAINT "programs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."slots" ADD CONSTRAINT "slots_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."slots" ADD CONSTRAINT "slots_course_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "education"."courses"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."works" ADD CONSTRAINT "works_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "core"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education"."works" ADD CONSTRAINT "works_course_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "education"."courses"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "changes_cancelled_uq" ON "education"."changes" USING btree ("course_id","on_day") WHERE "education"."changes"."kind" = 'cancelled';--> statement-breakpoint
CREATE INDEX "changes_course_ix" ON "education"."changes" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "courses_program_ix" ON "education"."courses" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "programs_user_ix" ON "education"."programs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "slots_course_ix" ON "education"."slots" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "works_course_ix" ON "education"."works" USING btree ("course_id");
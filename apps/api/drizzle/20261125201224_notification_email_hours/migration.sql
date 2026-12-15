CREATE TABLE "notification_email_hours" (
	"user_id" uuid,
	"organization_id" uuid,
	"enabled" boolean NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"days" integer[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_email_hours_pk" PRIMARY KEY("user_id","organization_id"),
	CONSTRAINT "notification_email_hours_minutes_check" CHECK ("start_minute" >= 0 AND "end_minute" <= 1440 AND "start_minute" < "end_minute"),
	CONSTRAINT "notification_email_hours_days_check" CHECK (cardinality("days") BETWEEN 1 AND 7 AND "days" <@ ARRAY[1, 2, 3, 4, 5, 6, 7])
);
--> statement-breakpoint
ALTER TABLE "notification_email_hours" ADD CONSTRAINT "notification_email_hours_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_email_hours" ADD CONSTRAINT "notification_email_hours_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;
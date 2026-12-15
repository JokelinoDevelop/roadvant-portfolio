CREATE TYPE "cancellation_email_status" AS ENUM('queued', 'sending', 'sent', 'failed', 'unavailable');--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "status" "cancellation_email_status" DEFAULT 'queued'::"cancellation_email_status" NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "attempt_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "last_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "claim_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "failure_summary" text;--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "driver_cancellation_emails_recovery_idx" ON "driver_cancellation_emails" ("status","next_attempt_at","claim_expires_at");--> statement-breakpoint
ALTER TABLE "driver_cancellation_emails" ADD CONSTRAINT "driver_cancellation_emails_attempt_count_check" CHECK ("attempt_count" >= 0 AND "attempt_count" <= 3);
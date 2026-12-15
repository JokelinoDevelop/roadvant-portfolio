ALTER TYPE "notification_kind" ADD VALUE 'approaching_stop' BEFORE 'driver_request_received';--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'arrival_far_from_stop' BEFORE 'driver_request_received';--> statement-breakpoint
CREATE TABLE "tracking_link_approach_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"link_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "tracking_link_approach_emails_attempts_check" CHECK ("attempts" BETWEEN 0 AND 3)
);
--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "arrival_far_from_stop_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "visited_out_of_order_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_links" ADD COLUMN "recipient_email" text;--> statement-breakpoint
CREATE UNIQUE INDEX "tracking_link_approach_emails_link_stop_uidx" ON "tracking_link_approach_emails" ("link_id","stop_id");--> statement-breakpoint
CREATE INDEX "tracking_link_approach_emails_pending_idx" ON "tracking_link_approach_emails" ("created_at") WHERE "status" = 'pending';--> statement-breakpoint
ALTER TABLE "tracking_link_approach_emails" ADD CONSTRAINT "tracking_link_approach_emails_AWwD4YM9YMw3_fkey" FOREIGN KEY ("link_id") REFERENCES "delivery_tracking_links"("id") ON DELETE CASCADE;
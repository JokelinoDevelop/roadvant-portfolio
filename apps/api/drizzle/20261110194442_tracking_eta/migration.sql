ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_stop_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_point_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "unmarked_visit_stop_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_remaining_duration_nonnegative_check" CHECK ("remaining_duration_seconds" IS NULL OR "remaining_duration_seconds" >= 0);
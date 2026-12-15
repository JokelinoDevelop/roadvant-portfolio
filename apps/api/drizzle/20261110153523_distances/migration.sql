ALTER TABLE "deliveries" ADD COLUMN "driving_leg_distances_meters" integer[];--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_distance_meters" integer;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_distance_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_remaining_distance_nonnegative_check" CHECK ("remaining_distance_meters" IS NULL OR "remaining_distance_meters" >= 0);
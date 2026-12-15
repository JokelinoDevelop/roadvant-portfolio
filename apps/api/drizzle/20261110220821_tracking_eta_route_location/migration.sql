ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_stop_latitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "remaining_stop_longitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "unmarked_visit_point_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" DROP COLUMN "remaining_distance_at";--> statement-breakpoint
-- Stored routes lack the stop location and visit checks their point time, so
-- the checks below would reject them. Both are caches the next job refills.
UPDATE "delivery_tracking_sessions" SET "remaining_distance_meters" = NULL, "remaining_duration_seconds" = NULL, "remaining_stop_id" = NULL, "remaining_point_at" = NULL, "unmarked_visit_stop_id" = NULL WHERE num_nonnulls("remaining_distance_meters", "remaining_duration_seconds", "remaining_stop_id", "remaining_point_at", "unmarked_visit_stop_id") > 0;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_remaining_route_complete_check" CHECK (num_nulls("remaining_distance_meters", "remaining_duration_seconds", "remaining_stop_id", "remaining_stop_latitude", "remaining_stop_longitude", "remaining_point_at") IN (0, 6));--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_unmarked_visit_complete_check" CHECK (("unmarked_visit_stop_id" IS NULL) = ("unmarked_visit_point_at" IS NULL));
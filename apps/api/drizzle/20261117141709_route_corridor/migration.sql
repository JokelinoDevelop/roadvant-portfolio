ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "route_path" geography(LineString,4326);--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "route_path_stop_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "route_off_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_route_path_complete_check" CHECK (("route_path" IS NULL) = ("route_path_stop_id" IS NULL));
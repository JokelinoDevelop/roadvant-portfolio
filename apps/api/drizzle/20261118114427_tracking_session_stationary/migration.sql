ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "stationary_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "stationary_latitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "stationary_longitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "stationary_point_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_stationary_complete_check" CHECK (num_nulls("stationary_since", "stationary_latitude", "stationary_longitude", "stationary_point_at") IN (0, 4));
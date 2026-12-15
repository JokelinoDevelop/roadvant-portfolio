CREATE TABLE "stop_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"session_id" uuid,
	"stop_id" uuid NOT NULL,
	"customer_location_id" uuid,
	"entered_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_inside_at" timestamp with time zone NOT NULL,
	"exited_at" timestamp with time zone,
	"exit_pending_since" timestamp with time zone,
	"exit_pending_points" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stop_visits_time_order_check" CHECK ("last_inside_at" >= "entered_at" AND ("confirmed_at" IS NULL OR "confirmed_at" >= "entered_at") AND ("exited_at" IS NULL OR "exited_at" = "last_inside_at")),
	CONSTRAINT "stop_visits_closed_confirmed_check" CHECK ("exited_at" IS NULL OR "confirmed_at" IS NOT NULL),
	CONSTRAINT "stop_visits_exit_pending_check" CHECK ("exit_pending_points" >= 0 AND ("exit_pending_since" IS NULL) = ("exit_pending_points" = 0))
);
--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "geo_position" geography(Point,4326) GENERATED ALWAYS AS (CASE WHEN latitude IS NULL OR longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography END) STORED;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "arrival_radius_meters" integer;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "arrival_outline" geography(Polygon,4326);--> statement-breakpoint
ALTER TABLE "customer_locations" ADD COLUMN "geo_position" geography(Point,4326) GENERATED ALWAYS AS (CASE WHEN latitude IS NULL OR longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography END) STORED;--> statement-breakpoint
ALTER TABLE "customer_locations" ADD COLUMN "arrival_radius_meters" integer;--> statement-breakpoint
ALTER TABLE "customer_locations" ADD COLUMN "arrival_outline" geography(Polygon,4326);--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "geofence_cursor_sequence" bigint;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "geofence_rewind_sequence" bigint;--> statement-breakpoint
CREATE INDEX "customer_locations_geo_position_gist_idx" ON "customer_locations" USING gist ("geo_position");--> statement-breakpoint
CREATE INDEX "customer_locations_arrival_outline_gist_idx" ON "customer_locations" USING gist ("arrival_outline");--> statement-breakpoint
CREATE UNIQUE INDEX "stop_visits_session_stop_entered_uidx" ON "stop_visits" ("session_id","stop_id","entered_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stop_visits_one_open_per_session_stop_uidx" ON "stop_visits" ("session_id","stop_id") WHERE "exited_at" IS NULL;--> statement-breakpoint
CREATE INDEX "stop_visits_delivery_entered_idx" ON "stop_visits" ("delivery_id","entered_at");--> statement-breakpoint
CREATE INDEX "stop_visits_customer_location_exited_idx" ON "stop_visits" ("customer_location_id","exited_at") WHERE "exited_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "stop_visits" ADD CONSTRAINT "stop_visits_session_id_delivery_tracking_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "delivery_tracking_sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "stop_visits" ADD CONSTRAINT "stop_visits_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_visits" ADD CONSTRAINT "stop_visits_customer_location_id_customer_locations_id_fkey" FOREIGN KEY ("customer_location_id") REFERENCES "customer_locations"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "stop_visits" ADD CONSTRAINT "stop_visits_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_arrival_radius_check" CHECK ("arrival_radius_meters" IS NULL OR "arrival_radius_meters" BETWEEN 50 AND 5000);--> statement-breakpoint
ALTER TABLE "customer_locations" ADD CONSTRAINT "customer_locations_arrival_radius_check" CHECK ("arrival_radius_meters" IS NULL OR "arrival_radius_meters" BETWEEN 50 AND 5000);
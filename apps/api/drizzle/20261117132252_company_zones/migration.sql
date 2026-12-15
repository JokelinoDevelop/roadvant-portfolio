CREATE TYPE "organization_zone_kind" AS ENUM('yard', 'rest_area', 'restricted', 'other');--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'zone_entered' BEFORE 'driver_request_received';--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'zone_exited' BEFORE 'driver_request_received';--> statement-breakpoint
CREATE TABLE "organization_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "organization_zone_kind" NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"geo_position" geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED,
	"arrival_radius_meters" integer,
	"arrival_outline" geography(Polygon,4326),
	"notify_on_enter" boolean DEFAULT false NOT NULL,
	"notify_on_exit" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_zones_shape_check" CHECK ("arrival_outline" IS NOT NULL OR "arrival_radius_meters" IS NOT NULL),
	CONSTRAINT "organization_zones_radius_check" CHECK ("arrival_radius_meters" IS NULL OR "arrival_radius_meters" BETWEEN 50 AND 5000),
	CONSTRAINT "organization_zones_name_check" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "organization_zones_coordinates_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
);
--> statement-breakpoint
CREATE TABLE "zone_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"session_id" uuid,
	"zone_id" uuid NOT NULL,
	"entered_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"last_inside_at" timestamp with time zone NOT NULL,
	"exited_at" timestamp with time zone,
	"exit_pending_since" timestamp with time zone,
	"exit_pending_points" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zone_visits_time_order_check" CHECK ("last_inside_at" >= "entered_at" AND ("exited_at" IS NULL OR "exited_at" = "last_inside_at")),
	CONSTRAINT "zone_visits_closed_confirmed_check" CHECK ("exited_at" IS NULL OR "confirmed_at" IS NOT NULL),
	CONSTRAINT "zone_visits_exit_pending_check" CHECK ("exit_pending_points" >= 0 AND ("exit_pending_since" IS NULL) = ("exit_pending_points" = 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "organization_zones_organization_id_uidx" ON "organization_zones" ("organization_id","id");--> statement-breakpoint
CREATE INDEX "organization_zones_active_idx" ON "organization_zones" ("organization_id","name") WHERE "archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "organization_zones_geo_position_gist_idx" ON "organization_zones" USING gist ("geo_position");--> statement-breakpoint
CREATE INDEX "organization_zones_arrival_outline_gist_idx" ON "organization_zones" USING gist ("arrival_outline");--> statement-breakpoint
CREATE UNIQUE INDEX "zone_visits_session_zone_entered_uidx" ON "zone_visits" ("session_id","zone_id","entered_at");--> statement-breakpoint
CREATE UNIQUE INDEX "zone_visits_one_open_per_session_zone_uidx" ON "zone_visits" ("session_id","zone_id") WHERE "exited_at" IS NULL;--> statement-breakpoint
CREATE INDEX "zone_visits_delivery_entered_idx" ON "zone_visits" ("delivery_id","entered_at");--> statement-breakpoint
ALTER TABLE "organization_zones" ADD CONSTRAINT "organization_zones_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "organization_zones" ADD CONSTRAINT "organization_zones_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "zone_visits" ADD CONSTRAINT "zone_visits_session_id_delivery_tracking_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "delivery_tracking_sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "zone_visits" ADD CONSTRAINT "zone_visits_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "zone_visits" ADD CONSTRAINT "zone_visits_zone_organization_fk" FOREIGN KEY ("organization_id","zone_id") REFERENCES "organization_zones"("organization_id","id") ON DELETE CASCADE;
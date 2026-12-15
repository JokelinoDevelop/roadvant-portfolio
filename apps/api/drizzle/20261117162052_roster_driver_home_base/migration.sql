ALTER TABLE "roster_drivers" ADD COLUMN "home_street" text;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_city" text;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_region" text;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_postal_code" text;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_country" text;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_latitude" double precision;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_longitude" double precision;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_geocode_status" "stop_geocode_status";--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "home_position" geography(Point,4326) GENERATED ALWAYS AS (CASE WHEN home_latitude IS NULL OR home_longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(home_longitude, home_latitude), 4326)::geography END) STORED;--> statement-breakpoint
CREATE INDEX "roster_drivers_home_geocode_pending_idx" ON "roster_drivers" ("updated_at") WHERE "home_geocode_status" = 'pending' AND "archived_at" IS NULL;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_home_base_complete_check" CHECK (num_nulls("home_city", "home_region", "home_country", "home_geocode_status") IN (0, 4) AND ("home_city" IS NOT NULL OR ("home_street" IS NULL AND "home_postal_code" IS NULL)));--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_home_base_text_check" CHECK (("home_city" IS NULL OR (length(btrim("home_city")) > 0 AND length(btrim("home_region")) > 0 AND length(btrim("home_country")) > 0)) AND ("home_street" IS NULL OR length(btrim("home_street")) > 0) AND ("home_postal_code" IS NULL OR length(btrim("home_postal_code")) > 0));--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_home_coordinates_resolved_check" CHECK (coalesce("home_geocode_status" = 'resolved', false) = ("home_latitude" IS NOT NULL AND "home_longitude" IS NOT NULL) AND ("home_latitude" IS NULL) = ("home_longitude" IS NULL));--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_home_coordinates_range_check" CHECK (("home_latitude" IS NULL OR "home_latitude" BETWEEN -90 AND 90) AND ("home_longitude" IS NULL OR "home_longitude" BETWEEN -180 AND 180));
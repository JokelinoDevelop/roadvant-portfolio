CREATE TYPE "stop_geocode_status" AS ENUM('pending', 'resolved', 'unresolved', 'failed');--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "geocode_status" "stop_geocode_status" DEFAULT 'pending'::"stop_geocode_status" NOT NULL;--> statement-breakpoint
CREATE INDEX "delivery_stops_geocode_pending_idx" ON "delivery_stops" ("updated_at") WHERE "geocode_status" = 'pending' AND "archived_at" IS NULL;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_coordinates_resolved_check" CHECK (("geocode_status" = 'resolved') = ("latitude" IS NOT NULL AND "longitude" IS NOT NULL) AND ("latitude" IS NULL) = ("longitude" IS NULL));--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_coordinates_range_check" CHECK (("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90) AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180));--> statement-breakpoint
-- Existing stops without a street, city and country cannot be placed; the rest stay pending for the geocoding worker.
UPDATE "delivery_stops" SET "geocode_status" = 'unresolved' WHERE coalesce(btrim("street"), '') = '' OR coalesce(btrim("city"), '') = '' OR coalesce(btrim("country"), '') = '';

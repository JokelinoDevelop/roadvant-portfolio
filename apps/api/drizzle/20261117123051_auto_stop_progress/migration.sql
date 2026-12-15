CREATE TYPE "milestone_source" AS ENUM('driver', 'broker', 'detected');--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "auto_stop_progress_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "arrival_source" "milestone_source";--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "departure_source" "milestone_source";--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "arrival_visit_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "departure_visit_id" uuid;--> statement-breakpoint
ALTER TABLE "stop_milestone_history" ADD COLUMN "source" "milestone_source";--> statement-breakpoint
-- A row written by the stop's assigned driver is the driver's tap; anything else was the broker.
UPDATE "stop_milestone_history" h SET "source" = CASE WHEN EXISTS (
  SELECT 1 FROM "delivery_stops" s
  JOIN "driver_requests" r ON r."delivery_id" = s."delivery_id"
  WHERE s."id" = h."stop_id" AND r."matched_user_id" = h."actor_id"
) AND NOT h."is_broker_correction" THEN 'driver'::"milestone_source" ELSE 'broker'::"milestone_source" END;--> statement-breakpoint
ALTER TABLE "stop_milestone_history" ALTER COLUMN "source" SET NOT NULL;--> statement-breakpoint
-- A recorded time takes the source of its latest history row (broker when none exists).
UPDATE "delivery_stops" s SET
  "arrival_source" = CASE WHEN s."arrived_at" IS NULL THEN NULL ELSE coalesce((
    SELECT h."source" FROM "stop_milestone_history" h
    WHERE h."stop_id" = s."id" AND h."milestone" = 'arrival'
    ORDER BY h."occurred_at" DESC LIMIT 1
  ), 'broker') END,
  "departure_source" = CASE WHEN s."departed_at" IS NULL THEN NULL ELSE coalesce((
    SELECT h."source" FROM "stop_milestone_history" h
    WHERE h."stop_id" = s."id" AND h."milestone" = 'departure'
    ORDER BY h."occurred_at" DESC LIMIT 1
  ), 'broker') END
WHERE s."arrived_at" IS NOT NULL OR s."departed_at" IS NOT NULL;

ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "last_position" geography(Point,4326);--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD COLUMN "last_position_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_last_position_complete_check" CHECK (("last_position" IS NULL) = ("last_position_at" IS NULL));--> statement-breakpoint
-- Backfill open sessions from their newest point with usable accuracy (the geofence engine's 100 m limit).
WITH "newest" AS (
  SELECT DISTINCT ON (p.session_id) p.session_id, p.latitude, p.longitude, p.captured_at
  FROM "delivery_tracking_points" p
  JOIN "delivery_tracking_sessions" open_session
    ON open_session.id = p.session_id AND open_session.ended_at IS NULL
  WHERE p.accuracy IS NULL OR p.accuracy <= 100
  ORDER BY p.session_id, p.captured_at DESC, p.id DESC
)
UPDATE "delivery_tracking_sessions" AS s
SET "last_position" = ST_SetSRID(ST_MakePoint(newest.longitude, newest.latitude), 4326)::geography,
  "last_position_at" = newest.captured_at
FROM "newest"
WHERE s.id = newest.session_id;

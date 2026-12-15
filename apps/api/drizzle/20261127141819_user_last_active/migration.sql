ALTER TABLE "users" ADD COLUMN "last_active_at" timestamp;--> statement-breakpoint
-- Start from the sessions still on record; the session hooks keep it current.
UPDATE "users" SET "last_active_at" = "activity"."last_active_at"
FROM (
	SELECT "user_id", max("updated_at") AS "last_active_at"
	FROM "sessions"
	WHERE "impersonated_by" IS NULL
	GROUP BY "user_id"
) AS "activity"
WHERE "activity"."user_id" = "users"."id";

ALTER TABLE "organizations" ADD COLUMN "setup_guide_dismissed_at" timestamp;--> statement-breakpoint
-- The guide is for organizations starting out: ones already dispatching never see it.
UPDATE "organizations" SET "setup_guide_dismissed_at" = (now() AT TIME ZONE 'UTC') WHERE EXISTS (SELECT 1 FROM "deliveries" WHERE "deliveries"."organization_id" = "organizations"."id");

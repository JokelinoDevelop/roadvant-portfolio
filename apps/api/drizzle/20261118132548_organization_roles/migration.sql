-- The one-owner index compares the role to the enum, so it cannot outlive the type change.
DROP INDEX "members_one_owner_per_organization_uidx";--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
-- `member` split into the brokerage roles; existing rows become brokers.
UPDATE "members" SET "role" = 'broker' WHERE "role" = 'member';--> statement-breakpoint
UPDATE "invitations" SET "role" = 'broker' WHERE "role" = 'member';--> statement-breakpoint
DROP TYPE "organization_role";--> statement-breakpoint
CREATE TYPE "organization_role" AS ENUM('owner', 'manager', 'broker', 'dispatcher', 'accounting');--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "role" SET DATA TYPE "organization_role" USING "role"::"organization_role";--> statement-breakpoint
CREATE UNIQUE INDEX "members_one_owner_per_organization_uidx" ON "members" ("organization_id") WHERE "role" = 'owner';
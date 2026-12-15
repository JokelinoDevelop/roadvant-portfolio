CREATE TYPE "organization_export_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "organization_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"status" "organization_export_status" DEFAULT 'pending'::"organization_export_status" NOT NULL,
	"storage_key" text,
	"byte_size" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "deletion_requested_at" timestamp;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "deletion_scheduled_for" timestamp;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "deletion_reminder_sent_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_exports_one_pending_uidx" ON "organization_exports" ("organization_id") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "organization_exports_organization_created_idx" ON "organization_exports" ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "organization_exports_expires_idx" ON "organization_exports" ("expires_at") WHERE "expires_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_exports" ADD CONSTRAINT "organization_exports_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "organization_exports" ADD CONSTRAINT "organization_exports_requested_by_users_id_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id");
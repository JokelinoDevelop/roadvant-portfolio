CREATE TYPE "notification_kind" AS ENUM('request_accepted', 'request_declined', 'request_expired', 'stop_arrived', 'delivery_completed', 'running_late', 'location_lost', 'proof_uploaded', 'driver_request_received', 'driver_request_withdrawn', 'driver_stops_changed', 'driver_message_received');--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"kind" "notification_kind" NOT NULL,
	"delivery_id" uuid,
	"payload" jsonb NOT NULL,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "deliveries_open_id_idx" ON "deliveries" ("id") WHERE "status" IN ('awaiting_driver', 'active');--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_recipient_dedupe_uidx" ON "notifications" ("recipient_user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_recipient_organization_created_idx" ON "notifications" ("recipient_user_id","organization_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_recipient_organization_unread_idx" ON "notifications" ("recipient_user_id","organization_id") WHERE "read_at" IS NULL;--> statement-breakpoint
CREATE INDEX "notifications_dedupe_idx" ON "notifications" ("dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_created_idx" ON "notifications" ("created_at");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
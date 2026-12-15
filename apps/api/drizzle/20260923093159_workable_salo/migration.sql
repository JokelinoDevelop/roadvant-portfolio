CREATE TYPE "delivery_status" AS ENUM('draft', 'awaiting_driver', 'active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "delivery_stop_type" AS ENUM('pickup', 'dropoff');--> statement-breakpoint
CREATE TYPE "driver_request_state" AS ENUM('pending', 'accepted', 'declined', 'revoked');--> statement-breakpoint
CREATE TYPE "request_email_dispatch_status" AS ENUM('queued', 'sending', 'sent', 'failed', 'suppressed');--> statement-breakpoint
CREATE TYPE "stop_milestone_type" AS ENUM('arrival', 'departure');--> statement-breakpoint
CREATE TABLE "deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"load_number" text NOT NULL,
	"customer_reference" text,
	"carrier_reference" text,
	"notes" text,
	"status" "delivery_status" DEFAULT 'draft'::"delivery_status" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_by" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deliveries_version_positive_check" CHECK ("version" > 0)
);
--> statement-breakpoint
CREATE TABLE "delivery_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"delivery_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"type" "delivery_stop_type" NOT NULL,
	"location_name" text NOT NULL,
	"street" text NOT NULL,
	"city" text NOT NULL,
	"region" text,
	"postal_code" text,
	"country" text NOT NULL,
	"time_zone" text NOT NULL,
	"appointment_start" timestamp with time zone,
	"appointment_end" timestamp with time zone,
	"instructions" text,
	"arrived_at" timestamp with time zone,
	"departed_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_stops_position_nonnegative_check" CHECK ("position" >= 0),
	CONSTRAINT "delivery_stops_appointment_order_check" CHECK ("appointment_start" IS NULL OR "appointment_end" IS NULL OR "appointment_end" > "appointment_start"),
	CONSTRAINT "delivery_stops_milestone_order_check" CHECK ("arrived_at" IS NULL OR "departed_at" IS NULL OR "departed_at" >= "arrived_at")
);
--> statement-breakpoint
CREATE TABLE "driver_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"delivery_id" uuid NOT NULL,
	"email" text NOT NULL,
	"matched_user_id" uuid,
	"state" "driver_request_state" DEFAULT 'pending'::"driver_request_state" NOT NULL,
	"sender_id" uuid NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"declined_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"transitioned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_email_dispatches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"request_id" uuid NOT NULL,
	"status" "request_email_dispatch_status" DEFAULT 'queued'::"request_email_dispatch_status" NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"claim_expires_at" timestamp with time zone,
	"failure_summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stop_milestone_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"stop_id" uuid NOT NULL,
	"milestone" "stop_milestone_type" NOT NULL,
	"old_value" timestamp with time zone,
	"new_value" timestamp with time zone,
	"actor_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_broker_correction" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_organization_load_number_uidx" ON "deliveries" ("organization_id","load_number");--> statement-breakpoint
CREATE INDEX "deliveries_organization_created_at_idx" ON "deliveries" ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_stops_current_position_uidx" ON "delivery_stops" ("delivery_id","position") WHERE "archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "delivery_stops_delivery_idx" ON "delivery_stops" ("delivery_id");--> statement-breakpoint
CREATE UNIQUE INDEX "driver_requests_one_active_per_delivery_uidx" ON "driver_requests" ("delivery_id") WHERE "state" IN ('pending', 'accepted');--> statement-breakpoint
CREATE INDEX "driver_requests_matched_user_idx" ON "driver_requests" ("matched_user_id");--> statement-breakpoint
CREATE INDEX "request_email_dispatches_request_created_idx" ON "request_email_dispatches" ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "stop_milestone_history_stop_occurred_idx" ON "stop_milestone_history" ("stop_id","occurred_at");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_completed_by_users_id_fkey" FOREIGN KEY ("completed_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_cancelled_by_users_id_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_matched_user_id_users_id_fkey" FOREIGN KEY ("matched_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_sender_id_users_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_transitioned_by_users_id_fkey" FOREIGN KEY ("transitioned_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "request_email_dispatches" ADD CONSTRAINT "request_email_dispatches_request_id_driver_requests_id_fkey" FOREIGN KEY ("request_id") REFERENCES "driver_requests"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_milestone_history" ADD CONSTRAINT "stop_milestone_history_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "stop_milestone_history" ADD CONSTRAINT "stop_milestone_history_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");
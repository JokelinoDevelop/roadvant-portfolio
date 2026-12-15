CREATE TYPE "tracking_end_reason" AS ENUM('driver_stop', 'completed', 'driver_cancellation', 'broker_action', 'startup_failure', 'authentication_loss', 'permission_loss', 'device_recovery');--> statement-breakpoint
ALTER TYPE "driver_request_state" ADD VALUE 'cancelled';--> statement-breakpoint
CREATE TABLE "delivery_tracking_commands" (
	"actor_id" uuid,
	"command_id" uuid,
	"operation" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"outcome" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "delivery_tracking_commands_pkey" PRIMARY KEY("actor_id","command_id"),
	CONSTRAINT "tracking_commands_completion_check" CHECK (("outcome" IS NULL) = ("completed_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "delivery_tracking_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"session_id" uuid NOT NULL,
	"sequence" bigint NOT NULL,
	"client_captured_at" timestamp with time zone NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy" double precision,
	CONSTRAINT "tracking_points_sequence_check" CHECK ("sequence" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "tracking_points_coordinates_check" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180),
	CONSTRAINT "tracking_points_accuracy_check" CHECK ("accuracy" IS NULL OR ("accuracy" >= 0 AND "accuracy" < 'Infinity'::float8))
);
--> statement-breakpoint
CREATE TABLE "delivery_tracking_sessions" (
	"id" uuid PRIMARY KEY,
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"installation_id" uuid NOT NULL,
	"server_started_at" timestamp with time zone NOT NULL,
	"client_started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"client_stopped_at" timestamp with time zone,
	"end_reason" "tracking_end_reason",
	"stop_received_at" timestamp with time zone,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracking_sessions_closure_check" CHECK (("ended_at" IS NULL AND "end_reason" IS NULL) OR ("ended_at" IS NOT NULL AND "end_reason" IS NOT NULL AND "ended_at" >= "server_started_at"))
);
--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "cancelled_by" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_organization_id_uidx" ON "deliveries" ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "driver_requests_assignment_identity_uidx" ON "driver_requests" ("id","delivery_id","matched_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tracking_points_session_sequence_uidx" ON "delivery_tracking_points" ("session_id","sequence");--> statement-breakpoint
CREATE INDEX "tracking_points_session_capture_id_idx" ON "delivery_tracking_points" ("session_id","captured_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "tracking_sessions_one_open_per_driver_uidx" ON "delivery_tracking_sessions" ("driver_id") WHERE "ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "tracking_sessions_delivery_start_id_idx" ON "delivery_tracking_sessions" ("delivery_id","server_started_at","id");--> statement-breakpoint
CREATE INDEX "tracking_sessions_request_idx" ON "delivery_tracking_sessions" ("request_id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_cancelled_by_users_id_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_tracking_commands" ADD CONSTRAINT "delivery_tracking_commands_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_tracking_points" ADD CONSTRAINT "delivery_tracking_points_uUxEbOfcGuFI_fkey" FOREIGN KEY ("session_id") REFERENCES "delivery_tracking_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "delivery_tracking_sessions_driver_id_users_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_tracking_sessions" ADD CONSTRAINT "tracking_sessions_assignment_driver_fk" FOREIGN KEY ("request_id","delivery_id","driver_id") REFERENCES "driver_requests"("id","delivery_id","matched_user_id");
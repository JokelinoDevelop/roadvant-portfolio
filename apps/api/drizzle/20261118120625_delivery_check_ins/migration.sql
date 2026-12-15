CREATE TYPE "check_in_answer" AS ENUM('on_my_way', 'stopped_traffic', 'stopped_break', 'at_stop_waiting', 'problem');--> statement-breakpoint
CREATE TYPE "check_in_state" AS ENUM('open', 'answered', 'expired', 'voided');--> statement-breakpoint
CREATE TYPE "check_in_trigger" AS ENUM('running_late', 'no_location', 'manual');--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'check_in_answered' BEFORE 'driver_request_received';--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'check_in_unanswered' BEFORE 'driver_request_received';--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE 'driver_check_in_requested';--> statement-breakpoint
CREATE TABLE "delivery_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"trigger" "check_in_trigger" NOT NULL,
	"state" "check_in_state" DEFAULT 'open'::"check_in_state" NOT NULL,
	"requested_by_user_id" uuid,
	"requested_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone,
	"answer" "check_in_answer",
	"delay_minutes" integer,
	"note" text,
	"answer_latitude" double precision,
	"answer_longitude" double precision,
	"closed_at" timestamp with time zone,
	CONSTRAINT "delivery_check_ins_expiry_after_request_check" CHECK ("expires_at" > "requested_at"),
	CONSTRAINT "delivery_check_ins_manual_requester_check" CHECK (("trigger" = 'manual') = ("requested_by_user_id" IS NOT NULL)),
	CONSTRAINT "delivery_check_ins_answered_check" CHECK (("state" = 'answered') = ("answered_at" IS NOT NULL AND "answer" IS NOT NULL)),
	CONSTRAINT "delivery_check_ins_closed_check" CHECK (("state" IN ('expired', 'voided')) = ("closed_at" IS NOT NULL)),
	CONSTRAINT "delivery_check_ins_delay_check" CHECK ("delay_minutes" IS NULL OR "delay_minutes" IN (15, 30, 60, 90)),
	CONSTRAINT "delivery_check_ins_note_length_check" CHECK ("note" IS NULL OR char_length("note") BETWEEN 1 AND 280),
	CONSTRAINT "delivery_check_ins_answer_position_check" CHECK (("answer_latitude" IS NULL) = ("answer_longitude" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_check_ins_one_open_per_delivery_uidx" ON "delivery_check_ins" ("delivery_id") WHERE "state" = 'open';--> statement-breakpoint
CREATE INDEX "delivery_check_ins_delivery_requested_idx" ON "delivery_check_ins" ("delivery_id","requested_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "delivery_check_ins_open_expires_idx" ON "delivery_check_ins" ("expires_at") WHERE "state" = 'open';--> statement-breakpoint
ALTER TABLE "delivery_check_ins" ADD CONSTRAINT "delivery_check_ins_driver_id_users_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_check_ins" ADD CONSTRAINT "delivery_check_ins_requested_by_user_id_users_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_check_ins" ADD CONSTRAINT "delivery_check_ins_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_check_ins" ADD CONSTRAINT "delivery_check_ins_assignment_driver_fk" FOREIGN KEY ("request_id","delivery_id","driver_id") REFERENCES "driver_requests"("id","delivery_id","matched_user_id");
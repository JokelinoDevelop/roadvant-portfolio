CREATE TYPE "accessorial_kind" AS ENUM('detention', 'lumper');--> statement-breakpoint
CREATE TYPE "accessorial_status" AS ENUM('pending', 'approved', 'waived', 'billed');--> statement-breakpoint
CREATE TYPE "detention_rule_source" AS ENUM('organization', 'customer');--> statement-breakpoint
ALTER TYPE "proof_file_kind" ADD VALUE 'lumper_receipt';--> statement-breakpoint
CREATE TABLE "delivery_accessorials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"kind" "accessorial_kind" NOT NULL,
	"status" "accessorial_status" DEFAULT 'pending'::"accessorial_status" NOT NULL,
	"minutes" integer,
	"rate_cents" integer,
	"free_minutes" integer,
	"rounding_minutes" integer,
	"rule_source" "detention_rule_source",
	"wait_started_at" timestamp with time zone,
	"wait_ended_at" timestamp with time zone,
	"amount_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"receipt_file_id" uuid,
	"payment_note" text,
	"note" text,
	"reported_by" uuid,
	"adjusted_by" uuid,
	"adjusted_at" timestamp with time zone,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_accessorials_detention_fields_check" CHECK ("kind" <> 'detention' OR ("minutes" IS NOT NULL AND "rate_cents" IS NOT NULL AND "free_minutes" IS NOT NULL AND "rounding_minutes" IS NOT NULL AND "rule_source" IS NOT NULL AND "wait_started_at" IS NOT NULL AND "wait_ended_at" IS NOT NULL)),
	CONSTRAINT "delivery_accessorials_lumper_fields_check" CHECK ("kind" <> 'lumper' OR "receipt_file_id" IS NOT NULL),
	CONSTRAINT "delivery_accessorials_amounts_check" CHECK ("amount_cents" >= 0 AND ("minutes" IS NULL OR "minutes" >= 0)),
	CONSTRAINT "delivery_accessorials_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "delivery_accessorials_decision_check" CHECK (("status" = 'pending') = ("decided_at" IS NULL)),
	CONSTRAINT "delivery_accessorials_adjustment_check" CHECK (("adjusted_at" IS NULL) = ("adjusted_by" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "organization_accessorial_settings" (
	"organization_id" uuid PRIMARY KEY,
	"currency" text DEFAULT 'USD' NOT NULL,
	"detention_free_minutes" integer DEFAULT 120 NOT NULL,
	"detention_rate_cents" integer,
	"detention_rounding_minutes" integer DEFAULT 15 NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_accessorial_settings_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "organization_accessorial_settings_free_minutes_check" CHECK ("detention_free_minutes" >= 0),
	CONSTRAINT "organization_accessorial_settings_rate_check" CHECK ("detention_rate_cents" IS NULL OR "detention_rate_cents" >= 0),
	CONSTRAINT "organization_accessorial_settings_rounding_check" CHECK ("detention_rounding_minutes" BETWEEN 1 AND 60)
);
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "detention_free_minutes" integer;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "detention_rate_cents" integer;--> statement-breakpoint
CREATE INDEX "delivery_accessorials_delivery_idx" ON "delivery_accessorials" ("delivery_id");--> statement-breakpoint
CREATE INDEX "delivery_accessorials_stop_idx" ON "delivery_accessorials" ("stop_id");--> statement-breakpoint
CREATE INDEX "delivery_accessorials_pending_delivery_idx" ON "delivery_accessorials" ("delivery_id") WHERE "status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_accessorials_detention_stop_uidx" ON "delivery_accessorials" ("stop_id") WHERE "kind" = 'detention';--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_accessorials_receipt_file_uidx" ON "delivery_accessorials" ("receipt_file_id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_receipt_file_id_stop_proof_files_id_fkey" FOREIGN KEY ("receipt_file_id") REFERENCES "stop_proof_files"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_reported_by_users_id_fkey" FOREIGN KEY ("reported_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_adjusted_by_users_id_fkey" FOREIGN KEY ("adjusted_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_decided_by_users_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_organization_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "organization_accessorial_settings" ADD CONSTRAINT "organization_accessorial_settings_tv6BNSkeASLU_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "organization_accessorial_settings" ADD CONSTRAINT "organization_accessorial_settings_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_detention_override_check" CHECK (("detention_free_minutes" IS NULL OR "detention_free_minutes" >= 0) AND ("detention_rate_cents" IS NULL OR "detention_rate_cents" >= 0));
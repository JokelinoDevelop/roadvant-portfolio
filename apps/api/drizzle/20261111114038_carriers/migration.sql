CREATE TYPE "carrier_status" AS ENUM('active', 'blocked');--> statement-breakpoint
CREATE TYPE "accessorial_party" AS ENUM('receivable', 'payable');--> statement-breakpoint
ALTER TYPE "accessorial_status" ADD VALUE 'paid';--> statement-breakpoint
ALTER TYPE "detention_rule_source" ADD VALUE 'carrier';--> statement-breakpoint
CREATE TABLE "carrier_drivers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"carrier_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carrier_drivers_name_nonblank_check" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "carrier_drivers_email_lowercase_check" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
CREATE TABLE "carriers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"mc_number" text,
	"dot_number" text,
	"status" "carrier_status" DEFAULT 'active'::"carrier_status" NOT NULL,
	"contact_name" text,
	"contact_email" text,
	"contact_phone" text,
	"dispatch_email" text,
	"notes" text,
	"detention_free_minutes" integer,
	"detention_rate_cents" integer,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carriers_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "carriers_name_nonblank_check" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "carriers_numbers_normalized_check" CHECK (("mc_number" IS NULL OR "mc_number" ~ '^[1-9][0-9]{0,7}$') AND ("dot_number" IS NULL OR "dot_number" ~ '^[1-9][0-9]{0,7}$')),
	CONSTRAINT "carriers_detention_terms_check" CHECK (("detention_free_minutes" IS NULL OR "detention_free_minutes" >= 0) AND ("detention_rate_cents" IS NULL OR "detention_rate_cents" >= 0))
);
--> statement-breakpoint
DROP INDEX "delivery_accessorials_detention_stop_uidx";--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "carrier_id" uuid;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "carrier_rate_cents" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "carrier_detention_free_minutes" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "carrier_detention_rate_cents" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "truck_number" text;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "trailer_number" text;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "carrier_id" uuid;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "carrier_detention_free_minutes" integer;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "carrier_detention_rate_cents" integer;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD COLUMN "party" "accessorial_party" DEFAULT 'receivable'::"accessorial_party" NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD COLUMN "source_accessorial_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD COLUMN "carrier_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_organization_id_unique" UNIQUE("organization_id","id");--> statement-breakpoint
CREATE INDEX "deliveries_organization_carrier_idx" ON "deliveries" ("organization_id","carrier_id") WHERE "carrier_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "carrier_drivers_carrier_email_uidx" ON "carrier_drivers" ("carrier_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "carriers_organization_mc_number_uidx" ON "carriers" ("organization_id","mc_number") WHERE "mc_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "carriers_organization_dot_number_uidx" ON "carriers" ("organization_id","dot_number") WHERE "dot_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "carriers_organization_name_idx" ON "carriers" ("organization_id","name");--> statement-breakpoint
CREATE INDEX "carriers_created_by_idx" ON "carriers" ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_accessorials_detention_stop_party_uidx" ON "delivery_accessorials" ("stop_id","party") WHERE "kind" = 'detention';--> statement-breakpoint
CREATE INDEX "delivery_accessorials_carrier_idx" ON "delivery_accessorials" ("organization_id","carrier_id") WHERE "carrier_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_accessorials_source_uidx" ON "delivery_accessorials" ("source_accessorial_id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_organization_carrier_fk" FOREIGN KEY ("organization_id","carrier_id") REFERENCES "carriers"("organization_id","id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_carrier_id_carriers_id_fkey" FOREIGN KEY ("carrier_id") REFERENCES "carriers"("id");--> statement-breakpoint
ALTER TABLE "carrier_drivers" ADD CONSTRAINT "carrier_drivers_organization_carrier_fk" FOREIGN KEY ("organization_id","carrier_id") REFERENCES "carriers"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "carriers" ADD CONSTRAINT "carriers_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "carriers" ADD CONSTRAINT "carriers_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_source_fk" FOREIGN KEY ("organization_id","source_accessorial_id") REFERENCES "delivery_accessorials"("organization_id","id");--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_carrier_fk" FOREIGN KEY ("organization_id","carrier_id") REFERENCES "carriers"("organization_id","id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_carrier_detention_terms_check" CHECK (("carrier_detention_free_minutes" IS NULL OR "carrier_detention_free_minutes" >= 0) AND ("carrier_detention_rate_cents" IS NULL OR "carrier_detention_rate_cents" >= 0));--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_carrier_rate_cents_nonnegative_check" CHECK ("carrier_rate_cents" IS NULL OR "carrier_rate_cents" >= 0);--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_equipment_numbers_check" CHECK (("truck_number" IS NULL OR length(btrim("truck_number")) BETWEEN 1 AND 20) AND ("trailer_number" IS NULL OR length(btrim("trailer_number")) BETWEEN 1 AND 20));--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_party_check" CHECK (("party" = 'receivable' AND "carrier_id" IS NULL AND "source_accessorial_id" IS NULL) OR ("party" = 'payable' AND "kind" = 'detention' AND "carrier_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "delivery_accessorials" ADD CONSTRAINT "delivery_accessorials_settlement_status_check" CHECK (("status"::text <> 'billed' OR "party" = 'receivable') AND ("status"::text <> 'paid' OR "party" = 'payable'));
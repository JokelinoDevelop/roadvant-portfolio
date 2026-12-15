CREATE TYPE "customer_contact_role" AS ENUM('shipping', 'receiving', 'billing', 'other');--> statement-breakpoint
CREATE TABLE "customer_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"street" text NOT NULL,
	"city" text NOT NULL,
	"region" text,
	"postal_code" text,
	"country" text NOT NULL,
	"time_zone" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"geocode_status" "stop_geocode_status" DEFAULT 'pending'::"stop_geocode_status" NOT NULL,
	"receiving_hours" text,
	"dock_notes" text,
	"default_instructions" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_locations_required_text_check" CHECK (length(btrim("name")) > 0 AND length(btrim("street")) > 0 AND length(btrim("city")) > 0 AND length(btrim("country")) > 0),
	CONSTRAINT "customer_locations_coordinates_resolved_check" CHECK (("geocode_status" = 'resolved') = ("latitude" IS NOT NULL AND "longitude" IS NOT NULL) AND ("latitude" IS NULL) = ("longitude" IS NULL)),
	CONSTRAINT "customer_locations_coordinates_range_check" CHECK (("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90) AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180))
);
--> statement-breakpoint
CREATE TABLE "customer_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"role" "customer_contact_role" NOT NULL,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_contacts_name_nonblank_check" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "customer_contacts_email_lowercase_check" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD COLUMN "customer_location_id" uuid;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "billing_address" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "payment_terms_days" integer;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "credit_limit_cents" integer;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "credit_limit_currency" text;--> statement-breakpoint
CREATE INDEX "delivery_stops_customer_location_idx" ON "delivery_stops" ("customer_location_id");--> statement-breakpoint
CREATE INDEX "customer_locations_customer_name_idx" ON "customer_locations" ("customer_id","name");--> statement-breakpoint
CREATE INDEX "customer_locations_geocode_pending_idx" ON "customer_locations" ("updated_at") WHERE "geocode_status" = 'pending' AND "archived_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "customer_contacts_customer_email_uidx" ON "customer_contacts" ("customer_id","email");--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_customer_location_id_customer_locations_id_fkey" FOREIGN KEY ("customer_location_id") REFERENCES "customer_locations"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "customer_locations" ADD CONSTRAINT "customer_locations_organization_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "customers"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "customer_contacts" ADD CONSTRAINT "customer_contacts_organization_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "customers"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_payment_terms_days_check" CHECK ("payment_terms_days" IS NULL OR "payment_terms_days" BETWEEN 0 AND 365);--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_credit_limit_check" CHECK (("credit_limit_cents" IS NULL) = ("credit_limit_currency" IS NULL) AND ("credit_limit_cents" IS NULL OR "credit_limit_cents" >= 0) AND ("credit_limit_currency" IS NULL OR "credit_limit_currency" ~ '^[A-Z]{3}$'));
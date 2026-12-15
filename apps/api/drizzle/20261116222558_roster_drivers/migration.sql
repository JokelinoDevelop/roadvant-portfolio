CREATE TABLE "roster_drivers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"truck_number" text,
	"trailer_number" text,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roster_drivers_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "roster_drivers_name_nonblank_check" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "roster_drivers_email_lowercase_check" CHECK ("email" = lower("email")),
	CONSTRAINT "roster_drivers_equipment_numbers_check" CHECK (("truck_number" IS NULL OR length(btrim("truck_number")) BETWEEN 1 AND 20) AND ("trailer_number" IS NULL OR length(btrim("trailer_number")) BETWEEN 1 AND 20))
);
--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "roster_driver_id" uuid;--> statement-breakpoint
CREATE INDEX "deliveries_organization_roster_driver_idx" ON "deliveries" ("organization_id","roster_driver_id") WHERE "roster_driver_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "roster_drivers_organization_email_uidx" ON "roster_drivers" ("organization_id","email");--> statement-breakpoint
CREATE INDEX "roster_drivers_organization_name_idx" ON "roster_drivers" ("organization_id","name");--> statement-breakpoint
CREATE INDEX "roster_drivers_created_by_idx" ON "roster_drivers" ("created_by");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_organization_roster_driver_fk" FOREIGN KEY ("organization_id","roster_driver_id") REFERENCES "roster_drivers"("organization_id","id");--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD CONSTRAINT "roster_drivers_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_one_assignee_check" CHECK ("carrier_id" IS NULL OR "roster_driver_id" IS NULL);
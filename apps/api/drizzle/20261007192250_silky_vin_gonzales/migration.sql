-- Development-only cleanup: delivery data is disposable; preserve auth and organizations.
DELETE FROM "stop_milestone_history";--> statement-breakpoint
DELETE FROM "deliveries";--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "customer_id" uuid NOT NULL;--> statement-breakpoint
CREATE INDEX "deliveries_organization_customer_idx" ON "deliveries" ("organization_id","customer_id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_organization_customer_fk" FOREIGN KEY ("organization_id","customer_id") REFERENCES "customers"("organization_id","id");
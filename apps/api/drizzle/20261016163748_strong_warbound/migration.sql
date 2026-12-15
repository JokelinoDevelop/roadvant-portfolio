DROP TABLE "customer_code_counters";--> statement-breakpoint
ALTER TABLE "customers" DROP CONSTRAINT "customers_organization_code_unique";--> statement-breakpoint
ALTER TABLE "customers" DROP COLUMN "code";
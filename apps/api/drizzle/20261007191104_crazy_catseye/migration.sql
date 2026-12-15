CREATE TABLE "customer_code_counters" (
	"organization_id" uuid PRIMARY KEY,
	"last_number" bigint NOT NULL,
	CONSTRAINT "customer_code_counters_positive_check" CHECK ("last_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_organization_code_unique" UNIQUE("organization_id","code"),
	CONSTRAINT "customers_organization_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "customers_name_nonblank_check" CHECK (length(btrim("name")) > 0)
);
--> statement-breakpoint
CREATE INDEX "customers_organization_name_idx" ON "customers" ("organization_id","name");--> statement-breakpoint
CREATE INDEX "customers_created_by_idx" ON "customers" ("created_by");--> statement-breakpoint
ALTER TABLE "customer_code_counters" ADD CONSTRAINT "customer_code_counters_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_organizations_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");
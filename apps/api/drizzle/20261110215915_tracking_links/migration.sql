CREATE TABLE "delivery_tracking_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"label" text,
	"token_hash" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_viewed_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "delivery_tracking_links_view_count_nonnegative_check" CHECK ("view_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_tracking_links_token_hash_uidx" ON "delivery_tracking_links" ("token_hash");--> statement-breakpoint
CREATE INDEX "delivery_tracking_links_delivery_idx" ON "delivery_tracking_links" ("delivery_id","created_at");--> statement-breakpoint
ALTER TABLE "delivery_tracking_links" ADD CONSTRAINT "delivery_tracking_links_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_tracking_links" ADD CONSTRAINT "delivery_tracking_links_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
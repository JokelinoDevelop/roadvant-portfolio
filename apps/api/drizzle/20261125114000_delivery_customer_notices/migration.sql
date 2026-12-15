CREATE TABLE "delivery_customer_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"stop_id" uuid,
	"stop_label" text NOT NULL,
	"eta_at" timestamp with time zone NOT NULL,
	"minutes_after_window" integer,
	"recipients" text[] NOT NULL,
	"message" text,
	"included_tracking_link" boolean NOT NULL,
	"sent_by" uuid NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_customer_notices_recipients_check" CHECK (cardinality("recipients") >= 1)
);
--> statement-breakpoint
CREATE INDEX "delivery_customer_notices_delivery_sent_idx" ON "delivery_customer_notices" ("delivery_id","sent_at");--> statement-breakpoint
ALTER TABLE "delivery_customer_notices" ADD CONSTRAINT "delivery_customer_notices_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "delivery_customer_notices" ADD CONSTRAINT "delivery_customer_notices_sent_by_users_id_fkey" FOREIGN KEY ("sent_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_customer_notices" ADD CONSTRAINT "delivery_customer_notices_delivery_organization_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
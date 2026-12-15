CREATE TABLE "delivery_activity_events" (
	"id" text PRIMARY KEY,
	"delivery_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"actor_id" uuid,
	"details" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "delivery_activity_delivery_time_id_idx" ON "delivery_activity_events" ("delivery_id","occurred_at","id");--> statement-breakpoint
ALTER TABLE "delivery_activity_events" ADD CONSTRAINT "delivery_activity_events_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_activity_events" ADD CONSTRAINT "delivery_activity_events_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");
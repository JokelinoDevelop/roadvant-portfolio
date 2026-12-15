CREATE TABLE "delivery_route_summaries" (
	"delivery_id" uuid PRIMARY KEY,
	"organization_id" uuid NOT NULL,
	"tracked_from" timestamp with time zone,
	"tracked_until" timestamp with time zone,
	"distance_meters" integer NOT NULL,
	"driving_minutes" integer NOT NULL,
	"stopped_minutes" integer NOT NULL,
	"untracked_minutes" integer NOT NULL,
	"stop_period_count" integer NOT NULL,
	"sample_count" integer NOT NULL,
	"discarded_sample_count" integer NOT NULL,
	"route_history_removed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_route_summaries" ADD CONSTRAINT "delivery_route_summaries_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
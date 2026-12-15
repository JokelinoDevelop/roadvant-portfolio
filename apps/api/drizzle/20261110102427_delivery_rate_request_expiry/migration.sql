ALTER TABLE "deliveries" ADD COLUMN "rate_cents" integer;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_rate_cents_nonnegative_check" CHECK ("rate_cents" IS NULL OR "rate_cents" >= 0);--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_expiry_after_send_check" CHECK ("expires_at" IS NULL OR "expires_at" > "sent_at");
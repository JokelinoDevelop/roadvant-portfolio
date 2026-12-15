ALTER TABLE "deliveries" ADD COLUMN "driver_pay_cents" integer;--> statement-breakpoint
ALTER TABLE "roster_drivers" ADD COLUMN "off_duty_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_driver_pay_cents_nonnegative_check" CHECK ("driver_pay_cents" IS NULL OR "driver_pay_cents" >= 0);
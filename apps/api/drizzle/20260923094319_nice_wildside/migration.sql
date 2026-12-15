ALTER TABLE "delivery_stops" ALTER COLUMN "location_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_stops" ALTER COLUMN "street" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_stops" ALTER COLUMN "city" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_stops" ALTER COLUMN "country" DROP NOT NULL;
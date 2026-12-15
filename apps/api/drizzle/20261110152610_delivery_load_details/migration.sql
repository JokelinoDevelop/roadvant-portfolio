CREATE TYPE "equipment_type" AS ENUM('dry_van', 'reefer', 'flatbed', 'step_deck', 'power_only', 'other');--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "equipment_type" "equipment_type";--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "trailer_length_ft" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "weight_lb" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "pallet_count" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_trailer_length_ft_positive_check" CHECK ("trailer_length_ft" IS NULL OR "trailer_length_ft" > 0);--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_weight_lb_positive_check" CHECK ("weight_lb" IS NULL OR "weight_lb" > 0);--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_pallet_count_positive_check" CHECK ("pallet_count" IS NULL OR "pallet_count" > 0);
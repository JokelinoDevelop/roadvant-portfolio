ALTER TABLE "organizations" ADD COLUMN "delay_emails_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "contact_phone" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "attention_snoozed_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_customer_notices" ALTER COLUMN "sent_by" DROP NOT NULL;
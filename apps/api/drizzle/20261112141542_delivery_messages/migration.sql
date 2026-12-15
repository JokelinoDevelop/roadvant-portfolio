CREATE TYPE "delivery_message_role" AS ENUM('broker', 'driver');--> statement-breakpoint
CREATE TABLE "delivery_message_reads" (
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid,
	"user_id" uuid,
	"role" "delivery_message_role" NOT NULL,
	"last_read_message_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_message_reads_pk" PRIMARY KEY("delivery_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "delivery_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"sender_role" "delivery_message_role" NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_messages_body_length_check" CHECK (char_length("body") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE INDEX "delivery_messages_delivery_created_idx" ON "delivery_messages" ("delivery_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "delivery_message_reads" ADD CONSTRAINT "delivery_message_reads_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_message_reads" ADD CONSTRAINT "delivery_message_reads_last_read_message_fk" FOREIGN KEY ("last_read_message_id") REFERENCES "delivery_messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_message_reads" ADD CONSTRAINT "delivery_message_reads_organization_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "delivery_messages" ADD CONSTRAINT "delivery_messages_sender_id_users_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_messages" ADD CONSTRAINT "delivery_messages_organization_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
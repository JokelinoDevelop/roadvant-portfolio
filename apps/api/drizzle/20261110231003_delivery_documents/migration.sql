CREATE TYPE "delivery_document_kind" AS ENUM('rate_confirmation', 'bill_of_lading', 'invoice', 'receipt', 'other');--> statement-breakpoint
CREATE TYPE "delivery_document_status" AS ENUM('pending', 'uploaded');--> statement-breakpoint
CREATE TABLE "delivery_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"organization_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"kind" "delivery_document_kind" NOT NULL,
	"display_name" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"storage_key" text NOT NULL,
	"status" "delivery_document_status" DEFAULT 'pending'::"delivery_document_status" NOT NULL,
	"visible_to_driver" boolean DEFAULT false NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"uploaded_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_documents_byte_size_check" CHECK ("byte_size" > 0 AND "byte_size" <= 26214400),
	CONSTRAINT "delivery_documents_uploaded_at_check" CHECK (("status" = 'uploaded') = ("uploaded_at" IS NOT NULL)),
	CONSTRAINT "delivery_documents_deleted_by_check" CHECK (("deleted_at" IS NULL) = ("deleted_by" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_documents_storage_key_uidx" ON "delivery_documents" ("storage_key");--> statement-breakpoint
CREATE INDEX "delivery_documents_delivery_idx" ON "delivery_documents" ("delivery_id") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "delivery_documents_pending_created_idx" ON "delivery_documents" ("created_at") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "delivery_documents_deleted_at_idx" ON "delivery_documents" ("deleted_at") WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_documents" ADD CONSTRAINT "delivery_documents_uploaded_by_users_id_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_documents" ADD CONSTRAINT "delivery_documents_deleted_by_users_id_fkey" FOREIGN KEY ("deleted_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "delivery_documents" ADD CONSTRAINT "delivery_documents_organization_delivery_fk" FOREIGN KEY ("organization_id","delivery_id") REFERENCES "deliveries"("organization_id","id") ON DELETE CASCADE;
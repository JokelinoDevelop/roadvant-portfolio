CREATE TYPE "proof_file_kind" AS ENUM('bol_photo', 'cargo_photo', 'signature', 'exception_photo');--> statement-breakpoint
CREATE TYPE "proof_file_status" AS ENUM('pending', 'uploaded');--> statement-breakpoint
CREATE TYPE "proof_outcome" AS ENUM('clean', 'damaged', 'short', 'refused');--> statement-breakpoint
CREATE TABLE "stop_proof_files" (
	"id" uuid PRIMARY KEY,
	"stop_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"kind" "proof_file_kind" NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"object_key" text NOT NULL,
	"status" "proof_file_status" DEFAULT 'pending'::"proof_file_status" NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"uploaded_at" timestamp with time zone,
	CONSTRAINT "stop_proof_files_byte_size_check" CHECK ("byte_size" > 0 AND "byte_size" <= 10485760),
	CONSTRAINT "stop_proof_files_uploaded_at_check" CHECK (("status" = 'uploaded') = ("uploaded_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "stop_proofs" (
	"stop_id" uuid PRIMARY KEY,
	"delivery_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"outcome" "proof_outcome" NOT NULL,
	"receiver_name" text,
	"seal_number" text,
	"note" text,
	"captured_by" uuid NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stop_proofs_exception_note_check" CHECK ("outcome" = 'clean' OR "note" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "stop_proof_files_object_key_uidx" ON "stop_proof_files" ("object_key");--> statement-breakpoint
CREATE INDEX "stop_proof_files_stop_idx" ON "stop_proof_files" ("stop_id");--> statement-breakpoint
CREATE INDEX "stop_proof_files_delivery_idx" ON "stop_proof_files" ("delivery_id");--> statement-breakpoint
CREATE INDEX "stop_proof_files_pending_created_idx" ON "stop_proof_files" ("created_at") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "stop_proofs_delivery_idx" ON "stop_proofs" ("delivery_id");--> statement-breakpoint
ALTER TABLE "stop_proof_files" ADD CONSTRAINT "stop_proof_files_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proof_files" ADD CONSTRAINT "stop_proof_files_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proof_files" ADD CONSTRAINT "stop_proof_files_request_id_driver_requests_id_fkey" FOREIGN KEY ("request_id") REFERENCES "driver_requests"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proof_files" ADD CONSTRAINT "stop_proof_files_uploaded_by_users_id_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "stop_proofs" ADD CONSTRAINT "stop_proofs_stop_id_delivery_stops_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "delivery_stops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proofs" ADD CONSTRAINT "stop_proofs_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proofs" ADD CONSTRAINT "stop_proofs_request_id_driver_requests_id_fkey" FOREIGN KEY ("request_id") REFERENCES "driver_requests"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stop_proofs" ADD CONSTRAINT "stop_proofs_captured_by_users_id_fkey" FOREIGN KEY ("captured_by") REFERENCES "users"("id");
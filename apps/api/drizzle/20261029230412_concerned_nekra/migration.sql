CREATE TABLE "driver_cancellation_email_intents" (
	"request_id" uuid PRIMARY KEY,
	"recipient_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "driver_cancellation_email_intents" ADD CONSTRAINT "driver_cancellation_email_intents_NmJZ7VGO2e2r_fkey" FOREIGN KEY ("request_id") REFERENCES "driver_requests"("id");--> statement-breakpoint
ALTER TABLE "driver_cancellation_email_intents" ADD CONSTRAINT "driver_cancellation_email_intents_recipient_id_users_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id");
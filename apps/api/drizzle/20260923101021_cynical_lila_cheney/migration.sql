ALTER TABLE "driver_requests" ADD COLUMN "accepted_by" uuid;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "declined_by" uuid;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD COLUMN "revoked_by" uuid;--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_accepted_by_users_id_fkey" FOREIGN KEY ("accepted_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_declined_by_users_id_fkey" FOREIGN KEY ("declined_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "driver_requests" ADD CONSTRAINT "driver_requests_revoked_by_users_id_fkey" FOREIGN KEY ("revoked_by") REFERENCES "users"("id");
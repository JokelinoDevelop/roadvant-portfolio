CREATE TABLE "idempotency_keys" (
	"key_hash" text PRIMARY KEY,
	"key" text NOT NULL,
	"owner" text,
	"fingerprint" text NOT NULL,
	"response" text,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys" ("expires_at");
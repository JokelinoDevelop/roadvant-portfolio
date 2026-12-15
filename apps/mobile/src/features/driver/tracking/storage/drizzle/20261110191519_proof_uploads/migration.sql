CREATE TABLE `proof_uploads` (
	`id` text PRIMARY KEY,
	`accountId` text NOT NULL,
	`requestId` text NOT NULL,
	`stopId` text NOT NULL,
	`item` text NOT NULL,
	`fileKind` text,
	`localUri` text,
	`byteSize` integer,
	`record` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`nextAttemptAt` integer NOT NULL,
	`lastError` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proof_uploads_record_uidx` ON `proof_uploads` (`accountId`,`requestId`,`stopId`) WHERE "proof_uploads"."item" = 'record';--> statement-breakpoint
CREATE INDEX `proof_uploads_due_idx` ON `proof_uploads` (`accountId`,`status`,`nextAttemptAt`);
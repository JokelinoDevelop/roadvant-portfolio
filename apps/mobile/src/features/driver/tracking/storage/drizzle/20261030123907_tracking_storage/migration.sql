CREATE TABLE `tracking_metadata` (
	`key` text PRIMARY KEY,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tracking_points` (
	`sessionId` text NOT NULL,
	`sequence` integer NOT NULL,
	`clientCapturedAt` integer NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`accuracy` real,
	CONSTRAINT `tracking_points_pk` PRIMARY KEY(`sessionId`, `sequence`),
	CONSTRAINT `fk_tracking_points_sessionId_tracking_sessions_id_fk` FOREIGN KEY (`sessionId`) REFERENCES `tracking_sessions`(`id`)
);
--> statement-breakpoint
CREATE TABLE `tracking_sessions` (
	`id` text PRIMARY KEY,
	`accountId` text NOT NULL,
	`installationId` text NOT NULL,
	`requestId` text NOT NULL,
	`clientStartedAt` integer NOT NULL,
	`serverStartedAt` integer,
	`collecting` integer DEFAULT false NOT NULL,
	`nextSequence` integer DEFAULT 0 NOT NULL,
	`lastCapturedAt` integer,
	`stoppedAt` integer,
	`stopCommandId` text,
	`stopReason` text,
	`stopAcknowledged` integer DEFAULT false NOT NULL,
	`warning` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tracking_one_unresolved_session` ON `tracking_sessions` ((1)) WHERE "tracking_sessions"."stopAcknowledged" = 0;
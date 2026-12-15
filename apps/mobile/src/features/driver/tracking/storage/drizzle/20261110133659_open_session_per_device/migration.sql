DROP INDEX IF EXISTS `tracking_one_unresolved_session`;--> statement-breakpoint
CREATE UNIQUE INDEX `tracking_one_open_session` ON `tracking_sessions` ((1)) WHERE "tracking_sessions"."stoppedAt" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `tracking_one_unresolved_session_per_account` ON `tracking_sessions` (`accountId`) WHERE "tracking_sessions"."stopAcknowledged" = 0;
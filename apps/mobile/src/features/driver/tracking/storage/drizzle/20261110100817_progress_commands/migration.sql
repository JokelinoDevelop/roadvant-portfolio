CREATE TABLE `progress_commands` (
	`accountId` text NOT NULL,
	`requestId` text NOT NULL,
	`action` text NOT NULL,
	`stopId` text DEFAULT '' NOT NULL,
	`commandId` text NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `progress_commands_pk` PRIMARY KEY(`accountId`, `requestId`, `action`, `stopId`)
);

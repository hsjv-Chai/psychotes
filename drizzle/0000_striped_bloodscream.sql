CREATE TABLE `banks` (
	`slot` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`questions` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `forms` (
	`token` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`questions` text NOT NULL,
	`answers` text,
	`receipt` text NOT NULL,
	`submitted` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `forms_receipt_unique` ON `forms` (`receipt`);--> statement-breakpoint
CREATE INDEX `forms_mode_submitted` ON `forms` (`mode`,`submitted`);
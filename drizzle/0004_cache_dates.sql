CREATE TABLE `velo_files_external_cache_ranges` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `velo_files_external_cache_ranges_source_idx` ON `velo_files_external_cache_ranges` (`source`,`start_date`,`end_date`);--> statement-breakpoint
ALTER TABLE `velo_files_external` ADD `published_at` integer;--> statement-breakpoint
CREATE INDEX `velo_files_external_source_published_at_idx` ON `velo_files_external` (`source`,`published_at`);
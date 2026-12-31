ALTER TABLE `velo_manga` ADD `metadata_missing` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE TABLE `velo_manga_chapter_link` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`local_series_id` text NOT NULL,
	`local_chapter_id` integer NOT NULL,
	`provider` text NOT NULL,
	`provider_series_id` text NOT NULL,
	`provider_chapter_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_chapter_link_local_unique` ON `velo_manga_chapter_link` (`local_chapter_id`,`provider`,`provider_series_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_chapter_link_provider_unique` ON `velo_manga_chapter_link` (`provider`,`provider_series_id`,`provider_chapter_id`);--> statement-breakpoint
CREATE INDEX `velo_manga_chapter_link_local_series_idx` ON `velo_manga_chapter_link` (`local_series_id`);

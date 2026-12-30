CREATE TABLE `velo_manga` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`provider_name` text DEFAULT '' NOT NULL,
	`series_id` text NOT NULL,
	`series_title` text DEFAULT '' NOT NULL,
	`series_url` text DEFAULT '' NOT NULL,
	`series_cover_url` text,
	`description` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`chapter_id` text NOT NULL,
	`chapter_title` text DEFAULT '' NOT NULL,
	`chapter_index` integer DEFAULT 1 NOT NULL,
	`page_count` integer,
	`quality` text DEFAULT 'original' NOT NULL,
	`local_path` text,
	`local_cover_path` text,
	`download_status` text DEFAULT 'none' NOT NULL,
	`download_error` text DEFAULT '' NOT NULL,
	`file_size` integer,
	`sha256` text,
	`downloaded_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_provider_series_chapter_unique` ON `velo_manga` (`provider`,`series_id`,`chapter_id`);--> statement-breakpoint
CREATE INDEX `velo_manga_series_idx` ON `velo_manga` (`provider`,`series_id`,`chapter_index`);--> statement-breakpoint
CREATE INDEX `velo_manga_download_status_idx` ON `velo_manga` (`download_status`);--> statement-breakpoint
CREATE INDEX `velo_manga_updated_at_idx` ON `velo_manga` (`updated_at`);
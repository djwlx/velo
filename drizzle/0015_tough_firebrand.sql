CREATE TABLE `velo_manga_source` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`local_series_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_name` text DEFAULT '' NOT NULL,
	`provider_series_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_source_provider_series_unique` ON `velo_manga_source` (`provider`,`provider_series_id`);--> statement-breakpoint
CREATE INDEX `velo_manga_source_local_series_idx` ON `velo_manga_source` (`local_series_id`);--> statement-breakpoint
ALTER TABLE `velo_manga` ADD `file_mtime` integer;--> statement-breakpoint
ALTER TABLE `velo_manga` ADD `origin` text DEFAULT 'managed' NOT NULL;--> statement-breakpoint
INSERT OR IGNORE INTO `velo_manga_source` (`local_series_id`, `provider`, `provider_name`, `provider_series_id`, `title`, `created_at`, `updated_at`)
SELECT `local_series_id`, `provider`, COALESCE(MAX(`provider_name`), ''), `series_id`, COALESCE(MAX(`series_title`), ''), CAST(strftime('%s', 'now') AS integer) * 1000, CAST(strftime('%s', 'now') AS integer) * 1000
FROM `velo_manga`
WHERE `provider` IN ('picacg', 'ehentai', 'jmcomic')
GROUP BY `local_series_id`, `provider`, `series_id`;

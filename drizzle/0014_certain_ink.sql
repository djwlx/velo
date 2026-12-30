ALTER TABLE `velo_manga` ADD `local_series_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE `velo_manga` SET `local_series_id` = `provider` || ':' || `series_id` WHERE `local_series_id` = '';--> statement-breakpoint
CREATE INDEX `velo_manga_local_series_idx` ON `velo_manga` (`local_series_id`,`chapter_index`);
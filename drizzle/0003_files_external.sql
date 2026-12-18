CREATE TABLE `velo_files_external` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`source_name` text DEFAULT '' NOT NULL,
	`source_type` text DEFAULT 'provider' NOT NULL,
	`media_type` text DEFAULT 'image' NOT NULL,
	`category` integer,
	`external_id` text DEFAULT '' NOT NULL,
	`series_id` text DEFAULT '' NOT NULL,
	`series_url` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`keywords` text DEFAULT '' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`remote_url` text,
	`local_path` text,
	`mime_type` text DEFAULT '' NOT NULL,
	`file_size` integer,
	`sha256` text,
	`width` integer,
	`height` integer,
	`duration_ms` integer,
	`perceptual_hash` text,
	`download_status` text DEFAULT 'none' NOT NULL,
	`download_error` text DEFAULT '' NOT NULL,
	`downloaded_at` integer,
	`last_checked_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_files_external_remote_url_unique` ON `velo_files_external` (`remote_url`);--> statement-breakpoint
CREATE UNIQUE INDEX `velo_files_external_local_path_unique` ON `velo_files_external` (`local_path`);--> statement-breakpoint
CREATE INDEX `velo_files_external_source_category_idx` ON `velo_files_external` (`source`,`category`);--> statement-breakpoint
CREATE INDEX `velo_files_external_series_idx` ON `velo_files_external` (`source`,`series_id`,`position`);--> statement-breakpoint
CREATE INDEX `velo_files_external_media_type_category_idx` ON `velo_files_external` (`media_type`,`category`);--> statement-breakpoint
CREATE INDEX `velo_files_external_download_status_idx` ON `velo_files_external` (`download_status`);--> statement-breakpoint
CREATE INDEX `velo_files_external_sha256_idx` ON `velo_files_external` (`sha256`);--> statement-breakpoint
INSERT INTO `velo_files_external` (
	`source`,
	`source_name`,
	`source_type`,
	`media_type`,
	`category`,
	`series_id`,
	`series_url`,
	`position`,
	`title`,
	`tags`,
	`keywords`,
	`remote_url`,
	`width`,
	`height`,
	`created_at`,
	`updated_at`
)
SELECT
	`provider`,
	`provider_name`,
	'provider',
	'image',
	`category`,
	`series_id`,
	`page_url`,
	`image_index`,
	`title`,
	`tags`,
	`keyword`,
	`image_url`,
	`width`,
	`height`,
	`created_at`,
	`updated_at`
FROM `velo_pic_library`;
--> statement-breakpoint
DROP TABLE `velo_pic_library`;

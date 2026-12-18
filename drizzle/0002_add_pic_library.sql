CREATE TABLE `velo_pic_library` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`provider_name` text NOT NULL,
	`category` integer NOT NULL,
	`series_id` text DEFAULT '' NOT NULL,
	`page_url` text DEFAULT '' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`image_url` text NOT NULL,
	`image_index` integer DEFAULT 0 NOT NULL,
	`width` integer,
	`height` integer,
	`tags` text DEFAULT '[]' NOT NULL,
	`keyword` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_pic_library_image_url_unique` ON `velo_pic_library` (`image_url`);--> statement-breakpoint
CREATE INDEX `velo_pic_library_provider_category_idx` ON `velo_pic_library` (`provider`,`category`);--> statement-breakpoint
CREATE INDEX `velo_pic_library_series_idx` ON `velo_pic_library` (`provider`,`series_id`);
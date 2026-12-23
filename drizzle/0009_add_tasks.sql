CREATE TABLE `velo_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`parent_id` text,
	`root_id` text NOT NULL,
	`scope` text DEFAULT '' NOT NULL,
	`depends_on_id` text,
	`payload` text DEFAULT '{}' NOT NULL,
	`result` text,
	`progress_current` integer DEFAULT 0 NOT NULL,
	`progress_total` integer DEFAULT 0 NOT NULL,
	`progress_message` text DEFAULT '' NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `velo_tasks_status_idx` ON `velo_tasks` (`status`);--> statement-breakpoint
CREATE INDEX `velo_tasks_type_scope_idx` ON `velo_tasks` (`type`,`scope`);--> statement-breakpoint
CREATE INDEX `velo_tasks_parent_idx` ON `velo_tasks` (`parent_id`);--> statement-breakpoint
CREATE INDEX `velo_tasks_root_idx` ON `velo_tasks` (`root_id`);--> statement-breakpoint
CREATE INDEX `velo_tasks_created_at_idx` ON `velo_tasks` (`created_at`);
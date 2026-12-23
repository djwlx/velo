CREATE TABLE `velo_tasks_migrated` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`batch_id` text NOT NULL,
	`scope` text DEFAULT '' NOT NULL,
	`depends_on_id` text,
	`extra` text DEFAULT '{}' NOT NULL,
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
INSERT INTO `velo_tasks_migrated` (
	`id`,
	`type`,
	`status`,
	`title`,
	`batch_id`,
	`scope`,
	`depends_on_id`,
	`extra`,
	`result`,
	`progress_current`,
	`progress_total`,
	`progress_message`,
	`error`,
	`created_at`,
	`started_at`,
	`finished_at`,
	`updated_at`
)
SELECT
	`id`,
	`type`,
	`status`,
	`title`,
	CASE
		WHEN `root_id` IS NOT NULL AND `root_id` != '' THEN `root_id`
		ELSE `id`
	END,
	`scope`,
	`depends_on_id`,
	`payload`,
	`result`,
	`progress_current`,
	`progress_total`,
	`progress_message`,
	`error`,
	`created_at`,
	`started_at`,
	`finished_at`,
	`updated_at`
FROM `velo_tasks`;
--> statement-breakpoint
DROP TABLE `velo_tasks`;
--> statement-breakpoint
ALTER TABLE `velo_tasks_migrated` RENAME TO `velo_tasks`;
--> statement-breakpoint
CREATE INDEX `velo_tasks_status_idx` ON `velo_tasks` (`status`);--> statement-breakpoint
CREATE INDEX `velo_tasks_type_scope_idx` ON `velo_tasks` (`type`,`scope`);--> statement-breakpoint
CREATE INDEX `velo_tasks_batch_idx` ON `velo_tasks` (`batch_id`);--> statement-breakpoint
CREATE INDEX `velo_tasks_created_at_idx` ON `velo_tasks` (`created_at`);
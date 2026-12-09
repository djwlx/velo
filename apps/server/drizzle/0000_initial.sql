CREATE TABLE `velo_users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`nickname` text DEFAULT '' NOT NULL,
	`avatar` text DEFAULT '' NOT NULL,
	`password_hash` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_users_email_unique` ON `velo_users` (`email`);--> statement-breakpoint
CREATE TABLE `velo_roles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_roles_code_unique` ON `velo_roles` (`code`);--> statement-breakpoint
CREATE TABLE `velo_user_roles` (
	`user_id` integer NOT NULL,
	`role_id` integer NOT NULL,
	PRIMARY KEY(`user_id`, `role_id`),
	FOREIGN KEY (`user_id`) REFERENCES `velo_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_id`) REFERENCES `velo_roles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `velo_role_permissions` (
	`role_id` integer NOT NULL,
	`permission_code` text NOT NULL,
	PRIMARY KEY(`role_id`, `permission_code`),
	FOREIGN KEY (`role_id`) REFERENCES `velo_roles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `velo_config` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_config_key_unique` ON `velo_config` (`key`);--> statement-breakpoint
CREATE TABLE `velo_provider` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`name` text NOT NULL,
	`credentials` text NOT NULL,
	`settings` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_provider_provider_unique` ON `velo_provider` (`provider`);--> statement-breakpoint
CREATE TABLE `velo_files_115` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pc_code` text NOT NULL,
	`class` text,
	`cid` text,
	`name` text DEFAULT '' NOT NULL,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`cached_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_files_115_pc_code_unique` ON `velo_files_115` (`pc_code`);--> statement-breakpoint
CREATE INDEX `velo_files_115_class_id_idx` ON `velo_files_115` (`class`,`id`);--> statement-breakpoint
CREATE TABLE `velo_files_local` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`storage_key` text NOT NULL,
	`original_name` text NOT NULL,
	`content_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploader_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`uploader_id`) REFERENCES `velo_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_files_local_storage_key_unique` ON `velo_files_local` (`storage_key`);--> statement-breakpoint
CREATE INDEX `velo_files_local_uploader_created_at_idx` ON `velo_files_local` (`uploader_id`,`created_at`);

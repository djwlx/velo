ALTER TABLE `velo_files_external` ADD `favorite` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `velo_files_external_favorite_idx` ON `velo_files_external` (`favorite`);
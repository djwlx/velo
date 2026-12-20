ALTER TABLE `velo_files_local` RENAME COLUMN `storage_key` TO `relative_path`;
--> statement-breakpoint
DROP INDEX `velo_files_local_storage_key_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_files_local_relative_path_unique` ON `velo_files_local` (`relative_path`);

DELETE FROM `velo_manga` WHERE `local_series_id` LIKE 'local:%' OR `origin` = 'local' OR `provider` = 'local';--> statement-breakpoint
DELETE FROM `velo_manga_series` WHERE `local_series_id` LIKE 'local:%';

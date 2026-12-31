CREATE TABLE `velo_manga_series` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`local_series_id` text NOT NULL,
	`series_title` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`metadata_missing` integer DEFAULT 0 NOT NULL,
	`local_cover_path` text,
	`organized` integer DEFAULT 0 NOT NULL,
	`link_provider` text,
	`link_provider_name` text DEFAULT '' NOT NULL,
	`link_series_id` text,
	`link_series_title` text DEFAULT '' NOT NULL,
	`link_series_url` text DEFAULT '' NOT NULL,
	`link_series_cover_url` text,
	`downloaded_chapters` text DEFAULT '[]' NOT NULL,
	`update_pending` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_series_local_unique` ON `velo_manga_series` (`local_series_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `velo_manga_series_link_unique` ON `velo_manga_series` (`link_provider`,`link_series_id`);--> statement-breakpoint
CREATE INDEX `velo_manga_series_organized_idx` ON `velo_manga_series` (`organized`);--> statement-breakpoint
CREATE INDEX `velo_manga_series_updated_at_idx` ON `velo_manga_series` (`updated_at`);--> statement-breakpoint
WITH normalized AS (
	SELECT *,
		CASE WHEN local_series_id <> '' THEN local_series_id ELSE provider || ':' || series_id END AS sid
	FROM velo_manga
), grouped AS (
	SELECT
		sid,
		MAX(series_title) AS series_title,
		MAX(description) AS description,
		MAX(tags) AS tags,
		MAX(metadata) AS metadata,
		MAX(metadata_missing) AS metadata_missing,
		MAX(local_cover_path) AS local_cover_path,
		MAX(update_pending) AS update_pending,
		MIN(created_at) AS created_at,
		MAX(updated_at) AS updated_at
	FROM normalized
	GROUP BY sid
)
INSERT INTO `velo_manga_series` (
	`local_series_id`,
	`series_title`,
	`description`,
	`tags`,
	`metadata`,
	`metadata_missing`,
	`local_cover_path`,
	`organized`,
	`link_provider`,
	`link_provider_name`,
	`link_series_id`,
	`link_series_title`,
	`link_series_url`,
	`link_series_cover_url`,
	`downloaded_chapters`,
	`update_pending`,
	`created_at`,
	`updated_at`
)
SELECT
	g.sid,
	g.series_title,
	g.description,
	g.tags,
	g.metadata,
	g.metadata_missing,
	g.local_cover_path,
	CASE WHEN g.metadata_missing = 0 AND g.local_cover_path IS NOT NULL AND g.local_cover_path <> '' THEN 1 ELSE 0 END,
	(SELECT s.provider FROM velo_manga_source s WHERE s.local_series_id = g.sid ORDER BY s.id LIMIT 1),
	COALESCE((SELECT s.provider_name FROM velo_manga_source s WHERE s.local_series_id = g.sid ORDER BY s.id LIMIT 1), ''),
	(SELECT s.provider_series_id FROM velo_manga_source s WHERE s.local_series_id = g.sid ORDER BY s.id LIMIT 1),
	COALESCE((SELECT s.title FROM velo_manga_source s WHERE s.local_series_id = g.sid ORDER BY s.id LIMIT 1), ''),
	'',
	NULL,
	COALESCE((
		SELECT json_group_array(json_object('id', x.chapter_id, 'title', x.chapter_title, 'index', x.chapter_index))
		FROM (
			SELECT DISTINCT n.chapter_id, n.chapter_title, n.chapter_index
			FROM normalized n
			WHERE n.sid = g.sid AND n.provider <> 'local' AND n.download_status = 'done'
			UNION
			SELECT DISTINCT l.provider_chapter_id AS chapter_id, COALESCE(l.provider_chapter_title, '') AS chapter_title, 0 AS chapter_index
			FROM velo_manga_chapter_link l
			WHERE l.local_series_id = g.sid
		) x
	), '[]'),
	g.update_pending,
	g.created_at,
	g.updated_at
FROM grouped g;
--> statement-breakpoint
DROP TABLE `velo_manga_chapter_link`;--> statement-breakpoint
DROP TABLE `velo_manga_source`;

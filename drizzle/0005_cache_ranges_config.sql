INSERT INTO `velo_config` (`key`, `value`, `created_at`, `updated_at`)
SELECT
	'picCacheRanges',
	json_group_object(`source`, json(`ranges`)),
	CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER),
	CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
FROM (
	SELECT
		`source`,
		json_group_array(
			json_object('startDate', `start_date`, 'endDate', `end_date`)
		) AS `ranges`
	FROM `velo_files_external_cache_ranges`
	GROUP BY `source`
)
WHERE EXISTS (SELECT 1 FROM `velo_files_external_cache_ranges`)
	AND NOT EXISTS (SELECT 1 FROM `velo_config` WHERE `key` = 'picCacheRanges')
HAVING COUNT(*) > 0;
--> statement-breakpoint
DROP TABLE `velo_files_external_cache_ranges`;

import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { success } from '../../utils/response.js';
import { formatLocalDate } from '../../utils/time.js';
import { getFileCount } from '../pan115/repositories/files.js';
import { RANDOM_PIC_ACCESS_METRIC, RANDOM_VIDEO_ACCESS_METRIC } from '../statistics/metrics.js';
import { getDailyStatisticsSince } from '../statistics/repository.js';

export const dashboardRoute = new Hono();

dashboardRoute.use('*', requirePermission('admin'));

function getDailyAccess(metric: string, dates: string[]) {
  const storedStats = getDailyStatisticsSince(metric, dates[0]);
  const countByDate = new Map(storedStats.map(({ date, value }) => [date, value]));
  return dates.map((date) => ({
    date,
    count: countByDate.get(date) ?? 0,
  }));
}

function sumAccess(dailyAccess: ReturnType<typeof getDailyAccess>): number {
  return dailyAccess.reduce((total, item) => total + item.count, 0);
}

dashboardRoute.get('/', (c) => {
  const today = new Date();
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return formatLocalDate(date);
  });
  const dailyRandomPicAccess = getDailyAccess(RANDOM_PIC_ACCESS_METRIC, dates);
  const dailyRandomVideoAccess = getDailyAccess(RANDOM_VIDEO_ACCESS_METRIC, dates);

  return c.json(
    success({
      dailyRandomPicAccess,
      randomPicAccessLast7Days: sumAccess(dailyRandomPicAccess),
      cachedRandomPicCount: getFileCount('PIC'),
      dailyRandomVideoAccess,
      randomVideoAccessLast7Days: sumAccess(dailyRandomVideoAccess),
      cachedRandomVideoCount: getFileCount('AVI'),
    }),
  );
});

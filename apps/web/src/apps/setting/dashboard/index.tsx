import { useEffect, useRef, type ReactNode } from 'react';
import * as echarts from 'echarts/core';
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { IconImage, IconRefresh, IconVideo } from '@douyinfe/semi-icons';

import { Card } from '@douyinfe/semi-ui';
import { Button } from '@douyinfe/semi-ui';
import { Skeleton } from '@douyinfe/semi-ui';
import { useRequestQuery } from '@/hooks/useRequestQuery';
import { withAuth } from '@/components/permission';
import { getAdminDashboardStats } from '@/services/dashboard';


echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

type DailyAccess = Array<{ date: string; count: number }>;

function AccessChart({
  data,
  seriesName,
  color,
  ariaLabel,
}: {
  data: DailyAccess;
  seriesName: string;
  color: string;
  ariaLabel: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const option: EChartsOption = {
      animationDuration: 300,
      grid: { left: 12, right: 12, top: 20, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value) => `${Number(value).toLocaleString()} 次`,
      },
      xAxis: {
        type: 'category',
        data: data.map(({ date }) => date.slice(5)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#e5e7eb' } },
        axisLabel: { color: '#71717a' },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: '#f1f1f3' } },
        axisLabel: { color: '#71717a' },
      },
      series: [
        {
          name: seriesName,
          type: 'bar',
          data: data.map(({ count }) => count),
          barMaxWidth: 36,
          itemStyle: { color, borderRadius: [5, 5, 0, 0] },
        },
      ],
    };
    chart.setOption(option);

    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(container);
    return () => {
      resizeObserver.disconnect();
      chart.dispose();
    };
  }, [ariaLabel, color, data, seriesName]);

  return (
    <div ref={containerRef} aria-label={ariaLabel} />
  );
}

function AccessChartCard({
  title,
  description,
  value,
  data,
  seriesName,
  color,
  ariaLabel,
}: {
  title: string;
  description: string;
  value?: number;
  data: DailyAccess;
  seriesName: string;
  color: string;
  ariaLabel: string;
}) {
  return (
    <Card>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <div>
        {value === undefined ? (
          <Skeleton.Title />
        ) : (
          <>
            <div>
              <span>{value.toLocaleString()}</span>
              <span>次</span>
            </div>
            <AccessChart
              data={data}
              seriesName={seriesName}
              color={color}
              ariaLabel={ariaLabel}
            />
          </>
        )}
      </div>
    </Card>
  );
}

function CachedFileCard({
  title,
  description,
  value,
  unit,
  icon,
}: {
  title: string;
  description: string;
  value?: number;
  unit: string;
  icon: ReactNode;
}) {
  return (
    <Card>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <div>
        {value === undefined ? (
          <Skeleton.Title />
        ) : (
          <div>
            <div>{icon}</div>
            <div>
              <div>
                {value.toLocaleString()}
              </div>
              <div>{unit}</div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function AdminDashboardPage() {
  const { data, loading, error, refetch } = useRequestQuery(
    getAdminDashboardStats
  );
  const stats = data?.data;

  return (
    <main>
      <header>
        <div>
          <h1>管理仪表盘</h1>
          <p>
            查看随机图片、随机视频的访问量和缓存情况。
          </p>
        </div>
        <Button
          theme="outline" type="tertiary"
          icon={<IconRefresh spin={loading} />}
          disabled={loading}
          onClick={() => void refetch()}
        >
          刷新
        </Button>
      </header>

      {error ? (
        <div role="alert">
          仪表盘数据加载失败，请刷新重试。
        </div>
      ) : null}

      <section>
        <AccessChartCard
          title="随机图片访问量"
          description="最近 7 天，每日成功访问次数"
          value={stats?.randomPicAccessLast7Days}
          data={stats?.dailyRandomPicAccess ?? []}
          seriesName="图片访问量"
          color="#6366f1"
          ariaLabel="最近七天随机图片访问量"
        />
        <CachedFileCard
          title="已缓存随机图片"
          description="当前数据库中已缓存的图片数量"
          value={stats?.cachedRandomPicCount}
          unit="张图片"
          icon={<IconImage aria-hidden="true" />}
        />
      </section>

      <section>
        <AccessChartCard
          title="随机视频访问量"
          description="最近 7 天，每日成功访问次数"
          value={stats?.randomVideoAccessLast7Days}
          data={stats?.dailyRandomVideoAccess ?? []}
          seriesName="视频访问量"
          color="#10b981"
          ariaLabel="最近七天随机视频访问量"
        />
        <CachedFileCard
          title="已缓存随机视频"
          description="当前数据库中已缓存的视频数量"
          value={stats?.cachedRandomVideoCount}
          unit="个视频"
          icon={<IconVideo aria-hidden="true" />}
        />
      </section>
    </main>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });

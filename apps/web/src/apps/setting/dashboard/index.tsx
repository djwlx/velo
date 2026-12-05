import { useEffect, useRef, type ReactNode } from 'react';
import * as echarts from 'echarts/core';
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { Image, RefreshCw, Video } from 'lucide-react';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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
    <div ref={containerRef} className="h-64 w-full" aria-label={ariaLabel} />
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
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <>
            <div className="mb-2 text-3xl font-semibold tabular-nums">
              {value.toLocaleString()}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                次
              </span>
            </div>
            <AccessChart
              data={data}
              seriesName={seriesName}
              color={color}
              ariaLabel={ariaLabel}
            />
          </>
        )}
      </CardContent>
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
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <Skeleton className="h-36 w-full" />
        ) : (
          <div className="flex min-h-36 items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              {icon}
            </div>
            <div>
              <div className="text-4xl font-semibold tabular-nums tracking-tight">
                {value.toLocaleString()}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">{unit}</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AdminDashboardPage() {
  const { data, loading, error, refetch } = useRequestQuery(
    getAdminDashboardStats
  );
  const stats = data?.data;

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col space-y-6 overflow-auto p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">管理仪表盘</h1>
          <p className="mt-1 text-muted-foreground">
            查看随机图片、随机视频的访问量和缓存情况。
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm transition-colors hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </header>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          仪表盘数据加载失败，请刷新重试。
        </div>
      ) : null}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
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
          icon={<Image className="size-7" aria-hidden="true" />}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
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
          icon={<Video className="size-7" aria-hidden="true" />}
        />
      </section>
    </main>
  );
}

export default withAuth(AdminDashboardPage, { permission: 'admin' });

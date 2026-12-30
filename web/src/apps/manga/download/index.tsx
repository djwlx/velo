import { useEffect, useState } from 'react';
import { IconArrowLeft, IconDownload } from '@douyinfe/semi-icons';
import {
  Button,
  RadioGroup,
  Select,
  Space,
  Typography,
} from '@douyinfe/semi-ui';
import { useLocation, useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import {
  getMangaDownloadInfo,
  getMangaQualities,
  listMangaLibrary,
  startMangaDownload,
} from '@/services/manga';
import type {
  MangaLibrarySeries,
  MangaDownloadInfo,
  MangaDownloadQuality,
  MangaProviderKey,
  MangaQualityOption,
} from '@/services/manga';

import { notifyMangaLibraryChanged } from '../events';
import styles from './index.module.scss';

function MangaDownloadPageContent() {
  const [, navigate] = useLocation();
  const [searchParams] = useSearchParams();
  const providerParam = searchParams.get('provider')?.trim() ?? '';
  const provider = providerParam as MangaProviderKey;
  const providerName = searchParams.get('providerName')?.trim() ?? '';
  const seriesId = searchParams.get('seriesId')?.trim() ?? '';
  const title = searchParams.get('title')?.trim() ?? '';
  const [qualities, setQualities] = useState<MangaQualityOption[]>([]);
  const [loadingQualities, setLoadingQualities] = useState(true);
  const [quality, setQuality] = useState<MangaDownloadQuality>('original');
  const [downloadInfo, setDownloadInfo] = useState<MangaDownloadInfo | null>(
    null
  );
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [librarySeries, setLibrarySeries] = useState<MangaLibrarySeries[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [targetLocalSeriesId, setTargetLocalSeriesId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoadingLibrary(true);
    void listMangaLibrary({
      page: 1,
      pageSize: 100,
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setLibrarySeries(response.data.items);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLibrarySeries([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLibrary(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!provider || !seriesId) {
      setLoadingQualities(false);
      return;
    }
    const controller = new AbortController();
    setLoadingQualities(true);
    void getMangaQualities(provider, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        const options = response.data.qualities;
        setQualities(options);
        if (options.length > 0) setQuality(options[0]!.value);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setQualities([{ value: 'original', label: '原图' }]);
        setQuality('original');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingQualities(false);
      });
    return () => controller.abort();
  }, [provider, seriesId]);

  useEffect(() => {
    if (provider !== 'ehentai' || !seriesId) {
      setDownloadInfo(null);
      setLoadingInfo(false);
      setInfoError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingInfo(true);
    setInfoError(null);
    void getMangaDownloadInfo(provider, seriesId, quality, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) setDownloadInfo(response.data);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setDownloadInfo(null);
        setInfoError('无法获取 E-Hentai 账号 GP 信息');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingInfo(false);
      });
    return () => controller.abort();
  }, [provider, quality, seriesId]);

  const activeOption = qualities.find((option) => option.value === quality);
  const targetOptions = [
    { label: '新建本地系列', value: '' },
    ...librarySeries.map((item) => ({
      label:
        item.sources.length > 1
          ? `${item.title}（${item.sources.length} 个来源）`
          : item.title,
      value: item.localSeriesId,
    })),
  ];

  const handleStart = async () => {
    if (
      starting ||
      loadingQualities ||
      qualities.length === 0 ||
      !provider ||
      !seriesId
    ) {
      return;
    }
    setStarting(true);
    try {
      const result = await startMangaDownload(
        provider,
        seriesId,
        quality,
        targetLocalSeriesId || undefined
      );
      toast.add({
        type: 'success',
        title: targetLocalSeriesId
          ? `已创建下载任务并合并到目标系列：${result.data.seriesTitle}（${result.data.chapterCount} 话）`
          : `已创建下载任务：${result.data.seriesTitle}（${result.data.chapterCount} 话）`,
      });
      notifyMangaLibraryChanged();
      navigate('/manga');
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStarting(false);
    }
  };

  if (!provider || !seriesId) {
    return (
      <main className={styles.page}>
        <Button
          icon={<IconArrowLeft />}
          theme="borderless"
          onClick={() => navigate('/manga')}
        >
          返回漫画
        </Button>
        <div className={styles.errorState}>缺少下载参数</div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <Button
            icon={<IconArrowLeft />}
            theme="borderless"
            onClick={() => navigate('/manga')}
          >
            返回漫画
          </Button>
          <div>
            <h1>下载漫画</h1>
            <p>选择下载清晰度，可新建本地系列或合并到已有本地系列</p>
          </div>
        </div>
      </header>

      <section className={styles.card}>
        <div className={styles.body}>
          <div className={styles.target}>
            <Typography.Text strong ellipsis={{ showTooltip: true }}>
              {title}
            </Typography.Text>
            <Typography.Text type="tertiary" size="small">
              {providerName}
            </Typography.Text>
          </div>
          <div className={styles.field}>
            <Typography.Text>下载到</Typography.Text>
            <Select
              value={targetLocalSeriesId}
              optionList={targetOptions}
              loading={loadingLibrary}
              filter
              disabled={starting}
              placeholder="选择要合并的本地系列"
              aria-label="下载到本地系列"
              onChange={(value) => setTargetLocalSeriesId(String(value ?? ''))}
            />
            <Typography.Text type="tertiary" size="small">
              {targetLocalSeriesId
                ? '下载的章节会合并到所选本地系列，并沿用该系列的目录和封面。'
                : '默认新建本地系列；同一在线来源已有本地系列时会自动合并。'}
            </Typography.Text>
          </div>
          <div className={styles.field}>
            <Typography.Text>清晰度</Typography.Text>
            {loadingQualities ? (
              <Typography.Text type="tertiary" size="small">
                正在读取该提供商支持的清晰度…
              </Typography.Text>
            ) : (
              <RadioGroup
                type="button"
                value={quality}
                options={qualities.map((option) => ({
                  label: option.label,
                  value: option.value,
                }))}
                aria-label="下载清晰度"
                onChange={(event) =>
                  setQuality(String(event.target.value) as MangaDownloadQuality)
                }
              />
            )}
            {activeOption?.description ? (
              <Typography.Text type="tertiary" size="small">
                {activeOption.description}
              </Typography.Text>
            ) : null}
          </div>
          {provider === 'ehentai' ? (
            <div className={styles.infoBox}>
              {loadingInfo ? (
                <Typography.Text type="tertiary" size="small">
                  正在读取 E-Hentai 账号 GP 信息…
                </Typography.Text>
              ) : infoError ? (
                <Typography.Text type="warning" size="small">
                  {infoError}
                </Typography.Text>
              ) : downloadInfo ? (
                downloadInfo.gpRequired ? (
                  downloadInfo.loggedIn ? (
                    <>
                      <Typography.Text size="small">
                        剩余 GP：
                        {downloadInfo.gpBalance !== undefined
                          ? downloadInfo.gpBalance.toLocaleString()
                          : '未知'}
                        {downloadInfo.credits !== undefined
                          ? `（Credits：${downloadInfo.credits.toLocaleString()}）`
                          : ''}
                      </Typography.Text>
                      <Typography.Text size="small">
                        本次下载需要：
                        {downloadInfo.costLabel || '未知'}
                      </Typography.Text>
                      {downloadInfo.sufficient === false ? (
                        <Typography.Text type="danger" size="small">
                          GP 余额不足
                        </Typography.Text>
                      ) : downloadInfo.sufficient === true ? (
                        <Typography.Text type="success" size="small">
                          GP 余额充足
                        </Typography.Text>
                      ) : null}
                    </>
                  ) : (
                    <Typography.Text type="warning" size="small">
                      下载 E-Hentai 原图需要登录并配置有效
                      Cookie，当前无法读取剩余 GP。
                    </Typography.Text>
                  )
                ) : (
                  <Typography.Text type="tertiary" size="small">
                    该清晰度不消耗 GP，仅消耗 E-Hentai 图片浏览额度。
                  </Typography.Text>
                )
              ) : null}
              {downloadInfo?.imageLimit ? (
                <>
                  <Typography.Text size="small">
                    图片浏览额度：剩余{' '}
                    {downloadInfo.imageLimit.remaining.toLocaleString()} /{' '}
                    {downloadInfo.imageLimit.total.toLocaleString()}（已用{' '}
                    {downloadInfo.imageLimit.used.toLocaleString()}）
                  </Typography.Text>
                  {downloadInfo.imageLimit.resetCostGp !== undefined ? (
                    <Typography.Text type="tertiary" size="small">
                      重置额度需要：
                      {downloadInfo.imageLimit.resetCostGp.toLocaleString()} GP
                    </Typography.Text>
                  ) : null}
                  {downloadInfo.imageLimit.restricted ? (
                    <Typography.Text type="warning" size="small">
                      当前额度受限，仅能获取低分辨率图片
                    </Typography.Text>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          <Typography.Text type="tertiary" size="small">
            下载后保存为 Komga 兼容的 CBZ 结构，任务会在后台执行。
          </Typography.Text>
          <Space>
            <Button onClick={() => navigate('/manga')} disabled={starting}>
              取消
            </Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconDownload />}
              loading={starting}
              disabled={loadingQualities || qualities.length === 0 || starting}
              onClick={() => void handleStart()}
            >
              开始下载
            </Button>
          </Space>
        </div>
      </section>
    </main>
  );
}

export const MangaDownloadPage = withAuth(MangaDownloadPageContent, {
  permission: 'admin',
});

export default MangaDownloadPage;

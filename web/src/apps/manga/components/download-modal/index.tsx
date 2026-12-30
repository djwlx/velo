import { useEffect, useState } from 'react';
import { Modal, RadioGroup, Typography } from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import {
  getMangaDownloadInfo,
  getMangaQualities,
  startMangaDownload,
} from '@/services/manga';
import type {
  MangaDownloadInfo,
  MangaDownloadQuality,
  MangaProviderKey,
  MangaQualityOption,
} from '@/services/manga';

import styles from './index.module.scss';

export function DownloadModal({
  provider,
  providerName,
  seriesId,
  title,
  onCancel,
  onStarted,
}: {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  onCancel: () => void;
  onStarted?: () => void;
}) {
  const [qualities, setQualities] = useState<MangaQualityOption[]>([]);
  const [loadingQualities, setLoadingQualities] = useState(true);
  const [quality, setQuality] = useState<MangaDownloadQuality>('original');
  const [downloadInfo, setDownloadInfo] = useState<MangaDownloadInfo | null>(
    null
  );
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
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
  }, [provider]);

  useEffect(() => {
    if (provider !== 'ehentai') {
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

  const handleStart = async () => {
    if (starting || loadingQualities || qualities.length === 0) return;
    setStarting(true);
    try {
      const result = await startMangaDownload(provider, seriesId, quality);
      toast.add({
        type: 'success',
        title: `已创建下载任务：${result.data.seriesTitle}（${result.data.chapterCount} 话）`,
      });
      onStarted?.();
      onCancel();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setStarting(false);
    }
  };

  return (
    <Modal
      visible
      centered
      title="下载漫画"
      okText="开始下载"
      cancelText="取消"
      confirmLoading={starting}
      okButtonProps={{ disabled: loadingQualities || qualities.length === 0 || starting }}
      onOk={() => void handleStart()}
      onCancel={() => {
        if (!starting) onCancel();
      }}
    >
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
                    下载 E-Hentai 原图需要登录并配置有效 Cookie，当前无法读取剩余 GP。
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
      </div>
    </Modal>
  );
}

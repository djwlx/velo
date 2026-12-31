import { useEffect, useMemo, useState } from 'react';
import {
  IconArrowLeft,
  IconBook,
  IconLoading,
  IconSearch,
  IconTick,
} from '@douyinfe/semi-icons';
import {
  Button,
  Input,
  Modal,
  Select,
  Tag,
  Typography,
} from '@douyinfe/semi-ui';

import { toast } from '@/lib/toast';
import {
  compareMangaLibraryQuality,
  getMangaChapters,
  getMangaQualities,
} from '@/services/manga';
import type {
  MangaChapter,
  MangaLibraryChapter,
  MangaLibraryQualityCompare,
  MangaProviderKey,
  MangaQualityOption,
} from '@/services/manga';

import {
  MANGA_SEARCH_PROVIDERS,
  useMangaSearch,
} from '../../hooks/useMangaSearch';
import styles from './index.module.scss';

const PROVIDER_OPTIONS = [
  { label: '全部提供商', value: '' },
  ...MANGA_SEARCH_PROVIDERS.map((provider) => ({
    label: provider.name,
    value: provider.key,
  })),
];

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function verdictText(result: MangaLibraryQualityCompare) {
  const localPixels = result.local.image.width * result.local.image.height;
  const remotePixels = result.remote.image.width * result.remote.image.height;
  if (localPixels === remotePixels) {
    return `分辨率相同（${result.local.image.width}×${result.local.image.height}），本地文件 ${formatFileSize(result.local.image.bytes)} / 远程文件 ${formatFileSize(result.remote.image.bytes)}`;
  }
  if (localPixels > remotePixels) {
    return `本地分辨率更高：${result.local.image.width}×${result.local.image.height} vs ${result.remote.image.width}×${result.remote.image.height}`;
  }
  return `远程分辨率更高：${result.remote.image.width}×${result.remote.image.height} vs ${result.local.image.width}×${result.local.image.height}`;
}

type RemoteTarget = {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
};

export function QualityCompareModal({
  localSeriesId,
  defaultTitle,
  chapters,
  onClose,
}: {
  localSeriesId: string;
  defaultTitle: string;
  chapters: MangaLibraryChapter[];
  onClose: () => void;
}) {
  const localChapters = useMemo(
    () => chapters.filter((chapter) => chapter.localPath),
    [chapters]
  );
  const [localChapterId, setLocalChapterId] = useState<number>(
    localChapters[0]?.id ?? 0
  );
  const [keyword, setKeyword] = useState(defaultTitle);
  const [providerFilter, setProviderFilter] = useState<MangaProviderKey | ''>(
    ''
  );
  const [target, setTarget] = useState<RemoteTarget | null>(null);
  const [remoteChapters, setRemoteChapters] = useState<MangaChapter[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteChapterId, setRemoteChapterId] = useState('');
  const [qualities, setQualities] = useState<MangaQualityOption[]>([]);
  const [loadingQualities, setLoadingQualities] = useState(false);
  const [quality, setQuality] = useState('original');
  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<MangaLibraryQualityCompare | null>(null);
  const { items, statuses, hasSearched, isSearching, search } =
    useMangaSearch();
  const visibleStatuses = providerFilter
    ? statuses.filter((status) => status.key === providerFilter)
    : statuses;

  const selectedLocal = localChapters.find(
    (chapter) => chapter.id === localChapterId
  );
  const selectedRemote = remoteChapters.find(
    (chapter) => chapter.id === remoteChapterId
  );

  useEffect(() => {
    if (!target) {
      setRemoteChapters([]);
      setRemoteChapterId('');
      setQualities([]);
      setLoadingRemote(false);
      setLoadingQualities(false);
      return;
    }
    const controller = new AbortController();
    setLoadingRemote(true);
    setRemoteError(null);
    setResult(null);
    void getMangaChapters(target.provider, target.seriesId, {
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        const list = response.data.chapters;
        setRemoteChapters(list);
        const localIndex = selectedLocal?.index ?? 1;
        const matched =
          list.find((chapter) => chapter.index === localIndex) ?? list[0];
        setRemoteChapterId(matched?.id ?? '');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setRemoteChapters([]);
        setRemoteChapterId('');
        setRemoteError(
          error instanceof Error ? error.message : '加载远程章节失败'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRemote(false);
      });
    return () => controller.abort();
    // 只在切换远程系列时加载章节。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const controller = new AbortController();
    setLoadingQualities(true);
    void getMangaQualities(target.provider, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setQualities(response.data.qualities);
        if (response.data.qualities[0]) {
          setQuality(response.data.qualities[0].value);
        }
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
  }, [target]);

  const handleSearch = () => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      toast.add({ type: 'warning', title: '请输入搜索关键词' });
      return;
    }
    search(trimmed, providerFilter || undefined);
  };

  const handleSelectTarget = (
    provider: MangaProviderKey,
    seriesId: string,
    title: string,
    providerName: string
  ) => {
    setTarget({ provider, providerName, seriesId, title });
    setResult(null);
  };

  const handleLocalChapterChange = (value: number | number[] | undefined) => {
    if (typeof value === 'number') {
      setLocalChapterId(value);
      setResult(null);
    }
  };

  const handleCompare = async () => {
    if (
      comparing ||
      !selectedLocal ||
      !selectedRemote ||
      !target ||
      !localSeriesId ||
      loadingRemote
    ) {
      return;
    }
    setComparing(true);
    setResult(null);
    try {
      const response = await compareMangaLibraryQuality({
        localSeriesId,
        localChapterId: selectedLocal.id,
        provider: target.provider,
        remoteChapterId: selectedRemote.id,
        quality,
      });
      setResult(response.data);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setComparing(false);
    }
  };

  return (
    <Modal
      visible
      centered
      width="min(94vw, 860px)"
      title="本地 / 远程画质对比"
      footer={<Button onClick={onClose}>关闭</Button>}
      closable={!comparing}
      maskClosable={!comparing}
      onCancel={onClose}
    >
      <div className={styles.body}>
        <Typography.Text type="tertiary" size="small">
          先选择本地章节，再搜索在线漫画并选择远程章节，对比第一页图片的分辨率、格式和文件大小。
        </Typography.Text>
        <div className={styles.field}>
          <Typography.Text size="small">本地章节</Typography.Text>
          <Select
            value={localChapterId || undefined}
            optionList={localChapters.map((chapter) => ({
              label: `${chapter.index}. ${chapter.title}`,
              value: chapter.id,
            }))}
            placeholder={localChapters.length ? '选择本地章节' : '没有本地章节'}
            disabled={!localChapters.length || comparing}
            filter
            aria-label="本地章节"
            onChange={handleLocalChapterChange}
          />
        </div>

        {target ? (
          <div className={styles.targetBar}>
            <div className={styles.targetInfo}>
              <Typography.Text strong ellipsis={{ showTooltip: true }}>
                {target.title}
              </Typography.Text>
              <Tag size="small" color="blue">
                {target.providerName}
              </Tag>
            </div>
            <Button
              size="small"
              icon={<IconArrowLeft />}
              disabled={comparing || loadingRemote}
              onClick={() => {
                setTarget(null);
                setResult(null);
              }}
            >
              更换在线漫画
            </Button>
          </div>
        ) : (
          <div className={styles.searchSection}>
            <div className={styles.searchBar}>
              <Select
                value={providerFilter}
                optionList={PROVIDER_OPTIONS}
                aria-label="搜索提供商"
                onChange={(value) =>
                  setProviderFilter(
                    typeof value === 'string' && value
                      ? (value as MangaProviderKey)
                      : ''
                  )
                }
              />
              <Input
                value={keyword}
                showClear
                prefix={<IconSearch />}
                placeholder="输入漫画名称"
                aria-label="在线漫画搜索关键词"
                onChange={setKeyword}
                onEnterPress={handleSearch}
              />
              <Button
                theme="solid"
                type="primary"
                icon={<IconSearch />}
                loading={isSearching}
                onClick={handleSearch}
              >
                搜索
              </Button>
            </div>
            <div className={styles.statuses}>
              {visibleStatuses.map((status) => (
                <Tag
                  key={status.key}
                  size="small"
                  color={
                    status.state === 'searching'
                      ? 'blue'
                      : status.state === 'done'
                        ? 'green'
                        : status.state === 'error'
                          ? 'red'
                          : 'grey'
                  }
                >
                  {status.name}
                  {status.state === 'searching'
                    ? ' 搜索中'
                    : status.state === 'done'
                      ? ` ${status.count} 条`
                      : status.state === 'error'
                        ? ' 失败'
                        : ''}
                </Tag>
              ))}
            </div>
            {hasSearched && isSearching && items.length === 0 ? (
              <div className={styles.state}>
                <IconLoading spin />
                <span>正在搜索…</span>
              </div>
            ) : null}
            {hasSearched && !isSearching && items.length === 0 ? (
              <div className={styles.state}>
                <IconBook />
                <span>没有找到相关结果</span>
              </div>
            ) : null}
            {items.length > 0 ? (
              <div className={styles.results}>
                {items.map((item) => (
                  <div
                    key={`${item.provider}:${item.id}`}
                    className={styles.result}
                  >
                    <div className={styles.resultCover}>
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt=""
                          loading="lazy"
                          className={styles.resultCoverImage}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <IconBook />
                      )}
                    </div>
                    <div className={styles.resultInfo}>
                      <Typography.Text
                        strong
                        ellipsis={{ rows: 2, showTooltip: true }}
                      >
                        {item.title}
                      </Typography.Text>
                      <div className={styles.meta}>
                        <Tag size="small" color="blue">
                          {item.providerName}
                        </Tag>
                        {item.author ? (
                          <Typography.Text type="tertiary" size="small">
                            {item.author}
                          </Typography.Text>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      size="small"
                      theme="solid"
                      type="primary"
                      icon={<IconTick />}
                      onClick={() =>
                        handleSelectTarget(
                          item.provider,
                          item.id,
                          item.title,
                          item.providerName
                        )
                      }
                    >
                      选择
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {target ? (
          <div className={styles.selectors}>
            <div className={styles.field}>
              <Typography.Text size="small">远程章节</Typography.Text>
              <Select
                value={remoteChapterId || undefined}
                optionList={remoteChapters.map((chapter) => ({
                  label: `${chapter.index}. ${chapter.title}`,
                  value: chapter.id,
                }))}
                placeholder={
                  loadingRemote
                    ? '加载中…'
                    : remoteChapters.length
                      ? '选择远程章节'
                      : '没有远程章节'
                }
                loading={loadingRemote}
                disabled={loadingRemote || !remoteChapters.length || comparing}
                filter
                aria-label="远程章节"
                onChange={(value) => {
                  setRemoteChapterId(
                    typeof value === 'string' ? value : String(value ?? '')
                  );
                  setResult(null);
                }}
              />
            </div>
            <div className={styles.field}>
              <Typography.Text size="small">远程清晰度</Typography.Text>
              <Select
                value={quality}
                optionList={qualities.map((option) => ({
                  label: option.label,
                  value: option.value,
                }))}
                loading={loadingQualities}
                disabled={loadingQualities || comparing}
                aria-label="远程清晰度"
                onChange={(value) => {
                  setQuality(typeof value === 'string' ? value : 'original');
                  setResult(null);
                }}
              />
            </div>
          </div>
        ) : null}

        {remoteError ? <div className={styles.error}>{remoteError}</div> : null}

        <div className={styles.actions}>
          <Button
            theme="solid"
            type="primary"
            icon={comparing ? <IconLoading spin /> : <IconSearch />}
            loading={comparing}
            disabled={
              !selectedLocal ||
              !selectedRemote ||
              !target ||
              loadingRemote ||
              loadingQualities ||
              comparing
            }
            onClick={() => void handleCompare()}
          >
            开始对比
          </Button>
          {result ? (
            <Typography.Text type="tertiary" size="small">
              {verdictText(result)}
            </Typography.Text>
          ) : null}
        </div>

        {result ? (
          <div className={styles.cards}>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <IconBook />
                <Typography.Text strong>本地章节</Typography.Text>
                <Tag size="small" color="green">
                  {result.local.pageCount} 页
                </Tag>
              </div>
              <Typography.Text ellipsis={{ showTooltip: true }}>
                {selectedLocal?.title ?? result.local.chapterId}
              </Typography.Text>
              <div className={styles.stats}>
                <span>
                  分辨率：{result.local.image.width}×{result.local.image.height}
                </span>
                <span>像素：{result.local.image.megapixels} MP</span>
                <span>格式：{result.local.image.format}</span>
                <span>
                  首图大小：{formatFileSize(result.local.image.bytes)}
                </span>
              </div>
            </section>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <IconBook />
                <Typography.Text strong>
                  {result.providerName} 远程
                </Typography.Text>
                <Tag size="small" color="blue">
                  {result.remote.pageCount} 页
                </Tag>
              </div>
              <Typography.Text ellipsis={{ showTooltip: true }}>
                {selectedRemote?.title ?? result.remote.chapterId}
              </Typography.Text>
              <div className={styles.stats}>
                <span>
                  分辨率：{result.remote.image.width}×
                  {result.remote.image.height}
                </span>
                <span>像素：{result.remote.image.megapixels} MP</span>
                <span>格式：{result.remote.image.format}</span>
                <span>
                  首图大小：{formatFileSize(result.remote.image.bytes)}
                </span>
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

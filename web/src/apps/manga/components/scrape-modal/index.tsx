import { useEffect, useState } from 'react';
import {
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
import { linkMangaLibrarySeries } from '@/services/manga';
import type {
  MangaLibrarySeriesDetail,
  MangaProviderKey,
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

function statusColor(state: 'idle' | 'searching' | 'done' | 'error') {
  if (state === 'searching') return 'blue';
  if (state === 'done') return 'green';
  if (state === 'error') return 'red';
  return 'grey';
}

export function ScrapeModal({
  localSeriesId,
  defaultTitle,
  onClose,
  onLinked,
}: {
  localSeriesId: string;
  defaultTitle: string;
  onClose: () => void;
  onLinked: (detail: MangaLibrarySeriesDetail) => void;
}) {
  const [keyword, setKeyword] = useState(defaultTitle);
  const [providerFilter, setProviderFilter] = useState<MangaProviderKey | ''>(
    ''
  );
  const [linkingKey, setLinkingKey] = useState<string | null>(null);
  const { items, statuses, hasSearched, isSearching, search } =
    useMangaSearch();

  useEffect(() => {
    const initial = defaultTitle.trim();
    if (initial) search(initial);
    // 打开弹窗时按当前标题自动搜索一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleStatuses = providerFilter
    ? statuses.filter((status) => status.key === providerFilter)
    : statuses;

  const handleSearch = () => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      toast.add({ type: 'warning', title: '请输入搜索关键词' });
      return;
    }
    search(trimmed, providerFilter || undefined);
  };

  const handleLink = async (provider: MangaProviderKey, seriesId: string) => {
    if (linkingKey) return;
    const key = `${provider}:${seriesId}`;
    setLinkingKey(key);
    try {
      const response = await linkMangaLibrarySeries({
        localSeriesId,
        provider,
        seriesId,
      });
      toast.add({ type: 'success', title: '已关联在线来源并刮削元信息' });
      onLinked(response.data);
    } catch {
      // 请求层已经提示错误。
    } finally {
      setLinkingKey(null);
    }
  };

  return (
    <Modal
      visible
      centered
      width="min(94vw, 860px)"
      title="关联在线来源并刮削"
      footer={null}
      onCancel={onClose}
    >
      <div className={styles.body}>
        <div className={styles.searchBar}>
          <Select
            value={providerFilter}
            optionList={PROVIDER_OPTIONS}
            aria-label="刮削提供商"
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
            aria-label="刮削搜索关键词"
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
              color={statusColor(status.state)}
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
            <span>没有找到可关联的在线结果</span>
          </div>
        ) : null}
        {!hasSearched ? (
          <div className={styles.state}>
            <IconBook />
            <span>输入关键词搜索并选择要关联的来源</span>
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className={styles.results}>
            {items.map((item) => {
              const key = `${item.provider}:${item.id}`;
              const linking = linkingKey === key;
              return (
                <div key={key} className={styles.result}>
                  <div className={styles.cover}>
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt=""
                        loading="lazy"
                        className={styles.coverImage}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <IconBook className={styles.coverFallback} />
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
                    {item.tags.length > 0 ? (
                      <Typography.Text
                        type="tertiary"
                        size="small"
                        ellipsis={{ rows: 1 }}
                      >
                        {item.tags.slice(0, 5).join(' / ')}
                      </Typography.Text>
                    ) : null}
                  </div>
                  <Button
                    size="small"
                    theme="solid"
                    type="primary"
                    icon={<IconTick />}
                    loading={linking}
                    disabled={Boolean(linkingKey)}
                    onClick={() => void handleLink(item.provider, item.id)}
                  >
                    关联并刮削
                  </Button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

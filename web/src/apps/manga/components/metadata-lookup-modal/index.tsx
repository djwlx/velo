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
import { getMangaSeries } from '@/services/manga';
import type { MangaProviderKey } from '@/services/manga';

import {
  MANGA_SEARCH_PROVIDERS,
  useMangaSearch,
} from '../../hooks/useMangaSearch';
import type { MangaProviderSearchStatus } from '../../hooks/useMangaSearch';
import styles from './index.module.scss';

const PROVIDER_OPTIONS = [
  { label: '全部提供商', value: '' },
  ...MANGA_SEARCH_PROVIDERS.map((provider) => ({
    label: provider.name,
    value: provider.key,
  })),
];

export type MangaMetadataSuggestion = {
  title: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
};

function statusColor(status: MangaProviderSearchStatus) {
  if (status.state === 'searching') return 'blue';
  if (status.state === 'done') return 'green';
  if (status.state === 'error') return 'red';
  return 'grey';
}

export function MetadataLookupModal({
  defaultTitle,
  onClose,
  onApply,
}: {
  defaultTitle: string;
  onClose: () => void;
  onApply: (suggestion: MangaMetadataSuggestion) => void;
}) {
  const [keyword, setKeyword] = useState(defaultTitle);
  const [providerFilter, setProviderFilter] = useState<MangaProviderKey | ''>(
    ''
  );
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const { items, statuses, hasSearched, isSearching, search } =
    useMangaSearch();
  const visibleStatuses = providerFilter
    ? statuses.filter((status) => status.key === providerFilter)
    : statuses;

  useEffect(() => {
    const initial = defaultTitle.trim();
    if (initial) search(initial);
    // 打开弹窗时只初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = () => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      toast.add({ type: 'warning', title: '请输入搜索关键词' });
      return;
    }
    search(trimmed, providerFilter || undefined);
  };

  const handleApply = async (provider: MangaProviderKey, seriesId: string) => {
    const key = `${provider}:${seriesId}`;
    if (applyingKey) return;
    setApplyingKey(key);
    try {
      const response = await getMangaSeries(provider, seriesId);
      const series = response.data;
      const status =
        series.status === 'completed' || series.status === 'ended'
          ? 'completed'
          : series.status === 'ongoing' ||
              series.status === 'continuing' ||
              series.status === 'serializing'
            ? 'ongoing'
            : '';
      const authors = series.authors?.length
        ? series.authors
        : series.author
          ? [series.author]
          : [];
      onApply({
        title: series.title,
        description: series.description ?? '',
        tags: series.tags,
        authors,
        status,
      });
      onClose();
    } catch {
      // 请求层已经提示错误。
    } finally {
      setApplyingKey(null);
    }
  };

  return (
    <Modal
      visible
      centered
      width="min(94vw, 860px)"
      title="查询在线元数据"
      footer={<Button onClick={onClose}>关闭</Button>}
      onCancel={onClose}
    >
      <div className={styles.body}>
        <Typography.Text type="tertiary" size="small">
          查询在线漫画元数据并覆盖到当前编辑表单，保存后才会写入本地文件。
        </Typography.Text>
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
            aria-label="元数据搜索关键词"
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
            <Tag key={status.key} size="small" color={statusColor(status)}>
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
            {items.map((item) => {
              const key = `${item.provider}:${item.id}`;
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
                    loading={applyingKey === key}
                    disabled={Boolean(applyingKey)}
                    onClick={() => void handleApply(item.provider, item.id)}
                  >
                    使用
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

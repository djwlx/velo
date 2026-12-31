import { useState } from 'react';
import { IconRefresh } from '@douyinfe/semi-icons';
import { Button, Card, Space } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';

import { GalleryImageFeed } from '../components/image-feed';
import { ProviderFilter } from '../components/provider-filter';
import { useGalleryImages } from '../hooks/useGalleryImages';
import { VIEW_LABELS } from '../utils';

function GalleryImagesPage() {
  const [providerFilter, setProviderFilter] = useState<string | undefined>();
  const feed = useGalleryImages({
    source: 'random',
    provider: providerFilter,
  });

  return (
    <Card
      bordered={false}
      title={VIEW_LABELS.images}
      headerExtraContent={
        <Space wrap>
          <ProviderFilter value={providerFilter} onChange={setProviderFilter} />
          <Button
            icon={<IconRefresh spin={feed.loading} />}
            disabled={feed.loading || feed.loadingMore}
            onClick={() => void feed.refresh()}
          >
            换一批
          </Button>
        </Space>
      }
    >
      <GalleryImageFeed
        feed={feed}
        summary={`共 ${feed.total} 张图片，随机展示已缓存且启用的图源图片`}
        emptyTitle="外部图库还没有缓存内容"
        emptyHint="先在图源管理中为提供方缓存数据，即可在这里浏览。"
        loadingMoreHint="正在加载更多图片"
      />
    </Card>
  );
}

export default withAuth(GalleryImagesPage, { permission: 'admin' });

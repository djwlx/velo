import { useState } from 'react';
import { IconCloudUploadStroked, IconRefresh } from '@douyinfe/semi-icons';
import { Button, Card, Space } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';
import { toast } from '@/lib/toast';
import { uploadMissingFavoriteImagesToCloudflare } from '@/services/integration';

import { GalleryImageFeed } from '../components/image-feed';
import { useGalleryImages } from '../hooks/useGalleryImages';
import { VIEW_LABELS } from '../utils';

function GalleryFavoritesPage() {
  const [checkingCloudflare, setCheckingCloudflare] = useState(false);
  const feed = useGalleryImages({ source: 'favorites' });

  const handleCheckCloudflareUploads = async () => {
    if (checkingCloudflare) return;
    setCheckingCloudflare(true);
    try {
      const result = await uploadMissingFavoriteImagesToCloudflare();
      const { uploaded, queued, active } = result.data;
      const details: string[] = [];
      if (uploaded) details.push(`${uploaded} 张已上传跳过`);
      if (active) details.push(`${active} 张正在上传`);
      if (queued) details.push(`已创建 ${queued} 个上传任务`);
      toast.add({
        type: 'success',
        title: details.length
          ? `检测完成：${details.join('，')}`
          : '检测完成，无需上传',
      });
    } catch {
      // 请求层已经提示错误。
    } finally {
      setCheckingCloudflare(false);
    }
  };

  return (
    <Card
      bordered={false}
      title={VIEW_LABELS.favorites}
      headerExtraContent={
        <Space wrap>
          <Button
            icon={<IconCloudUploadStroked />}
            loading={checkingCloudflare}
            onClick={() => void handleCheckCloudflareUploads()}
          >
            一键检测
          </Button>
          <Button
            icon={<IconRefresh spin={feed.loading} />}
            disabled={feed.loading || feed.loadingMore}
            onClick={() => void feed.refresh()}
          >
            刷新
          </Button>
        </Space>
      }
    >
      <GalleryImageFeed
        feed={feed}
        summary={`共 ${feed.total} 张喜欢的图片`}
        emptyTitle="还没有喜欢的图片"
        emptyHint="在图片模式双击图片，或右键选择“添加到我喜欢”。"
        loadingMoreHint="正在加载更多喜欢的图片"
        removeOnUnfavorite
      />
    </Card>
  );
}

export default withAuth(GalleryFavoritesPage, { permission: 'admin' });

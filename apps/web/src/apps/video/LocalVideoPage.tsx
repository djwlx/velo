import { IconVideo } from '@douyinfe/semi-icons';
import { useSearchParams } from 'wouter';

import { VideoPlayer } from '@/components/video-player';
import { withAuth } from '@/components/permission';

import { Card } from '@douyinfe/semi-ui';
import { getLocalFileUrl } from '@/services/file';

import { getVideoMimeType, isVideoFileName } from './utils';


function LocalVideoPage() {
  const [searchParams] = useSearchParams();
  const path = searchParams.get('path') ?? '';
  const name = path.split('/').at(-1) ?? '';
  const valid = path.length > 0 && isVideoFileName(name);

  return (
    <main>
      <Card>
        <div>
          <h3>
            <IconVideo aria-hidden="true" />
            {name || '本地视频'}
          </h3>
        </div>
        <div>
          {valid ? (
            <VideoPlayer
              src={getLocalFileUrl(path)}
              type={getVideoMimeType(name)}
            />
          ) : (
            <p>
              视频地址无效，请返回文件列表重新选择。
            </p>
          )}
        </div>
      </Card>
    </main>
  );
}

export default withAuth(LocalVideoPage, { permission: 'file:read' });

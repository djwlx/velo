import { IconVideo } from '@douyinfe/semi-icons';
import { useSearchParams } from 'wouter';

import { VideoPlayer } from '@/components/video-player';
import { withAuth } from '@/components/permission';
import { Card } from '@douyinfe/semi-ui';
import { getVideoStreamUrl } from '@/services/pan115';


function Pan115VideoPage() {
  const [searchParams] = useSearchParams();

  const pickCode = searchParams.get('id') ?? '';
  const isValidPickCode = /^[A-Za-z0-9_-]{1,128}$/.test(pickCode);
  const name = searchParams.get('name') || '视频';

  return (
    <main>
      <Card>
        <div>
          <h3>
            <IconVideo aria-hidden="true" />
            {name}
          </h3>
        </div>
        <div>
          {isValidPickCode ? (
            // 115 返回的是普通文件流，由服务端 Content-Type 决定类型。
            <VideoPlayer src={getVideoStreamUrl(pickCode)} autoPlay />
          ) : (
            <p>视频地址无效。</p>
          )}
        </div>
      </Card>
    </main>
  );
}

export default withAuth(Pan115VideoPage);

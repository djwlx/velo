import { useSearchParams } from 'wouter';

import { withAuth } from '@/components/permission';
import { NotFound } from '@/components/states/NotFound';
import Pan115VideoPage from './Pan115VideoPage';

function VideoPage() {
  const [searchParams] = useSearchParams();

  if (searchParams.get('type') === '115') {
    return <Pan115VideoPage />;
  }

  return <NotFound />;
}

export default withAuth(VideoPage);

import { Typography } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { Stack } from '@/components/stack';

import { useGalleryFavoriteToggle } from '../../hooks/useGalleryFavoriteToggle';
import type { useGalleryImages } from '../../hooks/useGalleryImages';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';
import { buildAlbumPath } from '../../utils';
import {
  FeedEmptyState,
  FeedErrorBanner,
  FeedErrorState,
  FeedFooter,
  FeedLoadingState,
} from '../feed-status';
import { GalleryImageGrid } from '../image-grid';

type GalleryImagesFeed = ReturnType<typeof useGalleryImages>;

export function GalleryImageFeed({
  feed,
  summary,
  emptyTitle,
  emptyHint,
  loadingMoreHint,
  removeOnUnfavorite = false,
}: {
  feed: GalleryImagesFeed;
  summary: string;
  emptyTitle: string;
  emptyHint: string;
  loadingMoreHint: string;
  removeOnUnfavorite?: boolean;
}) {
  const [, navigate] = useLocation();
  const handleToggleFavorite = useGalleryFavoriteToggle({
    updateFavorite: feed.updateFavorite,
    ...(removeOnUnfavorite ? { removeImage: feed.removeImage } : {}),
  });

  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: feed.hasMore && !feed.error,
    loading: feed.loading || feed.loadingMore,
    onLoadMore: feed.loadMore,
  });

  const itemCount = feed.images.length;

  return (
    <Stack spacing={16}>
      <Typography.Text type="tertiary">{summary}</Typography.Text>

      {feed.error && itemCount === 0 ? (
        <FeedErrorState
          error={feed.error}
          onRetry={() => void feed.refresh()}
        />
      ) : null}

      {feed.error && itemCount > 0 ? (
        <FeedErrorBanner
          error={feed.error}
          onRetry={() => void feed.loadMore()}
        />
      ) : null}

      {feed.loading && itemCount === 0 ? <FeedLoadingState /> : null}

      {!feed.loading && !feed.error && itemCount === 0 ? (
        <FeedEmptyState title={emptyTitle} hint={emptyHint} />
      ) : null}

      {itemCount ? (
        <>
          <GalleryImageGrid
            images={feed.images}
            onToggleFavorite={(image) => void handleToggleFavorite(image)}
            onOpenAlbum={(image) =>
              navigate(buildAlbumPath(image.provider, image.seriesId))
            }
          />
          <FeedFooter
            hasMore={feed.hasMore}
            loadingMore={feed.loadingMore}
            sentinelRef={sentinelRef}
            hint={loadingMoreHint}
          />
        </>
      ) : null}
    </Stack>
  );
}

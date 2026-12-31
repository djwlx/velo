import { toast } from '@/lib/toast';
import { setExternalGalleryFavorite } from '@/services/integration';
import type { ExternalGalleryImage } from '@/services/integration';

export function useGalleryFavoriteToggle({
  updateFavorite,
  removeImage,
}: {
  updateFavorite: (
    id: number,
    favorite: boolean,
    cloudflareUrl?: string
  ) => void;
  removeImage?: (id: number) => void;
}) {
  return async (image: ExternalGalleryImage) => {
    const nextFavorite = !image.favorite;
    updateFavorite(image.id, nextFavorite);
    try {
      const result = await setExternalGalleryFavorite(image.id, nextFavorite);
      if (result.data.cloudflareUrl) {
        updateFavorite(image.id, nextFavorite, result.data.cloudflareUrl);
      }
      if (!nextFavorite) removeImage?.(image.id);
      toast.add({
        type: 'success',
        title: nextFavorite ? '已添加到我喜欢' : '已取消喜欢',
      });
    } catch {
      updateFavorite(image.id, !nextFavorite);
    }
  };
}

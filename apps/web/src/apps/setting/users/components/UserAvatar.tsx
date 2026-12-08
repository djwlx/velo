import { Avatar } from '@douyinfe/semi-ui';
import { useAvatarSrc } from '@/hooks/useAvatarSrc';

export interface UserAvatarProps {
  src: string;
  alt: string;
  fallback: string;
  size?: number;
}

export function UserAvatar({
  src,
  alt,
  fallback,
  size = 32,
}: UserAvatarProps) {
  const resolved = useAvatarSrc(src);
  return (
    <Avatar
      src={resolved ?? undefined}
      alt={alt}
      shape="circle"
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      {fallback}
    </Avatar>
  );
}

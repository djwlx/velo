import Avatar from '@douyinfe/semi-ui/lib/es/avatar';
import { useAvatarSrc } from '@/hooks/useAvatarSrc';

import styles from './UserAvatar.module.scss';

export interface UserAvatarProps {
  src: string;
  alt: string;
  fallback: string;
}

export function UserAvatar({ src, alt, fallback }: UserAvatarProps) {
  const resolved = useAvatarSrc(src);
  return (
    <Avatar
      src={resolved ?? undefined}
      alt={alt}
      shape="circle"
      className={styles.avatar}
    >
      {fallback}
    </Avatar>
  );
}

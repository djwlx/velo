import styles from './index.module.scss';

interface UserInfoProps {
  avatar?: string;
  nickname?: string;
  email: string;
}

export function UserInfo(props: UserInfoProps) {
  const { avatar, nickname, email } = props;
  return (
    <div className={styles.user}>
      {avatar}
      {nickname || email}
      {/* <UserAvatar
        src={item.avatar ?? ''}
        alt={item.nickname || item.email}
        fallback={(item.nickname || item.email).slice(0, 2).toUpperCase()}
      />
      <div className={styles.userText}>
        <span className={styles.name}>{item.nickname || '-'}</span>
        <span className={styles.subtle}>{item.email}</span>
      </div> */}
    </div>
  );
}

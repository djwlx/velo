import { Avatar, Dropdown, Nav } from '@douyinfe/semi-ui';
import { IconExit, IconSetting } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { getInitials } from '../utils';
import { useUser } from '@/stores/user';
import styles from './index.module.scss';

export function Header() {
  const signOut = useUser((state) => state.signOut);
  const user = useUser((state) => state.user);
  const [, setLocation] = useLocation();
  const userInitials = getInitials(user?.nickname || user?.email || '');
  const avatarSrc = useAvatarSrc(user?.avatar ?? '');

  return (
    <Nav
      mode="horizontal"
      header={{
        logo: <img src="/logo.svg" alt="" />,
        text: 'Velo',
        link: '/',
        linkOptions: {
          onClick: (event) => {
            event.preventDefault();
            setLocation('/');
          },
        },
      }}
      footer={
        user && (
          <Dropdown
            trigger="click"
            clickToHide
            render={
              <Dropdown.Menu>
                <Dropdown.Item
                  icon={<IconSetting />}
                  onClick={() => setLocation('/setting/me')}
                >
                  设置
                </Dropdown.Item>
                <Dropdown.Item icon={<IconExit />} onClick={signOut}>
                  退出登录
                </Dropdown.Item>
              </Dropdown.Menu>
            }
          >
            <Avatar
              src={avatarSrc ?? undefined}
              alt=""
              shape="circle"
              className={styles.avatarTrigger}
            >
              {userInitials}
            </Avatar>
          </Dropdown>
        )
      }
    />
  );
}

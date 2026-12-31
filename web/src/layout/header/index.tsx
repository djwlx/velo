import { Avatar, Button, Dropdown, Nav } from '@douyinfe/semi-ui';
import { IconExit, IconMenu, IconSetting } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { useSidebar } from '@/stores/sidebar';
import { useUser } from '@/stores/user';
import { getInitials } from '../utils';
import { VersionBadge } from './components/version-badge';
import styles from './index.module.scss';

export function Header() {
  const signOut = useUser((state) => state.signOut);
  const user = useUser((state) => state.user);
  const initialized = useUser((state) => state.initialized);
  const activeSidebar = useSidebar((state) => state.current);
  const openSidebar = useSidebar((state) => state.openSidebar);
  const [location, setLocation] = useLocation();
  const userInitials = getInitials(user?.nickname || user?.email || '');
  const avatarSrc = useAvatarSrc(user?.avatar ?? '');

  return (
    <Nav
      mode="horizontal"
      header={
        <>
          {activeSidebar ? (
            <Button
              className={styles.menuButton}
              theme="borderless"
              icon={<IconMenu />}
              aria-label="打开侧边栏菜单"
              onClick={openSidebar}
            />
          ) : null}
          <Nav.Header
            logo={<img src="/logo.svg" alt="" />}
            text="Velo"
            link="/"
            linkOptions={{
              onClick: (event) => {
                event.preventDefault();
                setLocation('/');
              },
            }}
          />
        </>
      }
      footer={
        !initialized ? null : user ? (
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
                <VersionBadge />
                <Dropdown.Item icon={<IconExit />} onClick={signOut}>
                  退出登录
                </Dropdown.Item>
              </Dropdown.Menu>
            }
          >
            <Avatar
              src={avatarSrc ?? undefined}
              alt=""
              size="small"
              shape="circle"
            >
              {userInitials}
            </Avatar>
          </Dropdown>
        ) : (
          <Button
            type="primary"
            onClick={() =>
              setLocation(`/login?redirect=${encodeURIComponent(location)}`)
            }
          >
            登录
          </Button>
        )
      }
    />
  );
}

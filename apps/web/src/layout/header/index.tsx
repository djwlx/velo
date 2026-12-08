import { useState } from 'react';
import { Avatar, Button, Dropdown, Nav } from '@douyinfe/semi-ui';
import { IconExit, IconMenu, IconSetting } from '@douyinfe/semi-icons';
import { Link, useLocation } from 'wouter';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { useUser } from '@/stores/user';
import { SidebarSheet } from './SidebarSheet';
import styles from './index.module.scss';

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length > 1) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  return Array.from(parts[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function Header() {
  const signOut = useUser((state) => state.signOut);
  const user = useUser((state) => state.user);
  const [location, setLocation] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const userInitials = getInitials(user?.nickname || user?.email || '');
  const avatarSrc = useAvatarSrc(user?.avatar ?? '');

  const showSidebar = location.startsWith('/setting');

  if (location.startsWith('/login') || location.startsWith('/register')) {
    return null;
  }

  return (
    <>
      <Nav
        mode="horizontal"
        className={styles.nav}
        header={
          <div className={styles.header}>
            {showSidebar ? (
              <Button
                theme="borderless"
                type="tertiary"
                icon={<IconMenu />}
                onClick={() => setSidebarOpen(true)}
                aria-label="打开导航菜单"
              />
            ) : null}
            <Link href="/" className={styles.logoLink}>
              <img
                src="/logo.svg"
                alt=""
                aria-hidden="true"
                className={styles.logo}
              />
              <span>Velo</span>
            </Link>
          </div>
        }
      >
        {user ? (
          <li className={styles.accountItem}>
            <Dropdown
              trigger="click"
              position="bottomRight"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={() => setLocation('/setting/me')}>
                    <div className={styles.account}>
                      <Avatar
                        src={avatarSrc ?? undefined}
                        alt=""
                        shape="circle"
                        className={styles.avatarSmall}
                      >
                        {userInitials}
                      </Avatar>
                      <span>{user.nickname || user.email}</span>
                    </div>
                  </Dropdown.Item>
                  <Dropdown.Divider />
                  <Dropdown.Item
                    icon={<IconSetting />}
                    onClick={() => setLocation('/setting/me')}
                  >
                    设置
                  </Dropdown.Item>
                  <Dropdown.Divider />
                  <Dropdown.Item icon={<IconExit />} onClick={signOut}>
                    退出登录
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button
                theme="borderless"
                type="tertiary"
                aria-label="账户菜单"
              >
                <Avatar
                  src={avatarSrc ?? undefined}
                  alt=""
                  shape="circle"
                  className={styles.avatarTrigger}
                >
                  {userInitials}
                </Avatar>
              </Button>
            </Dropdown>
          </li>
        ) : null}
      </Nav>
      <SidebarSheet open={sidebarOpen} onOpenChange={setSidebarOpen} />
    </>
  );
}

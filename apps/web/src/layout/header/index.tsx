import { useState } from 'react';
import { Avatar, Button, Dropdown, Nav } from '@douyinfe/semi-ui';
import { IconExit, IconMenu, IconSetting } from '@douyinfe/semi-icons';
import { Link, useLocation } from 'wouter';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { useUser } from '@/stores/user';
import { SidebarSheet } from './SidebarSheet';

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
        style={{
          width: '100%',
          height: 56,
          borderBottom: '1px solid var(--semi-color-border)',
        }}
        header={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {showSidebar ? (
              <Button
                theme="borderless"
                type="tertiary"
                icon={<IconMenu />}
                onClick={() => setSidebarOpen(true)}
                aria-label="打开导航菜单"
              />
            ) : null}
            <Link
              href="/"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'inherit',
                textDecoration: 'none',
              }}
            >
              <img
                src="/logo.svg"
                alt=""
                aria-hidden="true"
                style={{ width: 32, height: 32 }}
              />
              <span>Velo</span>
            </Link>
          </div>
        }
      >
        {user ? (
          <li
            style={{
              marginLeft: 'auto',
              listStyle: 'none',
              display: 'flex',
              alignItems: 'center',
              paddingRight: 8,
            }}
          >
            <Dropdown
              trigger="click"
              position="bottomRight"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={() => setLocation('/setting/me')}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Avatar
                        src={avatarSrc ?? undefined}
                        alt=""
                        shape="circle"
                        style={{ width: 32, height: 32 }}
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
                  style={{ width: 36, height: 36 }}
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

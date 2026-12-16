import Avatar from '@douyinfe/semi-ui/lib/es/avatar';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Dropdown from '@douyinfe/semi-ui/lib/es/dropdown';
import Nav from '@douyinfe/semi-ui/lib/es/navigation';
import { IconExit, IconMenu, IconSetting } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { useAvatarSrc } from '@/hooks/useAvatarSrc';
import { useSidebar } from '@/stores/sidebar';
import { useUser } from '@/stores/user';
import { getInitials } from './utils';
import styles from './Header.module.scss';

export function Header() {
  const signOut = useUser((state) => state.signOut);
  const user = useUser((state) => state.user);
  const activeSidebar = useSidebar((state) => state.current);
  const openSidebar = useSidebar((state) => state.openSidebar);
  const [, setLocation] = useLocation();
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
              size="small"
              shape="circle"
            >
              {userInitials}
            </Avatar>
          </Dropdown>
        )
      }
    />
  );
}

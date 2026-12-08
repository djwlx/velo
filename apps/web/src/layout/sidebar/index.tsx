import { Fragment, useMemo } from 'react';
import { Nav } from '@douyinfe/semi-ui';
import { IconSetting } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { settingSidebarConfig } from './configs/setting';
import { VersionBadge } from './VersionBadge';
import type { SidebarProps, SidebarSection } from './types';
import styles from './index.module.scss';

export function Sidebar(props: SidebarProps) {
  const { sections: propSections, onNavigate } = props;
  const [location, setLocation] = useLocation();
  const roles = useUser((state) => state.roles);

  const sections = useMemo<SidebarSection[]>(() => {
    const config = location.startsWith('/setting')
      ? settingSidebarConfig
      : (propSections ?? []);

    return config.filter((item) => {
      if (item.roles) {
        return item.roles.some((role) =>
          roles.some((granted) => granted.code === role)
        );
      }
      return true;
    });
  }, [propSections, location, roles]);

  const activeKey = sections
    .flatMap((section) => section.items)
    .find((item) =>
      item.href === '/'
        ? location === '/'
        : location === item.href || location.startsWith(`${item.href}/`)
    )?.href;

  return (
    <Nav
      aria-label="设置导航"
      mode="vertical"
      className={styles.nav}
      selectedKeys={activeKey ? [activeKey] : []}
      onSelect={({ itemKey }) => {
        if (typeof itemKey === 'string') {
          setLocation(itemKey);
          onNavigate?.();
        }
      }}
      header={
        <div className={styles.header}>
          <div className={styles.logoBox}>
            <IconSetting />
          </div>
          <div className={styles.titleWrap}>
            <span className={styles.title}>设置</span>
            <span className={styles.subtitle}>管理账户与权限</span>
          </div>
        </div>
      }
      footer={<VersionBadge />}
    >
      {sections.map((section, index) => (
        <Fragment key={section.title ?? index}>
          {section.title ? (
            <li className={styles.sectionTitle}>{section.title}</li>
          ) : null}
          {section.items.map((item) => {
            const Icon = item.icon;
            return (
              <Nav.Item
                key={item.href}
                itemKey={item.href}
                icon={<Icon />}
                text={item.label}
              />
            );
          })}
        </Fragment>
      ))}
    </Nav>
  );
}

import { create } from 'zustand';

/** 拥有侧边栏菜单的页面标识，新增页面菜单时在此扩展 */
export type SidebarKey = 'setting' | 'external-gallery' | 'manga';

interface SidebarState {
  /** 当前页面注册的 sidebar；null 表示当前页面没有菜单，全局 Header 不展示入口按钮 */
  current: SidebarKey | null;
  /** sidebar sheet 是否打开（全局单例，同一时刻只存在一个页面 sidebar） */
  open: boolean;
  /** 页面菜单挂载时注册 sidebar，返回卸载时的清理函数 */
  register: (key: SidebarKey) => () => void;
  /** 打开当前页面的 sidebar sheet（全局 Header 入口按钮触发） */
  openSidebar: () => void;
  /** 关闭当前页面的 sidebar sheet */
  closeSidebar: () => void;
}

export const useSidebar = create<SidebarState>((set, get) => ({
  current: null,
  open: false,
  register: (key) => {
    set({ current: key, open: false });
    return () => {
      if (get().current === key) {
        set({ current: null, open: false });
      }
    };
  },
  openSidebar: () => set({ open: true }),
  closeSidebar: () => set({ open: false }),
}));

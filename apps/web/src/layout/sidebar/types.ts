import type { SemiIconComponent } from '@/lib/semi-icon';

export interface SidebarSectionItem {
  href: string;
  label: string;
  icon: SemiIconComponent;
}

export interface SidebarSection {
  title?: string;
  roles?: string[];
  items: SidebarSectionItem[];
}

export interface SidebarProps {
  sections?: SidebarSection[];
  onNavigate?: () => void;
}

import { SideSheet } from '@douyinfe/semi-ui';

import { Sidebar } from '../sidebar';
import styles from './SidebarSheet.module.scss';

interface SidebarSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SidebarSheet(props: SidebarSheetProps) {
  const { open, onOpenChange } = props;

  return (
    <SideSheet
      visible={open}
      onCancel={() => onOpenChange(false)}
      placement="left"
      width={280}
      title={null}
      className={styles.sheet}
    >
      <Sidebar onNavigate={() => onOpenChange(false)} />
    </SideSheet>
  );
}

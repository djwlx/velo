import type { ComponentType } from 'react';
import type { IconProps } from '@douyinfe/semi-icons';

export type SemiIconComponent = ComponentType<
  Omit<IconProps, 'svg' | 'type'>
>;

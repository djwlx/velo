import { Toast as SemiToast } from '@douyinfe/semi-ui';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastOptions {
  type?: ToastType;
  title: string;
}

export const toast = {
  add({ type = 'info', title }: ToastOptions) {
    const options = { content: title, duration: 2 };
    switch (type) {
      case 'success':
        SemiToast.success(options);
        break;
      case 'error':
        SemiToast.error(options);
        break;
      case 'warning':
        SemiToast.warning(options);
        break;
      default:
        SemiToast.info(options);
    }
  },
};

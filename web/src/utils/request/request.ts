import { toast } from '@/lib/toast';

import { send } from './client';
import { RequestError } from './error';
import { getErrorMessage } from './messages';
import type { BaseResponse, RequestOptions } from './types';

const TOAST_DEDUPE_INTERVAL = 5_000;

const lastToastAt = new Map<string, number>();

function shouldShowToast(message: string) {
  const now = Date.now();
  const lastAt = lastToastAt.get(message);

  if (lastAt !== undefined && now - lastAt < TOAST_DEDUPE_INTERVAL) {
    return false;
  }

  for (const [key, timestamp] of lastToastAt) {
    if (now - timestamp >= TOAST_DEDUPE_INTERVAL) {
      lastToastAt.delete(key);
    }
  }

  lastToastAt.set(message, now);
  return true;
}

export async function request<T>(
  url: string,
  options: RequestOptions = {}
): Promise<BaseResponse<T>> {
  const { toast: showError = true, ...init } = options;

  try {
    return await send<T>(url, init);
  } catch (error) {
    const requestError =
      error instanceof RequestError
        ? error
        : new RequestError(
            error instanceof Error ? error.message : 'Unknown error',
            'network'
          );

    if (showError) {
      const message = getErrorMessage(requestError);
      if (shouldShowToast(message)) {
        toast.add({ type: 'error', title: message });
      }
    }

    throw requestError;
  }
}

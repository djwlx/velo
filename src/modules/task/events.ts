import { rootLogger } from '../../libs/logger.js';
import type { TaskEventListener, TaskEventMap, TaskEventType } from './types.js';

class TaskEventEmitter {
  private readonly listeners = new Map<TaskEventType, Set<(payload: unknown) => void>>();

  on<K extends TaskEventType>(type: K, listener: TaskEventListener<K>): () => void {
    const listeners = this.listeners.get(type) ?? new Set();
    const wrapped = (payload: unknown) => listener(payload as TaskEventMap[K]);
    listeners.add(wrapped);
    this.listeners.set(type, listeners);
    return () => this.off(type, wrapped);
  }

  off(type: TaskEventType, listener: (payload: unknown) => void): void {
    const listeners = this.listeners.get(type);
    if (!listeners) return;
    listeners.delete(listener);
    if (!listeners.size) this.listeners.delete(type);
  }

  emit<K extends TaskEventType>(type: K, payload: TaskEventMap[K]): void {
    const listeners = this.listeners.get(type);
    if (!listeners) return;
    for (const listener of [...listeners]) {
      try {
        listener(payload);
      } catch (error) {
        rootLogger.warn({ err: error, type, payload }, 'task event listener failed');
      }
    }
  }
}

export const taskEvents = new TaskEventEmitter();

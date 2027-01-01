export type EventHandler<T> = (payload: T) => void;

/** 轻量强类型事件总线；emit 时遍历订阅快照，允许回调里退订 / 新增 */
export class EventBus<M extends object = Record<string, unknown>> {
  private readonly handlers = new Map<keyof M, Set<EventHandler<unknown>>>();

  on<K extends keyof M>(type: K, handler: EventHandler<M[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set<EventHandler<unknown>>();
      this.handlers.set(type, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => {
      this.off(type, handler);
    };
  }

  once<K extends keyof M>(type: K, handler: EventHandler<M[K]>): () => void {
    let off: (() => void) | undefined;
    const wrapped: EventHandler<M[K]> = (payload) => {
      off?.();
      handler(payload);
    };
    off = this.on(type, wrapped);
    return () => {
      off?.();
    };
  }

  off<K extends keyof M>(type: K, handler: EventHandler<M[K]>): void {
    const set = this.handlers.get(type);
    if (!set) return;
    set.delete(handler as EventHandler<unknown>);
    if (set.size === 0) this.handlers.delete(type);
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const handler of [...set]) handler(payload);
  }

  clear(): void {
    this.handlers.clear();
  }

  listenerCount(type?: keyof M): number {
    if (type === undefined) {
      let n = 0;
      for (const set of this.handlers.values()) n += set.size;
      return n;
    }
    return this.handlers.get(type)?.size ?? 0;
  }
}
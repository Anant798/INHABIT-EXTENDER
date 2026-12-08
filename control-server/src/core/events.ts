// The small typed event bus features use to tell each other things without importing each other (rules §4.1):
// room emits "session-ended", and the features that keep their own state (layout, view, voice, headtrack) listen.
// Each feature owns its bus and its event map; other features get only the listening side (EventSource).
// Listeners run synchronously, in the order they subscribed, so the messages they send keep a fixed order.
// A listener's error is not caught here: it reaches whoever emitted, as a direct call would.

export interface EventSource<M> {
  on<K extends keyof M>(name: K, listener: (payload: M[K]) => void): void;
}

export interface EventBus<M> extends EventSource<M> {
  emit<K extends keyof M>(name: K, payload: M[K]): void;
}

export function createEventBus<M>(): EventBus<M> {
  const listeners = new Map<keyof M, Array<(payload: never) => void>>();
  return {
    on(name, listener) {
      const list = listeners.get(name) ?? [];
      list.push(listener);
      listeners.set(name, list);
    },
    emit(name, payload) {
      for (const listener of listeners.get(name) ?? []) (listener as (p: typeof payload) => void)(payload);
    },
  };
}

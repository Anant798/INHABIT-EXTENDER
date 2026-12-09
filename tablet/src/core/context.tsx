// Hands the page's connection and room state to the features (React context). The page's entry feeds the store
// from the connection before it opens, so not even the first message is missed.
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { Connection } from "./connection";
import type { RoomState, RoomStore } from "./room-store";

interface Core {
  connection: Connection;
  store: RoomStore;
}

const CoreContext = createContext<Core | null>(null);

export function CoreProvider({ connection, store, children }: Core & { children: ReactNode }) {
  return <CoreContext value={{ connection, store }}>{children}</CoreContext>;
}

function useCore(): Core {
  const core = useContext(CoreContext);
  if (!core) throw new Error("useCore outside CoreProvider");
  return core;
}

export function useConnection(): Connection {
  return useCore().connection;
}

export function useRoomStore(): RoomStore {
  return useCore().store;
}

export function useRoom(): RoomState {
  const { store } = useCore();
  return useSyncExternalStore(store.subscribe, store.getState);
}

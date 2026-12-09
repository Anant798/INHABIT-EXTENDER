// The TV page's entry: opens the connection, feeds the room state from it, and draws the page.
import { createRoot } from "react-dom/client";
import { browserConnection } from "../core/connection";
import { CoreProvider } from "../core/context";
import { ErrorBoundary } from "../core/error-boundary";
import { RoomStore } from "../core/room-store";
import { TvApp } from "./TvApp";
import "./tv.css";

const connection = browserConnection();
const store = new RoomStore();
connection.subscribe(store.apply);
connection.start();

const root = document.getElementById("root");
if (!root) throw new Error("tv.html has no #root");
createRoot(root).render(
  <ErrorBoundary>
    <CoreProvider connection={connection} store={store}>
      <TvApp />
    </CoreProvider>
  </ErrorBoundary>,
);

// The phone page's entry: asks for the catalogue (and the lighting schedule), feeds the room state from the connection
// (opened once the catalogue is in), and draws the page.
import { createRoot } from "react-dom/client";
import { fetchCatalogue, fetchLighting } from "../core/api";
import { browserConnection } from "../core/connection";
import { CoreProvider } from "../core/context";
import { ErrorBoundary } from "../core/error-boundary";
import { RoomStore } from "../core/room-store";
import { PhoneApp } from "./PhoneApp";
import "./phone.css";

const connection = browserConnection();
const store = new RoomStore();
connection.subscribe(store.apply);
const catalogue = fetchCatalogue();
const lighting = fetchLighting();

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");
createRoot(root).render(
  <ErrorBoundary>
    <CoreProvider connection={connection} store={store}>
      <PhoneApp catalogue={catalogue} lighting={lighting} />
    </CoreProvider>
  </ErrorBoundary>,
);

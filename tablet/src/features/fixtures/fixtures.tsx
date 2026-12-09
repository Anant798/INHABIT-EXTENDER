// The room's running water: the shower and the basin tap on or off, and a flush. Unreal plays the baked water; the TV
// page makes the sound. Every screen's buttons show what the server says, so a change from any screen shows on all.
import { useCallback } from "react";
import { useConnection, useRoom, useRoomStore } from "../../core/context";

export interface Fixtures {
  water: boolean;
  tap: boolean;
  toggleShower: () => void;
  toggleTap: () => void;
  flush: () => void;
}

export function useFixtures(): Fixtures {
  const connection = useConnection();
  const store = useRoomStore();
  const { water, tap } = useRoom();
  // Each toggle asks for the opposite of what the server last said (nothing is sent while the link is down).
  const toggleShower = useCallback(
    () => void connection.send({ type: "water", on: !store.getState().water }),
    [connection, store],
  );
  const toggleTap = useCallback(
    () => void connection.send({ type: "tap", on: !store.getState().tap }),
    [connection, store],
  );
  const flush = useCallback(() => void connection.send({ type: "flush" }), [connection]);
  return { water, tap, toggleShower, toggleTap, flush };
}

/** The phone's pills, in its view card. */
export function FixturePills({ fixtures }: { fixtures: Fixtures }) {
  return (
    <>
      <button type="button" className="pill" id="shower" aria-pressed={fixtures.water} onClick={fixtures.toggleShower}>
        {fixtures.water ? "Shower: on" : "Shower: off"}
      </button>
      <button type="button" className="pill" id="tapRun" aria-pressed={fixtures.tap} onClick={fixtures.toggleTap}>
        {fixtures.tap ? "Tap: on" : "Tap: off"}
      </button>
      <button type="button" className="pill" id="flush" onClick={fixtures.flush}>
        Flush
      </button>
    </>
  );
}

/** The TV's buttons over the room (3D view only), left of head tracking; gold while running. */
export function FixtureButtons({ fixtures }: { fixtures: Fixtures }) {
  return (
    <div id="waterBtns" role="group" aria-label="Water">
      <button
        id="shower"
        type="button"
        aria-pressed={fixtures.water}
        title="Turn the shower on or off (W)"
        onClick={fixtures.toggleShower}
      >
        {fixtures.water ? "Shower on" : "Shower"}
      </button>
      <button
        id="tapRun"
        type="button"
        aria-pressed={fixtures.tap}
        title="Turn the basin tap on or off (T)"
        onClick={fixtures.toggleTap}
      >
        {fixtures.tap ? "Tap on" : "Tap"}
      </button>
      <button id="flush" type="button" title="Flush the commode (L)" onClick={fixtures.flush}>
        Flush
      </button>
    </div>
  );
}

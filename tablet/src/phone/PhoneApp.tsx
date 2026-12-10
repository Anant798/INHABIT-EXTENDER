// The phone page, put together from its features: the intro plays, then the voice bar stays at the top; below it the
// view card (look around, the water, the floor plan, the TV's view, upload) and the catalogue (the Mockups first; the shower head's card
// also aims it; the wall tiles' card has the Tile studio). A fitting opens in 3D; the floor plan opens full screen; when the session ends the microphone goes off.
import { useEffect, useRef, useState } from "react";
import { useConnection } from "../core/context";
import type { Catalogue, CatalogueOption, LightingSchedule, Mockups } from "../core/messages";
import { CatalogueCards, type Fitting } from "../features/catalogue";
import { FixturePills, ShowerAngle, useFixtures } from "../features/fixtures";
import { Intro, type Orientation } from "../features/intro";
import { DialLookControls, useDialLook, type Clock } from "../features/look";
import { PlanSheet, ScreenViewButton } from "../features/plan";
import { SessionOver } from "../features/session";
import { TileStudio, type Shrink } from "../features/tile";
import { ConnectionStatus } from "../features/status";
import { UploadButton } from "../features/upload";
import { FittingViewer, type InhabitModelScript } from "../features/viewer3d";
import { VoiceBar, type VoiceOptions } from "../features/voice";

export interface PhoneAppProps {
  /** The catalogue's request (made by the page's entry before anything else); the room's link opens once it's in. */
  catalogue: Promise<Catalogue>;
  /** The lighting schedule's request (the table under the lighting chips); without it, or if it fails, no table. */
  lighting?: Promise<LightingSchedule>;
  /** The ready-made designs' request (the Mockups card); without them, or if it fails, no card. */
  mockups?: Promise<Mockups>;
  /** For tests: stand-ins for the browser's clock, microphone and audio, the 3D viewer's script and the Tile studio's
   *  picture shrinking. */
  clock?: Clock;
  voice?: VoiceOptions;
  loadModel?: () => Promise<InhabitModelScript>;
  shrinkTile?: Shrink;
}

export function PhoneApp({
  catalogue: catalogueRequest,
  lighting: lightingRequest,
  mockups: mockupsRequest,
  clock,
  voice,
  loadModel,
  shrinkTile,
}: PhoneAppProps) {
  const connection = useConnection();
  const dial = useDialLook(clock);
  const fixtures = useFixtures();
  const [orientation] = useState<Orientation>(() =>
    matchMedia("(orientation: portrait)").matches ? "portrait" : "landscape",
  );
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [lighting, setLighting] = useState<LightingSchedule | null>(null);
  const [mockups, setMockups] = useState<Mockups | null>(null);
  const [viewing, setViewing] = useState<{ fitting: Fitting; option: CatalogueOption } | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const planHere = useRef<HTMLButtonElement>(null);

  // The cards need the catalogue before the room's state can tick anything, so the link opens after it.
  useEffect(() => {
    catalogueRequest.then(
      (c) => {
        setCatalogue(c);
        connection.start();
      },
      () => setUnreachable(true),
    );
  }, [catalogueRequest, connection]);

  // Extra detail on the lighting card: if it can't be had, the moods' chips still work (as before), so no message.
  useEffect(() => {
    lightingRequest?.then(setLighting, () => setLighting(null));
  }, [lightingRequest]);

  // The same for the ready-made designs: without them (an older server) there's no Mockups card, and no message.
  useEffect(() => {
    mockupsRequest?.then(setMockups, () => setMockups(null));
  }, [mockupsRequest]);

  return (
    <>
      <Intro orientation={orientation} label="inhabit intro: see it change, confirm, feel the design come to life" />
      <header>
        <img src="/assets/logo.svg" alt="inhabit" />
        <ConnectionStatus unreachable={unreachable} />
      </header>
      <VoiceBar {...voice} />
      <main id="panels">
        <section className="card" aria-labelledby="viewTitle">
          <h2 id="viewTitle">View</h2>
          <DialLookControls dial={dial} />
          <div className="viewBtns">
            <FixturePills fixtures={fixtures} />
            <button type="button" className="pill" id="centre" onClick={dial.centre}>
              Centre the view
            </button>
            <button type="button" className="pill" id="planHere" ref={planHere} onClick={() => setPlanOpen(true)}>
              Floor plan here
            </button>
            <ScreenViewButton />
            <UploadButton id="upload" className="pill" />
          </div>
        </section>
        {catalogue && (
          <CatalogueCards
            catalogue={catalogue}
            onOpen={(fitting, option) => setViewing({ fitting, option })}
            extras={{
              showerhead: <ShowerAngle timers={clock} />,
              walltile: <TileStudio timers={clock} shrink={shrinkTile} />,
            }}
            lighting={lighting}
            mockups={mockups}
          />
        )}
      </main>
      <footer>Feel the Design come to Life.</footer>
      {catalogue && viewing && (
        <FittingViewer
          key={`${viewing.fitting.key}-${viewing.option.value}`}
          catalogue={catalogue}
          fitting={viewing.fitting}
          option={viewing.option}
          load={loadModel}
          onClose={() => setViewing(null)}
        />
      )}
      <PlanSheet
        open={planOpen}
        catalogue={catalogue}
        yaw={dial.look.yaw}
        onClose={() => {
          setPlanOpen(false);
          planHere.current?.focus();
        }}
      />
      <SessionOver />
    </>
  );
}

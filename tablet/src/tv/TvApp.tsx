// The showroom TV / PC page, put together from its features: the intro plays, then the live room fills the
// screen; buttons over it (full screen, plan or 3D, head tracking, the water, end session) fade when the mouse rests.
// The water's sounds play here, from the room's speakers.
import { useEffect, useRef, useState } from "react";
import { useRoom } from "../core/context";
import { FixtureButtons, useFixtures, useWaterSounds, type MakeWaterSounds } from "../features/fixtures";
import { HeadTrackButton, useHeadTracking, type StartCamera } from "../features/headtrack";
import { Intro } from "../features/intro";
import { Lookpad, useLook } from "../features/look";
import { PlanView, ViewToggle, useToggleView, type PlanController } from "../features/plan";
import { FullscreenButton, useFullscreen, useIdle } from "../features/screen";
import { ConfirmEnd, EndSessionButton, SessionEnded } from "../features/session";
import { RoomStream } from "../features/stream";
import { UploadButton, uploadOpen } from "../features/upload";
import { onTvKey, type TvKeyActions } from "./keys";

/** `startCamera` and `waterSounds` are for tests: stand-ins for this screen's real camera and Web Audio. */
export function TvApp({ startCamera, waterSounds }: { startCamera?: StartCamera; waterSounds?: MakeWaterSounds }) {
  const { view } = useRoom();
  const idle = useIdle();
  const fullscreen = useFullscreen();
  const look = useLook();
  const toggleView = useToggleView();
  const head = useHeadTracking(startCamera);
  const fixtures = useFixtures();
  useWaterSounds(waterSounds);
  const [confirming, setConfirming] = useState(false);
  const endButton = useRef<HTMLButtonElement>(null);
  const plan = useRef<PlanController | null>(null);

  // One keydown listener for the page; it reads the latest state through a ref.
  const keys = useRef<TvKeyActions | null>(null);
  useEffect(() => {
    keys.current = {
      uploadOpen,
      confirming,
      closeConfirm: () => setConfirming(false),
      toggleFullscreen: fullscreen.toggle,
      toggleView,
      toggleHead: () => void head.toggle(),
      toggleShower: fixtures.toggleShower,
      toggleTap: fixtures.toggleTap,
      flush: fixtures.flush,
      mode: view,
      plan: plan.current,
      move: (dYaw, dPitch) => look.move(dYaw, dPitch),
      home: () => look.home(),
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keys.current) onTvKey(e, keys.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={["tv", idle && "idle", view === "plan" && "planview"].filter(Boolean).join(" ")}>
      <RoomStream />
      <Lookpad look={look} onDoubleClick={fullscreen.toggle} />
      <FullscreenButton on={fullscreen.on} onToggle={fullscreen.toggle} />
      <ViewToggle mode={view} onToggle={toggleView} />
      <HeadTrackButton on={head.on} error={head.error} onToggle={() => void head.toggle()} />
      <FixtureButtons fixtures={fixtures} />
      <EndSessionButton ref={endButton} onClick={() => setConfirming(true)} />
      <PlanView controllerRef={plan}>
        <UploadButton className="plan-upload" title="Rebuild the room from a floor plan PDF" />
      </PlanView>
      <ConfirmEnd
        open={confirming}
        onClose={(focusButton) => {
          setConfirming(false);
          if (focusButton) endButton.current?.focus();
        }}
      />
      <SessionEnded />
      <Intro orientation="landscape" />
    </div>
  );
}

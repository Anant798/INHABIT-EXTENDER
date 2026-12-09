// The intro video: the landscape cut on the TV, the vertical one on a phone held upright. It tries to play with sound;
// browsers may block sound until the first tap or click: then it plays muted with a "Sound on" button, and any tap,
// click or key turns the sound on. (The launcher's Edge window allows sound outright.) It fades out when it ends,
// fails or is skipped; with reduced motion asked for, it never shows.
import { useEffect, useRef, useState } from "react";

const VIDEOS = { landscape: "/assets/intro-landscape.mp4", portrait: "/assets/intro-vertical.mp4" } as const;
/** The fade (.8 s in the CSS) is nearly over when the intro is taken away. */
export const FADE_MS = 700;

export type Orientation = keyof typeof VIDEOS;

/** `label` is the video's accessible name (each page kept its own). */
export function Intro({ orientation, label = "inhabit intro" }: { orientation: Orientation; label?: string }) {
  const [skipped] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [gone, setGone] = useState(false);
  const [removed, setRemoved] = useState(skipped);
  const [soundButton, setSoundButton] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const actions = useRef({ hide: () => {}, unmute: () => {} });

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let hidden = false;
    let timer: number | undefined;
    const hide = () => {
      if (hidden) return;
      hidden = true;
      setGone(true);
      v.pause();
      timer = window.setTimeout(() => setRemoved(true), FADE_MS);
    };
    const unmute = () => {
      v.muted = false;
      setSoundButton(false);
      v.play().catch(() => {});
    };
    const onKey = () => {
      if (v.muted) unmute();
    };
    actions.current = { hide, unmute };
    v.addEventListener("ended", hide);
    v.addEventListener("error", hide);
    window.addEventListener("keydown", onKey, { once: true });
    v.muted = false;
    v.play().catch(() => {
      v.muted = true; // sound blocked until a tap, click or key
      setSoundButton(true);
      v.play().catch(hide);
    });
    return () => {
      v.removeEventListener("ended", hide);
      v.removeEventListener("error", hide);
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, []);

  if (removed) return null;
  return (
    <div
      id="intro"
      className={gone ? "gone" : undefined}
      data-orientation={orientation}
      onPointerDown={(e) => {
        if (video.current?.muted && (e.target as Element).id !== "skip") actions.current.unmute();
      }}
    >
      <video ref={video} playsInline aria-label={label} src={VIDEOS[orientation]} />
      <button
        id="sound"
        type="button"
        hidden={!soundButton}
        onClick={(e) => {
          e.stopPropagation();
          actions.current.unmute();
        }}
      >
        🔊 Sound on
      </button>
      <button id="skip" type="button" onClick={() => actions.current.hide()}>
        Skip
      </button>
    </div>
  );
}

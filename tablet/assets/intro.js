// Intro video for the phone page and the PC display: the vertical cut on portrait screens (phones),
// the horizontal one otherwise. It tries to play with sound; browsers block sound until the
// first tap (phones always do), so then it plays muted, shows "Tap for sound", and any tap unmutes.
// Fires "intro-done" on document when it ends or is skipped.
(() => {
  const intro = document.getElementById("intro");
  if (!intro) return;
  const video = intro.querySelector("video");
  const soundBtn = document.getElementById("sound");
  const done = () => document.dispatchEvent(new Event("intro-done"));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { intro.remove(); return done(); }

  const portrait = matchMedia("(orientation: portrait)").matches;
  video.src = portrait ? "/assets/intro-vertical.mp4" : "/assets/intro.mp4";
  const hasSound = portrait; // shortcut: the horizontal intro has no sound track; flip this when it gets one

  let gone = false;
  const hide = () => {
    if (gone) return;
    gone = true;
    intro.classList.add("gone");
    video.pause();
    setTimeout(() => intro.remove(), 700);
    done();
  };
  video.addEventListener("ended", hide);
  video.addEventListener("error", hide);
  document.getElementById("skip").addEventListener("click", hide);

  const unmute = () => { video.muted = false; soundBtn.hidden = true; video.play().catch(() => {}); };
  soundBtn.addEventListener("click", (e) => { e.stopPropagation(); unmute(); });
  intro.addEventListener("pointerdown", (e) => { if (hasSound && video.muted && e.target.id !== "skip") unmute(); });

  video.muted = !hasSound;
  video.play().catch(() => {
    video.muted = true; // sound blocked until a tap
    soundBtn.hidden = !hasSound;
    video.play().catch(hide);
  });
})();

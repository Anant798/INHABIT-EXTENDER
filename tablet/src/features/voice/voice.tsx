// The voice bar at the top of the phone: the always-on microphone's button and state, a box to type a request, and
// the caption (what was heard, the reply) that every screen shows after a spoken request. Replies are spoken back.
// When the session ends the microphone goes fully off.
import { useEffect, useState } from "react";
import { postVoice } from "../../core/api";
import { useConnection } from "../../core/context";
import { useSessionEnded } from "../session";
import { Microphone, browserMicDeps, type MicDeps, type MicState } from "./microphone";
import { ReplyPlayer } from "./reply-player";

/** Which phone is talking (an open question waits for its answer from the same phone). */
export function newSession(): string {
  return "tablet-" + Math.random().toString(36).slice(2, 8);
}

export interface VoiceOptions {
  /** For tests: the browser's microphone and audio stand-ins, and a fixed session. */
  micDeps?: MicDeps;
  createAudio?: (src: string) => HTMLAudioElement;
  session?: string;
}

export function VoiceBar({ micDeps, createAudio, session: fixedSession }: VoiceOptions) {
  const connection = useConnection();
  const [session] = useState(() => fixedSession ?? newSession());
  const [mic, setMic] = useState<{ state: MicState; text: string | null }>({ state: "off", text: null });
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [typed, setTyped] = useState("");

  const [voice] = useState(() => {
    const showCaption = (transcript: string, said: string) => {
      setHeard(transcript ? `Heard: “${transcript}”` : "");
      setReply(said);
    };
    let player: ReplyPlayer | null = null;
    /** `ambient`: heard by the mic by itself; its errors aren't shown (it may not have been meant for the system). */
    const ask = async (body: string | Blob, type: string, ambient: boolean, direct = false) => {
      if (!ambient) setReply("…");
      try {
        const answer = await postVoice(body, type, session, ambient, direct);
        if (!answer.ok) {
          if (!ambient) setReply("Voice error: " + (answer.error || answer.status));
          return;
        }
        if ("ignored" in answer.reply) return; // people talking to each other
        showCaption(answer.reply.transcript, answer.reply.reply);
        player?.play(answer.reply.audio);
      } catch {
        if (!ambient) setReply("Couldn't reach the control server.");
      }
    };
    const microphone = new Microphone(
      micDeps ?? browserMicDeps(),
      (state, text) => setMic({ state, text }),
      (wav, direct) => ask(wav, "audio/wav", true, direct),
    );
    player = new ReplyPlayer(microphone, createAudio);
    return { microphone, player, ask, showCaption };
  });

  // Every screen shows what was said.
  useEffect(
    () =>
      connection.subscribe((msg) => {
        if (msg.type === "voice") voice.showCaption(msg.transcript, msg.reply);
      }),
    [connection, voice],
  );

  // The mic is asked for as soon as the page opens; a tap or coming back to the page wakes it.
  useEffect(() => {
    void voice.microphone.start();
    const tapped = () => voice.microphone.tapped();
    const visible = () => {
      if (document.visibilityState === "visible") void voice.microphone.resume();
    };
    document.addEventListener("pointerdown", tapped);
    document.addEventListener("visibilitychange", visible);
    return () => {
      document.removeEventListener("pointerdown", tapped);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [voice]);

  useSessionEnded(() => {
    voice.microphone.stop();
    voice.player.pause();
  });

  return (
    <div id="voice">
      <div className="voice-row">
        <button
          type="button"
          id="mic"
          className={mic.state}
          aria-live="polite"
          title={mic.text ?? undefined}
          onClick={() => void voice.microphone.tap()}
        >
          {mic.text ?? "Turn on microphone"}
        </button>
        <form
          id="typeForm"
          onSubmit={(e) => {
            e.preventDefault();
            const text = typed.trim();
            if (!text) return;
            setTyped("");
            void voice.ask(JSON.stringify({ text, session }), "application/json", false);
          }}
        >
          <input
            id="typed"
            type="text"
            placeholder="Say it, or type: brass tap"
            aria-label="Type a request"
            autoComplete="off"
            enterKeyHint="send"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </form>
      </div>
      <div id="heard" aria-live="polite">
        {heard}
      </div>
      <div id="reply" aria-live="polite">
        {reply}
      </div>
    </div>
  );
}

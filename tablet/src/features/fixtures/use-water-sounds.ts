// The TV page's water sounds, following the room: the shower and the tap as the server says, a flush each time one
// comes, the shower's sound changing with its head. The sounds are made the first time something is heard.
import { useCallback, useEffect, useRef } from "react";
import { useRoom } from "../../core/context";
import { createWaterSounds, type WaterSounds } from "./water-sounds";

/** Makes the sounds, the shower tuned to a head; tests pass a stand-in (the page uses the browser's Web Audio). */
export type MakeWaterSounds = (head: string | undefined) => WaterSounds;

const webAudio: MakeWaterSounds = (head) => createWaterSounds(new AudioContext(), head);

export function useWaterSounds(make: MakeWaterSounds = webAudio): void {
  const { water, tap, flushSeq, choices } = useRoom();
  const head = choices.showerhead;
  const sounds = useRef<WaterSounds | null>(null);
  const headNow = useRef(head);
  const heard = useCallback(() => (sounds.current ??= make(headNow.current)), [make]);

  // First, so a head chosen in the same change as the shower going on is the one heard.
  useEffect(() => {
    headNow.current = head;
    sounds.current?.showerHead(head);
  }, [head]);
  useEffect(() => {
    if (water || sounds.current) heard().shower(water);
  }, [water, heard]);
  useEffect(() => {
    if (tap || sounds.current) heard().tap(tap);
  }, [tap, heard]);
  useEffect(() => {
    if (flushSeq > 0) heard().flush();
  }, [flushSeq, heard]);
}

// "Upload floor plan": the plain upload card both pages share (/assets/upload.js) reads the plan through the
// server, asks for the ceiling height, then {"type":"room"} goes out and every screen and the 3D room take the new
// size.
import { useConnection, useRoomStore } from "../../core/context";
import type { RoomSize } from "../../core/messages";

interface InhabitUploadScript {
  open(opts: { base: string; current: RoomSize | null; send(room: RoomSize | null): void }): void;
  close(): void;
}

declare global {
  interface Window {
    InhabitUpload?: InhabitUploadScript;
  }
}

/** Whether the upload card is open (the page's keys leave typing in it alone). */
export function uploadOpen(): boolean {
  return document.querySelector(".inhabit-upload") !== null;
}

/** Each page places and styles it its own way (`id`, `className`, `title`). */
export function UploadButton({ id, className, title }: { id?: string; className?: string; title?: string }) {
  const connection = useConnection();
  const store = useRoomStore();
  return (
    <button
      type="button"
      id={id}
      className={className}
      title={title}
      onClick={() => {
        if (!window.InhabitUpload) throw new Error("/assets/upload.js isn't loaded");
        window.InhabitUpload.open({
          base: "",
          current: store.getState().room,
          send: (room) => connection.send({ type: "room", room }),
        });
      }}
    >
      Upload floor plan
    </button>
  );
}

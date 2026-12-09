// The phone's connection badge: connecting…, Connected (a green dot), Reconnecting… after the link drops, or that the
// server can't be reached at all (the catalogue didn't load).
import { useEffect, useState } from "react";
import { useConnection } from "../../core/context";

export function ConnectionStatus({ unreachable }: { unreachable: boolean }) {
  const connection = useConnection();
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => connection.onStatus(setOpen), [connection]);
  const text = unreachable
    ? "Can't reach the control server"
    : open === null
      ? "connecting…"
      : open
        ? "Connected"
        : "Reconnecting…";
  return (
    <div id="status" className={open && !unreachable ? "connected" : undefined}>
      {text}
    </div>
  );
}

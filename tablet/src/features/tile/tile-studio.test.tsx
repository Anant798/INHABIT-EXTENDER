import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoreProvider } from "../../core/context";
import type { ServerMessage, TileMessage } from "../../core/messages";
import { openCore } from "../../test/fakes";
import { HINT, KEPT, SEND_AFTER_MS, TileStudio, onWalls, type Shrink, type Timers } from ".";

const ON: TileMessage = {
  type: "tile",
  on: true,
  v: 2,
  w: 300,
  h: 150,
  grout: 2,
  groutColor: "#112233",
  roughness: 0.8,
  luster: 0.25,
  brightness: 1.5,
  image: "/tile-image",
};
const OFF: TileMessage = { type: "tile", on: false, image: "/tile-image" };

/** Timers a test runs by hand: `run()` fires what's waiting. */
function testTimers() {
  const waiting = new Map<number, () => void>();
  let id = 0;
  const timers: Timers = {
    setTimeout: (fn, ms) => {
      expect(ms).toBe(SEND_AFTER_MS);
      waiting.set(++id, fn);
      return id;
    },
    clearTimeout: (t) => waiting.delete(t as number),
  };
  const run = () => {
    for (const [k, fn] of [...waiting]) {
      waiting.delete(k);
      fn();
    }
  };
  return { timers, run, count: () => waiting.size };
}

let upload: () => Response;
let fetch: ReturnType<typeof vi.fn>;
let revoke: ReturnType<typeof vi.fn>;
beforeEach(() => {
  upload = () => new Response(JSON.stringify({ v: 1 }));
  fetch = vi.fn((url: string) => {
    if (url === "/tile-image") return Promise.resolve(upload());
    throw new Error(`unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetch);
  revoke = vi.fn();
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:tile", revokeObjectURL: revoke }));
});

function renderStudio(shrink?: Shrink) {
  const core = openCore();
  const t = testTimers();
  const picture = new Blob(["jpeg"], { type: "image/jpeg" });
  const shrinkFn: Shrink = shrink ?? (() => Promise.resolve({ picture, width: 4000, height: 2000 }));
  const view = render(
    <CoreProvider connection={core.connection} store={core.store}>
      <TileStudio timers={t.timers} shrink={shrinkFn} />
    </CoreProvider>,
  );
  const sent = () => core.socket().sent;
  const receive = (m: ServerMessage) => act(() => core.socket().receive(m));
  const status = () => view.container.querySelector(".note")!.textContent;
  const field = (name: string) =>
    screen.getByLabelText<HTMLInputElement>(new RegExp(`^${name}`), { selector: "input" });
  const file = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const pick = async () => {
    act(() => {
      fireEvent.change(file, { target: { files: [new File(["x"], "marble.jpg", { type: "image/jpeg" })] } });
    });
    await act(() => new Promise((done) => setTimeout(done, 0))); // the shrink, the upload and its answer
  };
  return { ...t, ...view, sent, receive, status, field, pick, picture };
}

describe("TileStudio", () => {
  it("onWalls: the size, and the grout when there is some", () => {
    expect(onWalls(ON)).toBe("Your tile is on the walls: 300 × 150 mm, 2 mm grout.");
    expect(onWalls({ ...ON, grout: 0 })).toBe("Your tile is on the walls: 300 × 150 mm.");
  });

  it("before a picture: changes aren't sent, and Put on the walls asks for one", () => {
    const { sent, status, field, count, container } = renderStudio();
    expect(status()).toBe(HINT);
    fireEvent.change(field("Tile width"), { target: { value: "300" } });
    expect(count()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Put on the walls" }));
    expect(status()).toBe("Pick a picture first.");
    expect(sent()).toEqual([]);
    expect(container.querySelector(".pick img")).toBeNull();
  });

  it("a picture: shrunk, uploaded, previewed, the height from its shape, then put on the walls", async () => {
    const { sent, pick, picture, container, field } = renderStudio();
    await pick();
    expect(fetch).toHaveBeenCalledWith("/tile-image", {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: picture,
    });
    expect(field("Tile height").value).toBe("300"); // 600 mm wide, a 2:1 picture
    expect(container.querySelector(".pick img")!.getAttribute("src")).toBe("blob:tile");
    expect(container.querySelector(".pick span")!.textContent).toBe("marble.jpg");
    expect(sent()).toEqual([
      {
        type: "tile",
        on: true,
        w: 600,
        h: 300,
        grout: 0,
        groutColor: "#999999",
        roughness: 0.3,
        luster: 0,
        brightness: 1,
      },
    ]);
  });

  it("then every change is sent a moment after the last one; the readouts follow at once", async () => {
    const { sent, pick, field, run, count, container } = renderStudio();
    await pick();
    sent().length = 0;
    fireEvent.change(field("Grout width"), { target: { value: "2.5" } });
    fireEvent.change(field("Roughness"), { target: { value: "0.8" } });
    fireEvent.change(field("Luster"), { target: { value: "0.5" } });
    fireEvent.change(field("Brightness"), { target: { value: "1.4" } });
    fireEvent.change(field("Grout colour"), { target: { value: "#a0b0c0" } });
    expect(count()).toBe(1);
    expect([...container.querySelectorAll("output")].map((o) => o.textContent)).toEqual([
      "2.5 mm",
      "0.80",
      "0.50",
      "1.40",
    ]);
    expect(sent()).toEqual([]);
    run();
    expect(sent()).toEqual([
      {
        type: "tile",
        on: true,
        w: 600,
        h: 300,
        grout: 2.5,
        groutColor: "#a0b0c0",
        roughness: 0.8,
        luster: 0.5,
        brightness: 1.4,
      },
    ]);
  });

  it("a refused picture or one that can't be read: says why, nothing sent", async () => {
    upload = () =>
      new Response(
        JSON.stringify({ message: "That file isn't a PNG or JPEG picture.", code: "UNSUPPORTED_TYPE", details: [] }),
        {
          status: 415,
        },
      );
    const a = renderStudio();
    await a.pick();
    expect(a.status()).toBe("Couldn't use that picture: That file isn't a PNG or JPEG picture.");
    expect(a.sent()).toEqual([]);
    a.unmount();
    const b = renderStudio(() => Promise.reject(new Error("The source image cannot be decoded.")));
    await b.pick();
    expect(b.status()).toBe("Couldn't use that picture: The source image cannot be decoded.");
    expect(b.sent()).toEqual([]);
  });

  it("follows the server: another phone's tile shows with the server's picture; off keeps it ready; back to the catalogue tile", () => {
    const { receive, status, field, container, sent } = renderStudio();
    receive(ON);
    expect(status()).toBe("Your tile is on the walls: 300 × 150 mm, 2 mm grout.");
    expect([field("Tile width").value, field("Tile height").value, field("Grout colour").value]).toEqual([
      "300",
      "150",
      "#112233",
    ]);
    expect(container.querySelector(".pick img")!.getAttribute("src")).toBe("/tile-image?v=2");
    receive(OFF);
    expect(status()).toBe(KEPT);
    fireEvent.click(screen.getByRole("button", { name: "Put on the walls" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to the catalogue tile" }));
    expect(sent()).toEqual([
      {
        type: "tile",
        on: true,
        w: 300,
        h: 150,
        grout: 2,
        groutColor: "#112233",
        roughness: 0.8,
        luster: 0.25,
        brightness: 1.5,
      },
      { type: "tile", on: false },
    ]);
  });

  it("the end of a session: the picture is forgotten and the studio starts afresh", async () => {
    const { pick, receive, status, field, container, sent } = renderStudio();
    await pick();
    receive({ ...ON, v: 1 });
    receive(OFF);
    receive({ type: "session-ended" });
    expect(status()).toBe(HINT);
    expect(container.querySelector(".pick img")).toBeNull();
    expect(container.querySelector(".pick span")!.textContent).toBe("Choose a picture of one tile (PNG or JPEG)");
    expect(field("Tile width").value).toBe("600");
    sent().length = 0;
    fireEvent.click(screen.getByRole("button", { name: "Put on the walls" }));
    expect(sent()).toEqual([]);
    expect(revoke).toHaveBeenCalledWith("blob:tile");
  });
});

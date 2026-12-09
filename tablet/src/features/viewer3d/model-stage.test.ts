import { describe, expect, it, vi } from "vitest";
import { fakeModelScript } from "../../test/fakes";
import { FRONT, ModelStage, modelUrl } from ".";

describe("ModelStage", () => {
  const el = document.createElement("div");

  it("shows the model facing as in the room; a new finish only repaints it; a new model replaces it", async () => {
    const fake = fakeModelScript();
    const loading = vi.fn();
    const stage = new ModelStage(el, fake.load, loading);
    await stage.show("commode", "B", "Chrome");
    expect(fake.shown[0]).toMatchObject({
      url: modelUrl("commode", "B"),
      finish: "Chrome",
      opts: { ceramic: true, front: FRONT.commode, below: false, lid: "Chrome" },
    });
    await stage.show("commode", "B", "Brass");
    expect(fake.shown).toHaveLength(1);
    expect(fake.shown[0].view.finish).toHaveBeenCalledWith("Brass", "Brass");
    await stage.show("commode", "B", "Brass", "Black"); // a separate lid in its own colour
    expect(fake.shown[0].view.finish).toHaveBeenLastCalledWith("Brass", "Black");
    await stage.show("showerhead", "A", "Brass");
    expect(fake.shown[0].view.dispose).toHaveBeenCalled();
    expect(fake.shown[1].opts).toEqual({ ceramic: false, front: 0, below: true, lid: "Brass" });
    await Promise.resolve();
    expect(loading.mock.calls.map((c) => c[0] as boolean)).toEqual([true, false, true, false]);
    expect(stage.turn(15)).toBe(true);
    expect(fake.shown[1].view.turn).toHaveBeenCalledWith(15);
    stage.close();
    expect(fake.shown[1].view.dispose).toHaveBeenCalled();
    expect(stage.turn(15)).toBe(false);
  });

  it("closed or changed while the script loads: nothing old is shown; the same model twice is made once", async () => {
    const fake = fakeModelScript();
    // One load for every call, as loadModelScript() shares it.
    let release = () => {};
    const loaded = new Promise<typeof fake.script>((r) => (release = () => r(fake.script)));
    const slow = () => loaded;
    const stage = new ModelStage(el, slow, () => {});
    const first = stage.show("tap", "A", "Chrome");
    const second = stage.show("tap", "B", "Chrome");
    const third = stage.show("tap", "B", "Brass");
    release();
    await Promise.all([first, second, third]);
    expect(fake.shown.map((s) => [s.url, s.finish])).toEqual([[modelUrl("tap", "B"), "Brass"]]);
    expect(fake.shown[0].view.finish).toHaveBeenCalledWith("Brass", "Brass");

    let releaseAgain = () => {};
    const again = new Promise<typeof fake.script>((r) => (releaseAgain = () => r(fake.script)));
    const closing = new ModelStage(
      el,
      () => again,
      () => {},
    );
    const shown = closing.show("tap", "C", "Chrome");
    closing.close();
    releaseAgain();
    await shown;
    expect(fake.shown).toHaveLength(1);
  });

  it("the script doesn't load: the spinner stops, nothing is shown", async () => {
    const loading = vi.fn();
    const stage = new ModelStage(el, () => Promise.reject(new Error("offline")), loading);
    await stage.show("tap", "A", "Chrome");
    expect(loading.mock.calls).toEqual([[true], [false]]);
    expect(stage.turn(15)).toBe(false);
  });
});

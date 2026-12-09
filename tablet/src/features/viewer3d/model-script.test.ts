import { describe, expect, it, vi } from "vitest";

// A fresh copy of the module for each test: it loads the script once and remembers how that went.
const fresh = async () => {
  vi.resetModules();
  return import("./model-script");
};

describe("loadModelScript", () => {
  it("adds /assets/model3d.js once, the first time it's asked for, and hands back InhabitModel", async () => {
    const { loadModelScript, MODEL_SCRIPT } = await fresh();
    const first = loadModelScript();
    const again = loadModelScript();
    const scripts = document.head.querySelectorAll<HTMLScriptElement>(`script[src="${MODEL_SCRIPT}"]`);
    expect(scripts).toHaveLength(1);
    const model = { show: vi.fn() };
    window.InhabitModel = model;
    scripts[0].onload?.(new Event("load"));
    await expect(first).resolves.toBe(model);
    expect(again).toBe(first);
    scripts[0].remove();
    delete window.InhabitModel;
  });

  it("a script that doesn't load, or doesn't set InhabitModel, stays failed", async () => {
    const { loadModelScript, MODEL_SCRIPT } = await fresh();
    const failed = loadModelScript();
    const script = document.head.querySelector<HTMLScriptElement>(`script[src="${MODEL_SCRIPT}"]`)!;
    script.onerror?.(new Event("error"));
    await expect(failed).rejects.toThrow("didn't load");
    await expect(loadModelScript()).rejects.toThrow("didn't load");
    script.remove();

    const empty = (await fresh()).loadModelScript();
    const s2 = document.head.querySelector<HTMLScriptElement>(`script[src="${MODEL_SCRIPT}"]`)!;
    s2.onload?.(new Event("load"));
    await expect(empty).rejects.toThrow("no InhabitModel");
    s2.remove();
  });
});

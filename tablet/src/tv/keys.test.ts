import { describe, expect, it, vi } from "vitest";
import { onTvKey, type TvKey, type TvKeyActions } from "./keys";

function setup(over: Partial<Pick<TvKeyActions, "uploadOpen" | "confirming" | "mode">> = {}) {
  const plan = {
    reset: vi.fn(),
    deselect: vi.fn(),
    rotate: vi.fn(),
    selected: vi.fn<() => string | null>(() => "tap"),
    nudge: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
  };
  const fns = {
    closeConfirm: vi.fn(),
    toggleFullscreen: vi.fn(),
    toggleView: vi.fn(),
    toggleHead: vi.fn(),
    toggleShower: vi.fn(),
    toggleTap: vi.fn(),
    flush: vi.fn(),
    move: vi.fn(),
    home: vi.fn(),
  };
  const a: TvKeyActions = { uploadOpen: () => false, confirming: false, mode: "3d", plan, ...fns, ...over };
  return { a, plan, ...fns };
}

function key(k: string, mods: Partial<Omit<TvKey, "preventDefault">> = {}) {
  return { key: k, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: vi.fn(), ...mods };
}

describe("onTvKey", () => {
  it("in 3D: F, P, H, W, T, L, the arrows and Home", () => {
    const m = setup();
    for (const k of ["f", "F", "p", "P", "h", "H"]) onTvKey(key(k), m.a);
    expect([m.toggleFullscreen, m.toggleView, m.toggleHead].map((f) => f.mock.calls.length)).toEqual([2, 2, 2]);
    for (const k of ["w", "W", "t", "T", "l", "L"]) onTvKey(key(k), m.a);
    expect([m.toggleShower, m.toggleTap, m.flush].map((f) => f.mock.calls.length)).toEqual([2, 2, 2]);
    const left = key("ArrowLeft");
    onTvKey(left, m.a);
    onTvKey(key("ArrowUp"), m.a);
    onTvKey(key("Home"), m.a);
    expect(m.move.mock.calls).toEqual([
      [-10, 0],
      [0, 5],
    ]);
    expect(left.preventDefault).toHaveBeenCalled();
    expect(m.home).toHaveBeenCalledOnce();
    onTvKey(key("x"), m.a);
    onTvKey(key("constructor"), m.a);
    expect(m.move).toHaveBeenCalledTimes(2);
  });

  it("on the plan: nudges (Shift: 500 mm), turns, deselects, undo and redo; no look-around, H or water", () => {
    const m = setup({ mode: "plan" });
    onTvKey(key("ArrowLeft"), m.a);
    onTvKey(key("ArrowUp", { shiftKey: true }), m.a);
    expect(m.plan.nudge.mock.calls).toEqual([
      [-50, 0],
      [0, 500],
    ]);
    onTvKey(key("r"), m.a);
    onTvKey(key("Escape"), m.a);
    onTvKey(key("z", { ctrlKey: true }), m.a);
    onTvKey(key("Z", { metaKey: true, shiftKey: true }), m.a);
    onTvKey(key("y", { ctrlKey: true }), m.a);
    onTvKey(key("r", { ctrlKey: true }), m.a);
    onTvKey(key("h"), m.a);
    for (const k of ["w", "t", "l"]) onTvKey(key(k), m.a);
    onTvKey(key("Home"), m.a);
    expect(m.plan.rotate).toHaveBeenCalledOnce();
    expect(m.plan.deselect).toHaveBeenCalledOnce();
    expect(m.plan.undo).toHaveBeenCalledOnce();
    expect(m.plan.redo).toHaveBeenCalledTimes(2);
    expect([m.toggleHead, m.move, m.home].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
    expect([m.toggleShower, m.toggleTap, m.flush].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  });

  it("on the plan, the arrows do nothing with nothing selected", () => {
    const m = setup({ mode: "plan" });
    m.plan.selected.mockReturnValue(null);
    const e = key("ArrowRight");
    onTvKey(e, m.a);
    expect(m.plan.nudge).not.toHaveBeenCalled();
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it("while ending a session only Esc counts; while uploading nothing does", () => {
    const confirming = setup({ confirming: true });
    onTvKey(key("f"), confirming.a);
    onTvKey(key("Escape"), confirming.a);
    expect(confirming.toggleFullscreen).not.toHaveBeenCalled();
    expect(confirming.closeConfirm).toHaveBeenCalledOnce();
    const uploading = setup({ uploadOpen: () => true });
    onTvKey(key("f"), uploading.a);
    onTvKey(key("ArrowLeft"), uploading.a);
    expect([uploading.toggleFullscreen, uploading.move].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });
});

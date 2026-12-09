// 2D floor plan, drawn from /assets/plan.json and the room's current configuration with the maths in
// plan-core.js (load it first). Nothing here is a hand-placed coordinate: every outline, dimension, clearance
// and area is computed.
//   InhabitPlan.render(svg, side, plan, config, catalogue[, assets[, layout]])  assets: URL prefix for images;
//     layout: 2D-only position offsets (see prepare). InhabitPlan.interact(svg, { send }) adds drag to move.
// Units: 1 SVG unit = 1 mm. Plan origin: inside south-west corner of the room, x east, y north (drawn up).
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const CHAIN_KINDS = new Set(["builtin", "wallitem", "shower"]); // what the wall dimension chains measure
  const { TOUCH, DIRS, OPP, CAMERA, num, inside, sweep, raster, along, ownOf, camPlace, prepare, frontClear, place, withOff, resize, doorLayout, moves3d } = window.InhabitPlanCore;

  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const Y = (y) => -y; // plan y (north up) -> SVG y (down)
  const pts = (poly) => poly.map(([x, y]) => `${x},${Y(y)}`).join(" ");
  const ftin = (mm) => {
    let inch = Math.round(mm / 25.4), f = Math.floor(inch / 12);
    return `${f}'-${inch - f * 12}"`;
  };

  function dim(g, a, b, off, text, cls = "dim", atStart = false) {
    // a, b: plan points; off: [dx, dy] offset of the dimension line from them (plan mm).
    const [ax, ay] = [a[0] + off[0], a[1] + off[1]], [bx, by] = [b[0] + off[0], b[1] + off[1]];
    const grp = el("g", { class: cls }, g);
    if (off[0] || off[1]) {
      const n = Math.hypot(...off), ux = off[0] / n, uy = off[1] / n;
      el("line", { x1: a[0] + ux * 40, y1: Y(a[1] + uy * 40), x2: ax + ux * 60, y2: Y(ay + uy * 60), class: "ext" }, grp);
      el("line", { x1: b[0] + ux * 40, y1: Y(b[1] + uy * 40), x2: bx + ux * 60, y2: Y(by + uy * 60), class: "ext" }, grp);
    }
    el("line", { x1: ax, y1: Y(ay), x2: bx, y2: Y(by) }, grp);
    for (const [x, y] of [[ax, ay], [bx, by]]) el("line", { x1: x - 28, y1: Y(y - 28), x2: x + 28, y2: Y(y + 28), class: "tick" }, grp);
    // Text sits on the line's upper (or, vertical, left) side, reading along it; a short dimension's text
    // starts past its end so it doesn't sit on the ticks.
    const vertical = Math.abs(bx - ax) < Math.abs(by - ay), len = Math.hypot(bx - ax, by - ay);
    const short = len < 300;
    const outward = off[0] || off[1]; // a chain: a short one's text moves further out, clear of its neighbours
    let [px, py] = short && !outward ? (vertical ? [ax, Math.max(ay, by) + 50] : [Math.max(ax, bx) + 50, ay]) : [(ax + bx) / 2, (ay + by) / 2];
    if (short && outward) {
      const n = Math.hypot(...off);
      [px, py] = [px + (off[0] / n) * 110, py + (off[1] / n) * 110];
    }
    let anchor = short && !outward ? "start" : "middle";
    if (atStart && !short) { // text from the measured item's end, so it doesn't sit on whatever is mid-way
      const forward = vertical ? Math.sign(by - ay) : Math.sign(bx - ax);
      [px, py] = vertical ? [ax, ay + forward * 60] : [ax + forward * 60, ay];
      anchor = (vertical ? forward > 0 : forward > 0) ? "start" : "end";
    }
    if (vertical) el("text", { x: px - 26, y: Y(py), "text-anchor": anchor, transform: `rotate(-90 ${px - 26} ${Y(py)})` }, grp, text);
    else el("text", { x: px, y: Y(py) - 26, "text-anchor": anchor }, grp, text);
    return grp;
  }

  function chain(g, breaks, wall, room, offset, labelFn) {
    // breaks: positions along the wall (mm); wall: "S" | "N" | "W" | "E"; offset: outward distance from the wall face.
    const pt = (s) => (wall === "S" ? [s, 0] : wall === "N" ? [s, room.d] : wall === "W" ? [0, s] : [room.w, s]);
    const out = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }[wall];
    const off = [out[0] * (room.wall + offset), out[1] * (room.wall + offset)];
    for (let i = 1; i < breaks.length; i++) {
      const len = breaks[i] - breaks[i - 1];
      if (len > 0) dim(g, pt(breaks[i - 1]), pt(breaks[i]), off, labelFn ? labelFn(Math.round(len)) : String(Math.round(len)));
    }
  }

  // Drag to move on a rendered plan (mouse on the TV, finger on the phone), plus select, nudge, undo, redo,
  // reset. opts.send(layout): the page applies it and sends it to the control server. During a drag only
  // the dragged shape gets a transform: render() would clear the svg and drop the pointer capture.
  function interact(svg, opts) {
    const hist = [], redo = [];
    let drag = null;
    const cur = () => svg._plan || { layout: {}, items: [] }; // before the first render: nothing to move
    const toPlan = (e) => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      return [p.x, -p.y];
    };
    const commit = (layout) => {
      hist.push(cur().layout);
      if (hist.length > 100) hist.shift();
      redo.length = 0;
      opts.send(layout);
    };
    const turnable = (key) => { const it = key && cur().items.find((i) => i.key === key); return !!it && (it.mode === "free" || /^door-/.test(key)); };
    // The drag handle: a big round button beside the selected item. Hold it with a finger (or the mouse) and
    // move: on a touch screen the shapes themselves only select, so a finger on the plan still scrolls and zooms.
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "plan-handle";
    handle.textContent = "✥";
    handle.setAttribute("aria-label", "Hold and drag to move the selected item");
    handle.title = "Hold and drag to move the selected item";
    handle.hidden = true;
    svg.parentNode.appendChild(handle);
    const placeHandle = () => { // just below-right of the selected item, inside the plan's box
      const host = svg.parentNode, el = svg._sel && svg.querySelector(`[data-key="${svg._sel}"]`);
      handle.hidden = !el;
      if (!el) return;
      const r = (el.querySelector(".cam-body") || el).getBoundingClientRect(), h = host.getBoundingClientRect(); // the camera: by its body, not its cone
      const x = Math.min(r.right + 6, h.right - 60) - h.left + host.scrollLeft;
      const y = Math.min(r.bottom + 6, h.bottom - 60) - h.top + host.scrollTop;
      handle.style.left = `${Math.max(4, x)}px`;
      handle.style.top = `${Math.max(4, y)}px`;
      handle.style.transform = "";
    };
    svg._afterRender = placeHandle;

    const select = (key) => {
      svg._sel = key || null;
      for (const e of svg.querySelectorAll("[data-key]")) e.classList.toggle("selected", e.dataset.key === key);
      if (svg._rot) svg._rot.hidden = !turnable(svg._sel);
      placeHandle();
    };
    const put = (key, o) => { // placed (clamped, snapped), committed if it changed
      const { plan, config, layout } = cur(), own = ownOf(layout, key);
      const next = place(plan, config, layout, key, o);
      if (next && (next.dx !== own.dx || next.dy !== own.dy || next.r !== own.r)) commit(withOff(layout, key, next));
    };
    const move = (key, d) => { const own = ownOf(cur().layout, key); put(key, { dx: own.dx + d.dx, dy: own.dy + d.dy, r: own.r }); };
    // Turn 90 degrees clockwise (a door: its next swing - other jamb, other side), then placed as a drop.
    const rotate = (key = svg._sel) => { if (turnable(key)) { const own = ownOf(cur().layout, key); put(key, { ...own, r: (own.r + 1) % 4 }); } };

    // One drag, from an item's shape (mouse) or from the handle (any pointer). During it only transforms
    // change; render() would clear the svg and drop the pointer capture.
    const startDrag = (e, key, el) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone: the drag still follows its events */ }
      drag = { key, id: e.pointerId, sx: e.clientX, sy: e.clientY, start: toPlan(e), d: null, el,
               item: cur().items.find((i) => i.key === key) };
    };
    const dragMove = (e) => {
      if (!drag || e.pointerId !== drag.id || !drag.item) return;
      if (!drag.d && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return; // a tap is not a move
      const [x, y] = toPlan(e);
      let d = { dx: x - drag.start[0], dy: y - drag.start[1] };
      if (drag.item.mode === "slide") d = along(drag.item.wall, d);
      drag.d = d;
      const keys = [drag.key, ...({ vanity: ["washbasin", "tap"], washbasin: ["tap"] }[drag.key] || [])]; // what stands on it
      for (const k of keys) for (const g of svg.querySelectorAll(`[data-key="${k}"]`)) g.setAttribute("transform", `translate(${d.dx} ${-d.dy})`);
      if (drag.el === handle) handle.style.transform = `translate(${e.clientX - drag.sx}px, ${e.clientY - drag.sy}px)`;
    };
    const dragEnd = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dr = drag;
      drag = null;
      if (dr.d) move(dr.key, dr.d); else placeHandle();
    };
    svg.addEventListener("pointerdown", (e) => {
      const t = e.target.closest && e.target.closest("[data-key]");
      if (!t) { if (e.pointerType === "mouse") select(null); return; } // a finger on the floor pans/zooms
      select(t.dataset.key);
      if (e.pointerType === "mouse" || e.pointerType === "pen") startDrag(e, t.dataset.key, t); // a finger: select only
    });
    svg.addEventListener("pointermove", dragMove);
    svg.addEventListener("pointerup", dragEnd);
    svg.addEventListener("pointercancel", dragEnd);
    handle.addEventListener("pointerdown", (e) => { if (svg._sel) startDrag(e, svg._sel, handle); });
    handle.addEventListener("pointermove", dragMove);
    handle.addEventListener("pointerup", dragEnd);
    handle.addEventListener("pointercancel", dragEnd);
    svg.addEventListener("dblclick", (e) => { const t = e.target.closest && e.target.closest("[data-key]"); if (t) rotate(t.dataset.key); });

    // Rotate button, shown while something that turns is selected (or press R on the PC).
    const rot = document.createElement("button");
    rot.type = "button";
    rot.className = "plan-rotate";
    rot.textContent = "⟳ Rotate 90°";
    rot.title = "Turn the selected item 90° clockwise (a door: change its swing). Also R, or double-click it.";
    rot.hidden = true;
    rot.onclick = () => rotate();
    svg.parentNode.appendChild(rot);
    svg._rot = rot;

    // "Layout changed · Reset", over the plan whenever anything has been moved (render sets its words).
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "plan-chip";
    chip.textContent = "Layout changed · Reset";
    chip.title = "Moves show on the plan and in the 3D room. Click to put everything back.";
    chip.hidden = true;
    svg.parentNode.appendChild(chip);
    svg._chip = chip;
    const reset = () => { if (Object.keys(cur().layout).length) commit({}); };
    chip.onclick = reset;

    return {
      reset,
      deselect: () => select(null),
      rotate: () => rotate(),
      selected: () => svg._sel,
      nudge: (dx, dy) => { // mm, from the arrow keys
        const it = svg._sel && cur().items.find((i) => i.key === svg._sel);
        if (it) move(it.key, it.mode === "slide" ? along(it.wall, { dx, dy }) : { dx, dy });
      },
      undo: () => { if (hist.length) { redo.push(cur().layout); opts.send(hist.pop()); } },
      redo: () => { if (redo.length) { hist.push(cur().layout); opts.send(redo.pop()); } },
    };
  }

  function render(svg, side, plan, config, catalogue, assets = "/assets/", layout = {}) {
    const room = plan.room, M = room.wall + 900;
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `${-M} ${-(room.d + M)} ${room.w + 2 * M} ${room.d + 2 * M}`);
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "hatch", width: 45, height: 45, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 45, height: 45, fill: "#e6e1d9" }, pat);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 45, stroke: "#9c958a", "stroke-width": 4 }, pat);
    // Clean drawing (white floor, like a CAD sheet); the finishes are named in the side panel instead.
    const tile = config.walltile || "Beige";
    const soft = el("filter", { id: "soft", x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
    el("feDropShadow", { dx: 0, dy: 14, stdDeviation: 16, "flood-color": "#2B2927", "flood-opacity": 0.16 }, soft);

    const name = (cat, v) => (catalogue[cat] || []).find((o) => o.value === v) || {};
    const prep = prepare(plan, config, layout);
    // A model as the phone and voice name it: "Tap 2 (Purist Wall-Mount Tap)".
    const ITEM = { tap: "Tap", washbasin: "Washbasin", commode: "Commode", showerhead: "Shower head" };
    const numbered = (cat, v) => { const list = catalogue[cat] || [], o = name(cat, v);
      return ITEM[cat] && o.name ? `${ITEM[cat]} ${list.indexOf(o) + 1} (${o.name})` : o.name; };
    const items = prep.items.map((i) => Object.assign(i, { label: i.label || numbered(i.category, i.option) }));
    const occ = prep.occ;
    const stats = raster(room, occ);
    // What the drag controller needs between renders.
    svg._plan = { plan, config, layout, items: items.concat(prep.doors, [{ key: "camera", mode: "camera" }]), room };
    if (svg._chip) {
      svg._chip.hidden = !Object.keys(layout).length;
      svg._chip.textContent = "Layout changed · Reset";
    }
    if (svg._rot) svg._rot.hidden = !(svg._sel && (/^door-/.test(svg._sel) || items.some((i) => i.key === svg._sel && i.mode === "free")));
    const attrs = (i, cls) => {
      const a = { points: pts(i.poly), class: cls + (i.mode ? " movable" : "") + (i.clash ? " clash" : "") + (svg._sel === i.key && i.mode ? " selected" : "") };
      if (i.mode) a["data-key"] = i.key;
      return a;
    };

    // Floor: clear walking space first, everything else drawn over it.
    el("rect", { x: 0, y: -room.d, width: room.w, height: room.d, class: "floor" }, svg);
    for (const i of items.filter((i) => i.kind === "shower")) el("polygon", { points: pts(i.poly), class: "shower" }, svg);
    for (const d of prep.doors) { // swing arc and leaf; an invisible sector to grab it by
      const r = d.width, [hx, hy] = d.hinge;
      const sweepFlag = ((d.closed[0] - hx) * (d.open[1] - hy) - (d.closed[1] - hy) * (d.open[0] - hx)) > 0 ? 0 : 1;
      const arc = `M${d.closed[0]},${Y(d.closed[1])} A${r},${r} 0 0 ${sweepFlag} ${d.open[0]},${Y(d.open[1])}`;
      const sel = svg._sel === d.key ? " selected" : "";
      el("path", { d: `M${hx},${Y(hy)} L${d.closed[0]},${Y(d.closed[1])} A${r},${r} 0 0 ${sweepFlag} ${d.open[0]},${Y(d.open[1])} Z`, class: "doorhit movable" + sel, "data-key": d.key }, svg);
      el("path", { d: arc, class: "swing" + sel, "data-key": d.key }, svg);
      el("line", { x1: hx, y1: Y(hy), x2: d.open[0], y2: Y(d.open[1]), class: "leaf" + sel + (d.clash ? " clash" : ""), "data-key": d.key }, svg);
    }
    for (const i of items.filter((i) => i.kind === "rug")) el("polygon", attrs(i, "rug"), svg);
    const order = ["builtin", "wallitem", "fixture"];
    for (const k of order) for (const i of items.filter((i) => i.kind === k)) el("polygon", attrs(i, `occ ${k}`), svg);
    for (const i of items.filter((i) => i.kind === "glass")) {
      el("polygon", { points: pts(i.poly), class: "glass" + (i.clash ? " clash" : "") + (svg._sel === i.key && i.mode ? " selected" : "") }, svg);
      if (!i.mode) continue;
      const b = i.box, thin = b.x1 - b.x0 < b.y1 - b.y0, g = 90; // a wider band to grab the thin glass by
      const hb = thin ? { x0: b.x0 - g, x1: b.x1 + g, y0: b.y0, y1: b.y1 } : { x0: b.x0, x1: b.x1, y0: b.y0 - g, y1: b.y1 + g };
      el("polygon", { points: pts([[hb.x0, hb.y0], [hb.x1, hb.y0], [hb.x1, hb.y1], [hb.x0, hb.y1]]), class: "doorhit movable" + (svg._sel === i.key ? " selected" : ""), "data-key": i.key }, svg);
    }
    for (const i of items.filter((i) => i.kind === "above")) el("polygon", { points: pts(i.poly), class: "above" }, svg);

    // Walls: solid poché, cut at the door opening.
    const W = room.wall;
    el("path", { d: `M${-W},${W} H${room.w + W} V${-(room.d + W)} H${-W} Z M0,0 V${-room.d} H${room.w} V0 Z`, class: "wall", "fill-rule": "evenodd" }, svg);
    for (const o of prep.openings) { // the gap in whichever wall the door is in, and its jambs
      const n = o.to - o.from;
      if (o.wall === "S" || o.wall === "N") {
        const y0 = o.wall === "S" ? 0 : -(room.d + W); // svg y of the wall band
        el("rect", { x: o.from, y: y0 - 2, width: n, height: W + 4, class: "opening" }, svg);
        for (const x of [o.from, o.to]) el("line", { x1: x, y1: y0, x2: x, y2: y0 + W, class: "jamb" }, svg);
      } else {
        const x0 = o.wall === "W" ? -W : room.w;
        el("rect", { x: x0 - 2, y: Y(o.to), width: W + 4, height: n, class: "opening" }, svg);
        for (const y of [o.from, o.to]) el("line", { x1: x0, y1: Y(y), x2: x0 + W, y2: Y(y), class: "jamb" }, svg);
      }
    }

    const g = el("g", {}, svg);
    // Wall chains (distances along each wall) and overall dimensions, outside the walls.
    for (const wall of ["S", "N", "W", "E"]) {
      const len = wall === "S" || wall === "N" ? room.w : room.d, br = new Set([0, len]);
      for (const i of items.filter((i) => CHAIN_KINDS.has(i.kind))) {
        const b = i.box;
        const touches = { S: b.y0 <= TOUCH, N: b.y1 >= room.d - TOUCH, W: b.x0 <= TOUCH, E: b.x1 >= room.w - TOUCH }[wall];
        if (!touches) continue;
        for (const s of wall === "S" || wall === "N" ? [b.x0, b.x1] : [b.y0, b.y1]) br.add(Math.max(0, Math.min(len, s)));
      }
      for (const o of prep.openings) if (o.wall === wall) br.add(o.from), br.add(o.to);
      const breaks = [...br].sort((a, b) => a - b).filter((s, k, a) => k === 0 || s - a[k - 1] > 5);
      if (breaks.length > 2) chain(g, breaks, wall, room, 260);
      chain(g, [0, len], wall, room, breaks.length > 2 ? 560 : 260, (l) => `${l} (${ftin(l)})`);
    }

    // Fixtures: footprint size, position from the walls either side, and the clear space in front.
    const tags = [];
    let n = 0;
    const schedule = [];
    const rank = { fixture: 0, above: 1, builtin: 2, shower: 3, wallitem: 4 };
    const tagged = items.filter((i) => i.kind in rank).sort((a, b) => rank[a.kind] - rank[b.kind]);
    for (const i of tagged) {
      const b = i.box, w = b.x1 - b.x0, d = b.y1 - b.y0;
      const back = i.back; // as placed in the 3D room: a move doesn't turn it
      const across = back === "E" || back === "W"; // wall runs north-south
      const size = back ? (across ? `${d} × ${w}` : `${w} × ${d}`) : `${w} × ${d}`;
      n += 1;
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const small = Math.min(w, d) < 240 || i.kind === "above";
      // Tag: on the item if it's big enough and nothing else is there, else on a leader to the least
      // crowded free spot nearby (not on another item, not on another tag).
      const holds = (o) => o.box.x0 <= b.x0 + 2 && o.box.y0 <= b.y0 + 2 && o.box.x1 >= b.x1 - 2 && o.box.y1 >= b.y1 - 2;
      const others = items.filter((o) => o !== i && o.kind !== "rug" && !holds(o)); // incl. the shower: a tap's tag mustn't land in it
      // Candidates: [x, y, preference, with size text]. Best: the item's centre; then anywhere on the item
      // where the tag and its size fit clear of what stands on it; then the tag alone there (the size is
      // in the table); last, nearby on a leader.
      // The shower's tag and label go in a fixed row by its door side, clear of every shower head model.
      const shower = i.kind === "shower";
      const cands = shower ? [[cx - 300, b.y0 + 230, 5000, false]] : small ? [] : [[cx, cy, 1500, true]];
      if (!small && !shower) {
        const ring = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
        const sizeText = [[0, -1.9], [1.4, -1.9], [-1.4, -1.9]];
        const clear = (px, py, pts) => pts.every(([u, v]) => inside(i.poly, px + u * 110, py + v * 110) &&
          !items.some((o) => o !== i && o.kind !== "rug" && inside(o.poly, px + u * 110, py + v * 110)));
        for (let px = b.x0 + 110; px <= b.x1 - 110; px += 40)
          for (let py = b.y0 + 110; py <= b.y1 - 110; py += 40) {
            if (!clear(px, py, ring)) continue;
            const pull = Math.hypot(px - cx, py - cy) / 10;
            cands.push(clear(px, py, sizeText) ? [px, py, 1200 - pull, true] : [px, py, 900 - pull, false]);
          }
      }
      if (!shower) for (const r of [330, 480, 650]) for (let a = 0; a < 12; a++) cands.push([cx + Math.cos((a * Math.PI) / 6) * r, cy + Math.sin((a * Math.PI) / 6) * r, 0, true]);
      let tx = cx, ty = cy, withSize = true, bestScore = -Infinity;
      for (const [px, py, bonus, sz] of cands) {
        const nearest = Math.min(1000, ...tags.map(([x, y]) => Math.hypot(x - px, y - py)));
        let score = nearest + bonus - (nearest < 170 ? 3000 : 0);
        if (others.some((o) => inside(o.poly, px, py))) score -= 2000;
        if (px < 90 || py < 90 || px > room.w - 90 || py > room.d - 90) score -= 2000;
        if (score > bestScore) [bestScore, tx, ty, withSize] = [score, px, py, sz];
      }
      if (!inside(i.poly, tx, ty)) { // off the item: a leader back to it
        const lx = Math.max(b.x0, Math.min(b.x1, tx)), ly = Math.max(b.y0, Math.min(b.y1, ty));
        el("line", { x1: lx, y1: Y(ly), x2: tx, y2: Y(ty), class: "leader" }, g);
      }
      tags.push([tx, ty]);
      el("circle", { cx: tx, cy: Y(ty), r: 72, class: "tag" }, g);
      el("text", { x: tx, y: Y(ty) + 27, class: "tagtext", "text-anchor": "middle" }, g, String(n));
      if (!small && withSize && i.kind === "fixture") { // fittings' sizes on the drawing; the rest in the table
        const side = tx > room.w - 300 ? ["end", tx + 62] : tx < 300 ? ["start", tx - 62] : ["middle", tx];
        el("text", { x: side[1], y: Y(ty) + 150, class: "size", "text-anchor": side[0] }, g, size);
      }
      if (i.kind === "shower") {
        el("text", { x: tx + 115, y: Y(ty) - 5, class: "zone" }, g, "SHOWER"); // beside its tag
        el("text", { x: tx + 115, y: Y(ty) + 75, class: "zonesub" }, g, `${w} × ${d}`);
      }
      const info = name(i.category, i.option);
      schedule.push({ n, label: i.label, model: info.model ? `Kohler ${info.model}` : "", size, z: i.z, kind: i.kind });

      // Distances and clearances for the free-standing and wall-mounted pieces people walk around.
      if (back && (i.kind === "fixture" || i.id === "vanity") && !(i.category === "washbasin" || i.category === "tap")) {
        const front = OPP[back];
        const f = frontClear(i, occ, room);
        if (f) {
          const [dx, dy] = DIRS[front];
          dim(g, [f.x, f.y], [f.x + dx * f.t, f.y + dy * f.t], [0, 0], String(Math.round(f.t)), "dim clear", true);
        }
        for (const sideDir of across ? ["N", "S"] : ["E", "W"]) { // along the wall, from each side to the next thing
          const s = sweep(i, sideDir, occ, room);
          if (s.t < Infinity && s.t > 5) {
            const [dx, dy] = DIRS[sideDir];
            const mid = across ? [(b.x0 + b.x1) / 2, sideDir === "N" ? b.y1 : b.y0] : [sideDir === "E" ? b.x1 : b.x0, (b.y0 + b.y1) / 2];
            dim(g, mid, [mid[0] + dx * s.t, mid[1] + dy * s.t], [0, 0], String(Math.round(s.t)), "dim clear");
          }
        }
      }
    }

    // Clear floor label at the most open spot.
    const [sx, sy] = stats.spot;
    el("text", { x: sx, y: Y(sy) - 20, class: "zone", "text-anchor": "middle" }, g, "CLEAR FLOOR");
    el("text", { x: sx, y: Y(sy) + 75, class: "zonesub", "text-anchor": "middle" }, g, `${stats.free.toFixed(2)} m²`);

    // North arrow and scale bar, bottom left outside the room.
    const nx = -M + 260, ny = room.d + M - 360;
    el("path", { d: `M${nx},${Y(ny + 170)} L${nx + 70},${Y(ny - 60)} L${nx},${Y(ny)} L${nx - 70},${Y(ny - 60)} Z`, class: "north" }, g);
    el("text", { x: nx, y: Y(ny + 200), "text-anchor": "middle", class: "label" }, g, "N");
    const sbx = -M + 140, sby = -M + 140;
    for (let k = 0; k < 4; k++) el("rect", { x: sbx + k * 250, y: Y(sby), width: 250, height: 40, class: k % 2 ? "sbw" : "sbb" }, g);
    el("text", { x: sbx, y: Y(sby) - 30, class: "label" }, g, "0");
    el("text", { x: sbx + 1000, y: Y(sby) - 30, class: "label", "text-anchor": "end" }, g, "1 m");

    // The 3D view's spot: a camera and its field of view (100°), on top so it can always be grabbed.
    // The outer group takes the drag transform, the inner one the spot, the cone the look sliders' turn.
    const cp = camPlace(room, ownOf(layout, "camera"));
    const cam = el("g", { "data-key": "camera", class: "movable cam" }, svg);
    el("title", {}, cam, "3D view: drag to stand somewhere else in the room");
    const at = el("g", { transform: `translate(${CAMERA.x + cp.dx} ${Y(CAMERA.y + cp.dy)})` }, cam);
    const turned = el("g", { class: "cam-turn", transform: `rotate(${CAMERA.yaw + num(svg._look)})` }, at);
    const R = 900, h = (50 * Math.PI) / 180; // pointing +x (east) before the turn
    el("path", { class: "cam-cone", d: `M0,0 L${R * Math.cos(h)},${-R * Math.sin(h)} A${R},${R} 0 0 1 ${R * Math.cos(h)},${R * Math.sin(h)} Z` }, turned);
    el("rect", { class: "cam-body", x: -130, y: -95, width: 190, height: 190, rx: 30 }, turned);
    el("path", { class: "cam-body", d: "M60,-60 L150,-110 L150,110 L60,60 Z" }, turned);
    el("circle", { class: "cam-dot", cx: -35, cy: 0, r: 42 }, turned);

    // Side panel: what's on the plan, measured.
    const pct = (v) => Math.round((v / stats.total) * 100);
    const rows = schedule.map((s) => `<tr><td class="n">${s.n}</td><td>${s.label}${s.model ? `<small>${s.model}</small>` : ""}</td><td>${s.size}</td><td>${s.z[0]}–${s.z[1]}</td></tr>`).join("");
    side.innerHTML = `
      <h1>Floor plan</h1>
      <p class="sub">Measured from the 3D room · updates with every change</p>
      <dl>
        <dt>Room (inside)</dt><dd>${room.w} × ${room.d} mm<small>${ftin(room.w)} × ${ftin(room.d)} · ceiling ${room.ceiling}</small></dd>
        <dt>Floor area</dt><dd>${stats.total.toFixed(2)} m²</dd>
        <dt>Floor</dt><dd>Honed stone<small>600 × 600 tiles</small></dd>
        <dt><i class="sw" style="background-image:url(${assets}tile-${tile}.jpg)"></i>Wall tile</dt><dd>${(name("walltile", tile).name || tile)}</dd>
        <dt><i class="sw floor"></i>Clear walking floor</dt><dd>${stats.free.toFixed(2)} m² <small>${pct(stats.free)}% · widest open spot ${Math.round(stats.width / 10) * 10} mm</small></dd>
        <dt><i class="sw occ"></i>Fixtures &amp; built-ins</dt><dd>${stats.taken.toFixed(2)} m² <small>${pct(stats.taken)}%</small></dd>
        <dt><i class="sw shower"></i>Shower</dt><dd>${stats.shower.toFixed(2)} m² <small>${pct(stats.shower)}%</small></dd>
      </dl>
      <table><thead><tr><th></th><th>Item</th><th>W × D</th><th>Height</th></tr></thead><tbody>${rows}</tbody></table>
      <ul class="legend">
        <li><i class="sw occ"></i>Occupied floor (shaded)</li>
        <li><i class="sw floor"></i>Clear walking space (white)</li>
        <li><i class="sw dash"></i>Overhead or drain (dashed)</li>
        <li><i class="sw clear"></i>Clearance, mm (dashed)</li>
        <li><i class="sw arc"></i>Door swing</li>
        <li><i class="sw cam"></i>3D view (drag to move it)</li>
      </ul>
      <p class="foot">All dimensions in mm. Heights from the floor. Source: ${plan.source}, ${plan.generated.replace("T", " ")}.</p>`;
    if (svg._afterRender) svg._afterRender();
    return stats;
  }

  // The look sliders' turn (deg, as the "camera" message's yaw), shown on the camera's cone without a redraw.
  function look(svg, yaw) {
    svg._look = num(yaw);
    const t = svg.querySelector(".cam-turn");
    if (t) t.setAttribute("transform", `rotate(${CAMERA.yaw + svg._look})`);
  }

  window.InhabitPlan = { render, interact, moves3d, look, resize, doorLayout };
})();

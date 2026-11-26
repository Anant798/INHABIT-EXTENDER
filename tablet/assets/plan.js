// 2D floor plan, drawn from /assets/plan.json (measured footprints exported from the room model by
// blender/export_room.py, the same export Unreal's level is built from) and the room's current configuration.
// Nothing here is a hand-placed coordinate: every outline, dimension, clearance and area is computed.
//   InhabitPlan.render(svg, side, plan, config, catalogue[, assets])  assets: URL prefix for the tile images
// Units: 1 SVG unit = 1 mm. Plan origin: inside south-west corner of the room, x east, y north (drawn up).
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const OCCUPIES = new Set(["builtin", "fixture", "wallitem", "shower", "glass"]); // not rugs, not things overhead
  const CHAIN_KINDS = new Set(["builtin", "wallitem", "shower"]); // what the wall dimension chains measure
  const TOUCH = 40; // mm: counts as against a wall (the one-piece WC stands 25 mm off the ledge, as installed)
  const DIRS = { E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] };
  const OPP = { E: "W", W: "E", N: "S", S: "N" };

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
  const box = (poly) => {
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const overlaps = (a, b, tol = 2) => a.x0 < b.x1 - tol && b.x0 < a.x1 - tol && a.y0 < b.y1 - tol && b.y0 < a.y1 - tol;
  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // Distance from (x, y) along an axis direction to the first obstacle edge or the room's inside face.
  function cast(x, y, dir, obstacles, room) {
    const [dx, dy] = DIRS[dir];
    let t = dx > 0 ? room.w - x : dx < 0 ? x : dy > 0 ? room.d - y : y, hit = "wall";
    for (const o of obstacles) {
      const p = o.poly;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [x1, y1] = p[j], [x2, y2] = p[i];
        if (dx) {
          if ((y1 > y) === (y2 > y)) continue;
          const xi = x1 + ((y - y1) * (x2 - x1)) / (y2 - y1), d = (xi - x) * dx;
          if (d > -0.5 && d < t) { t = Math.max(0, d); hit = o; }
        } else {
          if ((x1 > x) === (x2 > x)) continue;
          const yi = y1 + ((x - x1) * (y2 - y1)) / (x2 - x1), d = (yi - y) * dy;
          if (d > -0.5 && d < t) { t = Math.max(0, d); hit = o; }
        }
      }
    }
    return { t, hit };
  }

  // Clear distance from an item's face in a direction, swept across its whole width (not one ray):
  // the nearest thing anywhere in front of it.
  function sweep(item, dir, obstacles, room) {
    const b = item.box, others = obstacles.filter((o) => o !== item && !overlaps(o.box, b));
    const along = dir === "E" || dir === "W";
    const [lo, hi] = along ? [b.y0, b.y1] : [b.x0, b.x1];
    const hits = [];
    for (let s = lo + 3; s <= hi - 3; s += 10) {
      const x = along ? (dir === "E" ? b.x1 : b.x0) : s, y = along ? s : dir === "N" ? b.y1 : b.y0;
      hits.push({ ...cast(x, y, dir, others, room), x, y });
    }
    if (!hits.length) return { t: Infinity };
    // The dimension goes in the middle of the stretch where the gap is smallest, not at its edge.
    const min = Math.min(...hits.map((h) => h.t)), near = hits.filter((h) => h.t <= min + 2);
    return { ...near[near.length >> 1], t: min };
  }

  // The side an item backs onto (a wall or the thing it's mounted on), or null in a corner / free-standing.
  function backOf(item, obstacles, room) {
    const gaps = Object.keys(DIRS).map((d) => [d, sweep(item, d, obstacles, room).t]).sort((a, b) => a[1] - b[1]);
    return gaps[0][1] <= TOUCH && gaps[1][1] > TOUCH ? gaps[0][0] : null;
  }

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
      if (len > 0) dim(g, pt(breaks[i - 1]), pt(breaks[i]), off, labelFn ? labelFn(len) : String(len));
    }
  }

  // Free floor: a 10 mm raster of the room minus everything that takes up floor or body space.
  function raster(room, occ) {
    const N = 10, W = Math.ceil(room.w / N), H = Math.ceil(room.d / N), grid = new Uint8Array(W * H);
    for (const o of occ) {
      const b = o.box;
      for (let j = Math.max(0, Math.floor(b.y0 / N)); j < Math.min(H, Math.ceil(b.y1 / N)); j++)
        for (let i = Math.max(0, Math.floor(b.x0 / N)); i < Math.min(W, Math.ceil(b.x1 / N)); i++)
          if (!grid[j * W + i] && inside(o.poly, (i + 0.5) * N, (j + 0.5) * N)) grid[j * W + i] = o.kind === "shower" ? 2 : 1;
    }
    // Most open spot (for the label): breadth-first distance from anything taken.
    const dist = new Int32Array(W * H).fill(-1), q = [];
    for (let k = 0; k < W * H; k++) if (grid[k]) { dist[k] = 0; q.push(k); }
    for (let i = 0; i < W; i++) for (const j of [0, H - 1]) if (dist[j * W + i] < 0) { dist[j * W + i] = 1; q.push(j * W + i); }
    for (let j = 0; j < H; j++) for (const i of [0, W - 1]) if (dist[j * W + i] < 0) { dist[j * W + i] = 1; q.push(j * W + i); }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % W, j = (k / W) | 0;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]])
        if (a >= 0 && b >= 0 && a < W && b < H && dist[b * W + a] < 0) { dist[b * W + a] = dist[k] + 1; q.push(b * W + a); }
    }
    let free = 0, shower = 0, taken = 0, best = 0;
    for (let k = 0; k < W * H; k++) {
      if (grid[k] === 0) free++; else if (grid[k] === 2) shower++; else taken++;
      if (dist[k] > dist[best]) best = k;
    }
    const a = (n) => (n * N * N) / 1e6;
    return { free: a(free), shower: a(shower), taken: a(taken), total: (room.w * room.d) / 1e6,
             spot: [((best % W) + 0.5) * N, (((best / W) | 0) + 0.5) * N], width: dist[best] * 2 * N };
  }

  function render(svg, side, plan, config, catalogue, assets = "/assets/") {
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
    const items = plan.items
      .filter((i) => !i.category || (config[i.category] || "A") === i.option)
      .map((i) => ({ ...i, box: box(i.poly), label: i.label || name(i.category, i.option).name }));
    const occ = items.filter((i) => OCCUPIES.has(i.kind));
    const stats = raster(room, occ);

    // Floor: clear walking space first, everything else drawn over it.
    el("rect", { x: 0, y: -room.d, width: room.w, height: room.d, class: "floor" }, svg);
    for (const i of items.filter((i) => i.kind === "shower")) el("polygon", { points: pts(i.poly), class: "shower" }, svg);
    for (const d of plan.doors) { // swing zone and arc
      const r = d.width, [hx, hy] = d.hinge;
      const sweepFlag = ((d.closed[0] - hx) * (d.open[1] - hy) - (d.closed[1] - hy) * (d.open[0] - hx)) > 0 ? 0 : 1;
      el("path", { d: `M${d.closed[0]},${Y(d.closed[1])} A${r},${r} 0 0 ${sweepFlag} ${d.open[0]},${Y(d.open[1])}`, class: "swing" }, svg);
      el("line", { x1: hx, y1: Y(hy), x2: d.open[0], y2: Y(d.open[1]), class: "leaf" }, svg);
    }
    for (const i of items.filter((i) => i.kind === "rug")) el("polygon", { points: pts(i.poly), class: "rug" }, svg);
    const order = ["builtin", "wallitem", "fixture"];
    for (const k of order) for (const i of items.filter((i) => i.kind === k)) el("polygon", { points: pts(i.poly), class: `occ ${k}` }, svg);
    for (const i of items.filter((i) => i.kind === "glass")) el("polygon", { points: pts(i.poly), class: "glass" }, svg);
    for (const i of items.filter((i) => i.kind === "above")) el("polygon", { points: pts(i.poly), class: "above" }, svg);

    // Walls: solid poché, cut at the door opening.
    const W = room.wall;
    el("path", { d: `M${-W},${W} H${room.w + W} V${-(room.d + W)} H${-W} Z M0,0 V${-room.d} H${room.w} V0 Z`, class: "wall", "fill-rule": "evenodd" }, svg);
    for (const o of plan.openings) {
      el("rect", { x: o.from, y: -2, width: o.to - o.from, height: W + 4, class: "opening" }, svg);
      for (const x of [o.from, o.to]) el("line", { x1: x, y1: 0, x2: x, y2: W, class: "jamb" }, svg);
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
      if (wall === "S") for (const o of plan.openings) br.add(o.from), br.add(o.to);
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
      const back = i.kind === "shower" ? null : backOf(i, occ, room);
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
        const f = sweep(i, front, occ, room);
        if (f.t < Infinity) {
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
      </ul>
      <p class="foot">All dimensions in mm. Heights from the floor. Source: ${plan.source}, ${plan.generated.replace("T", " ")}.</p>`;
    return stats;
  }

  window.InhabitPlan = { render, _test: { raster, cast, box, inside } };
})();

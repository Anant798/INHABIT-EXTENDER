// The 2D floor plan's maths: no drawing, no page. Everything is worked out from /assets/plan.json (measured
// footprints exported from the room model by blender/export_room.py, the same export Unreal's level is built
// from), the room's configuration and the layout (what was moved on the plan). Loaded by both pages (before
// plan.js, which draws with it) and by the control server (control-server/src/layout/plan-files.ts), so the 2D
// plan and the 3D room can't disagree: keep it free of the DOM.
//   InhabitPlanCore.prepare(plan, config[, layout]): the items as placed; moves3d(...): every object's 3D move;
//   place(...): where a dragged item lands; resize(plan, size): the room from an uploaded floor plan.
// Units: mm. Plan origin: inside south-west corner of the room, x east, y north.
(function () {
  const OCCUPIES = new Set(["builtin", "fixture", "wallitem", "shower", "glass"]); // not rugs, not things overhead
  const TOUCH = 40; // mm: counts as against a wall (the one-piece WC stands 25 mm off the ledge, as installed)
  const DIRS = { E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] };
  const OPP = { E: "W", W: "E", N: "S", S: "N" };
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

  // ---- Moving and turning things on the plan (and, through the control server, in the 3D room) ----
  // layout: { key: { dx, dy, r } }: an offset in mm and r quarter-turns clockwise. key = the item's category
  // (a moved commode stays put when its model is swapped in 3D), else its id. Doors are "door-0" (the room
  // door) and "door-1" (the shower door): they slide along their wall, and r picks the swing (doorAt). The
  // shower's walls: "shower-side" (the side glass, dx) and "shower-front" (the front glass, dy); the tray,
  // drain and glass resize to match (showerFit). plan.json and the export never change.
  const SHOWER_KEYS = { glass_fixed: "shower-side", glass_return: "shower-front" };
  const keyOf = (i) => i.category || SHOWER_KEYS[i.id] || i.id;
  // free: anywhere in the room, and turns. slide: along its wall only (the shower glass: across the shower).
  // null: fixed (the shower tray and drain follow the glass; overhead items stay).
  const moveMode = (i) => (i.category === "tap" || i.kind === "wallitem" || SHOWER_KEYS[i.id] ? "slide"
    : i.kind === "fixture" || i.kind === "builtin" || (i.kind === "rug" && i.id !== "drain") ? "free" : null);
  function wallOf(b, room) { // the room face an item's box is nearest to
    const g = { W: b.x0, E: room.w - b.x1, S: b.y0, N: room.d - b.y1 };
    return Object.keys(g).sort((a, c) => g[a] - g[c])[0];
  }
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  // Where the 3D view stands (unreal/Scripts/build_level.py Camera_TV: Blender (1.05, 0.70) m, Unreal yaw -66).
  // Moved on the plan as the layout key "camera" (Unreal reads it, same height); it turns by the look sliders.
  const CAMERA = { x: 1050, y: 700, yaw: -66 }, CAM_MARGIN = 200; // mm kept from the walls
  function camPlace(room, o) { // its offset, kept inside the room
    const c = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    return { dx: Math.round(c(CAMERA.x + num(o.dx), CAM_MARGIN, room.w - CAM_MARGIN) - CAMERA.x),
             dy: Math.round(c(CAMERA.y + num(o.dy), CAM_MARGIN, room.d - CAM_MARGIN) - CAMERA.y), r: 0 };
  }
  function ownOf(layout, key) {
    const v = layout[key] || {};
    return { dx: num(v.dx), dy: num(v.dy), r: ((Math.round(num(v.r)) % 4) + 4) % 4 };
  }
  const shiftBox = (b, o) => ({ x0: b.x0 + o.dx, x1: b.x1 + o.dx, y0: b.y0 + o.dy, y1: b.y1 + o.dy });
  // A wall item keeps its distance from its wall: only the along-the-wall part of an offset applies.
  const along = (wall, o) => (wall === "E" || wall === "W" ? { dx: 0, dy: o.dy } : { dx: o.dx, dy: 0 });
  const CW = { N: "E", E: "S", S: "W", W: "N" };
  const turnDir = (d, r) => { for (let k = 0; k < r; k++) d = CW[d]; return d; };
  const centre = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const turn = (r, c) => ([x, y]) => { // r quarter-turns clockwise about c (plan y is up)
    let u = x - c[0], v = y - c[1];
    for (let k = 0; k < r; k++) [u, v] = [v, -u];
    return [c[0] + u, c[1] + v];
  };
  function fitIn(b, room) { // the shift that brings a box back inside the room
    const dx = b.x0 < 0 ? -b.x0 : b.x1 > room.w ? room.w - b.x1 : 0;
    const dy = b.y0 < 0 ? -b.y0 : b.y1 > room.d ? room.d - b.y1 : 0;
    return { dx, dy };
  }

  // The room's four inside faces: a point t along the face (t = x on S/N, y on W/E), the inward normal.
  const FACES = {
    S: (room) => ({ at: (t) => [t, 0], a: [1, 0], nIn: [0, 1], len: room.w }),
    N: (room) => ({ at: (t) => [t, room.d], a: [1, 0], nIn: [0, -1], len: room.w }),
    W: (room) => ({ at: (t) => [0, t], a: [0, 1], nIn: [1, 0], len: room.d }),
    E: (room) => ({ at: (t) => [room.w, t], a: [0, 1], nIn: [-1, 0], len: room.d }),
  };
  const WALL_LETTER = { south: "S", north: "N", west: "W", east: "E" };

  // The room door can go in any wall: where it's dragged to (its opening's centre + the offset), it lands on
  // the nearest wall, its opening kept within that wall, hinged on the jamb nearer the wall's start and
  // swinging into the room as built. r bit 1 hinges it on the other jamb, bit 2 swings it out.
  function wallDoor(d, key, o, plan) {
    const room = plan.room, op = plan.openings[0], ow = op.to - op.from;
    const f0 = FACES[WALL_LETTER[op.wall] || "S"](room);
    const base = f0.at((op.from + op.to) / 2);
    const inset = Math.min(d.hinge[0] * f0.a[0] + d.hinge[1] * f0.a[1], d.closed[0] * f0.a[0] + d.closed[1] * f0.a[1]) - op.from;
    const depth = -((d.hinge[0] - base[0]) * f0.nIn[0] + (d.hinge[1] - base[1]) * f0.nIn[1]); // leaf sits in the wall
    const px = Math.max(0, Math.min(room.w, base[0] + o.dx)), py = Math.max(0, Math.min(room.d, base[1] + o.dy));
    const gaps = { S: py, N: room.d - py, W: px, E: room.w - px };
    const wall = Object.keys(gaps).sort((a, b) => gaps[a] - gaps[b])[0], f = FACES[wall](room);
    const t = Math.max(ow / 2, Math.min(f.len - ow / 2, wall === "S" || wall === "N" ? px : py));
    const from = t - ow / 2, w = d.width;
    let hinge = f.at(from + inset);
    hinge = [hinge[0] - f.nIn[0] * depth, hinge[1] - f.nIn[1] * depth];
    let closed = [hinge[0] + f.a[0] * w, hinge[1] + f.a[1] * w];
    if (o.r & 1) [hinge, closed] = [closed, hinge];
    const sw = o.r & 2 ? -1 : 1;
    const open = [hinge[0] + f.nIn[0] * w * sw, hinge[1] + f.nIn[1] * w * sw];
    const c = f.at(t), shift = { dx: c[0] - base[0], dy: c[1] - base[1] };
    // In 3D the door, frame and handle move as one: from the old wall to the new, about the middle of the
    // wall's thickness, mirrored along the wall (other jamb) or across it (other side) for the swing.
    const T = room.wall, mid = (q, ff) => [q[0] - ff.nIn[0] * T / 2, q[1] - ff.nIn[1] * T / 2];
    const o0 = mid(base, f0), o1 = mid(c, f);
    const a1 = f.a.map((v) => v * (o.r & 1 ? -1 : 1)), n1 = f.nIn.map((v) => v * (o.r & 2 ? -1 : 1));
    const A = a1[0] * f0.a[0] + n1[0] * f0.nIn[0], B = a1[0] * f0.a[1] + n1[0] * f0.nIn[1];
    const C = a1[1] * f0.a[0] + n1[1] * f0.nIn[0], D = a1[1] * f0.a[1] + n1[1] * f0.nIn[1];
    const xf = { a: A, b: B, c: C, d: D, tx: o1[0] - (A * o0[0] + B * o0[1]), ty: o1[1] - (C * o0[0] + D * o0[1]) };
    return { key, label: d.label, hinge, closed, open, width: w, s: shift, r: o.r, inWall: true, horiz: wall === "S" || wall === "N",
             objects: d.objects || [], xf, baseWall: WALL_LETTER[op.wall] || "S",
             opening: { ...op, wall, from, to: from + ow }, mode: "wall", wall, moved: !!(shift.dx || shift.dy || o.r) };
  }

  // 3D-only objects (not on the plan): the walls around a moved room door, as blocks with its opening, and the
  // spare front glass for the shower. A block is the engine's 1 m cube placed and stretched (z too); a
  // squashed-to-nothing placement hides an object. The original wall meshes are hidden where blocks stand in.
  const HIDE = { a: 0.001, b: 0, c: 0, d: 0.001, tx: 0, ty: 0, tz: 0, sz: 0.001 };
  const blockXf = (x0, x1, y0, y1, z0, z1) => ({ a: (x1 - x0) / 1000, b: 0, c: 0, d: (y1 - y0) / 1000,
    tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, tz: (z0 + z1) / 2, sz: (z1 - z0) / 1000 });
  function wallBlocks(plan, door) {
    const W = plan.walls, room = plan.room, T = room.wall, out = [];
    if (!W) return out;
    const changed = door && door.opening && (door.wall !== door.baseWall || Math.abs(door.s.dx) + Math.abs(door.s.dy) > 0.5);
    for (const w of ["S", "N", "W", "E"]) {
      const names = ["L", "R", "H"].map((k) => `SM_WallPiece_${w}_${k}`);
      const blocks = changed && (w === door.baseWall || w === door.wall);
      out.push({ objects: [W.objects[w]], ...(blocks ? HIDE : (plan.wallXf && plan.wallXf[w]) || IDENT) });
      if (!blocks) { names.forEach((n) => out.push({ objects: [n], ...((plan.fill && plan.fill[n]) || HIDE) })); continue; }
      const along = w === "S" || w === "N", lo = along ? -T : 0, hi = along ? room.w + T : room.d;
      const band = { S: [-T, 0], N: [room.d, room.d + T], W: [-T, 0], E: [room.w, room.w + T] }[w];
      const box = (a0, a1, z0, z1) => (along ? blockXf(a0, a1, band[0], band[1], z0, z1) : blockXf(band[0], band[1], a0, a1, z0, z1));
      if (w === door.wall) {
        const o = door.opening;
        out.push({ objects: [names[0]], ...box(lo, o.from, 0, W.height) });
        out.push({ objects: [names[1]], ...box(o.to, hi, 0, W.height) });
        out.push({ objects: [names[2]], ...box(o.from, o.to, W.doorHead, W.height) });
      } else {
        out.push({ objects: [names[0]], ...box(lo, hi, 0, W.height) });
        out.push({ objects: [names[1]], ...HIDE }, { objects: [names[2]], ...HIDE });
      }
    }
    return out;
  }
  const FRONT_A = ["SM_Shower_Glass_Front_A", "SM_Shower_Frame_Front_A"];

  // The shower cubicle's walls: the side glass slides across (dx), the front glass in and out (dy). The far
  // corner stays where it is (the shower sits in a corner of the room); the tray, drain and glass stretch to
  // the new size. At least 1000 mm wide (door + return glass) and 700 mm deep.
  function showerFit(base, layout, room) {
    const sb = base.find((i) => i.kind === "shower"), ret = base.find((i) => i.id === "glass_return");
    if (!sb) return null;
    const b = sb.box, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const sideDx = cl(ownOf(layout, "shower-side").dx, -b.x0, b.x1 - 1000 - b.x0);
    const frontDy = cl(ownOf(layout, "shower-front").dy, -b.y0, b.y1 - 700 - b.y0);
    const kx = (b.x1 - b.x0 - sideDx) / (b.x1 - b.x0), ky = (b.y1 - b.y0 - frontDy) / (b.y1 - b.y0);
    const rx0 = ret ? ret.box.x0 : b.x0, kr = (b.x1 - rx0 - sideDx) / (b.x1 - rx0);
    return { sideDx, frontDy, box: { x0: b.x0 + sideDx, x1: b.x1, y0: b.y0 + frontDy, y1: b.y1 },
      tray: ([x, y]) => [b.x1 - (b.x1 - x) * kx, b.y1 - (b.y1 - y) * ky],
      drain: ([x, y]) => [b.x1 - (b.x1 - x) * kx, y],
      side: ([x, y]) => [x + sideDx, b.y1 - (b.y1 - y) * ky], // the side glass: across, and as deep as the shower
      front: ([x, y]) => [b.x1 - (b.x1 - x) * kr, y + frontDy] }; // the front glass: in/out, its far end fixed
  }

  // An affine move (plan mm) read off a point function: p' = [a b; c d] p + [tx, ty]. Unreal applies the same.
  function affine(f, fix = { dx: 0, dy: 0 }) {
    const o = f([0, 0]), ex = f([1000, 0]), ey = f([0, 1000]);
    return { a: (ex[0] - o[0]) / 1000, c: (ex[1] - o[1]) / 1000, b: (ey[0] - o[0]) / 1000, d: (ey[1] - o[1]) / 1000,
             tx: o[0] + fix.dx, ty: o[1] + fix.dy };
  }
  const IDENT = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

  // A room from an uploaded floor plan: the built room (plan.json) made size.w x size.d mm inside, with a
  // size.h mm ceiling. Everything keeps to its side of the room: the shower and all in its corner go with
  // that corner; anything else in the west / south third stays, in the east / north third goes with those
  // walls, in between part-way. The floor and ceiling stretch. The walls slide with what's set into them
  // (the door opening, the shower niche, the slatted niche) and spare tiled pieces fill the gaps; the plain
  // east wall stretches. Items carry `pre` (their shift): the 3D room adds it to their plan moves.
  // shortcut: one template room re-fitted, so a much smaller room can crowd its fittings (drawn as they are,
  // to be dragged apart); a room unlike this one would need its own 3D model.
  function resize(plan, size) {
    const R = plan.room;
    if (!size || !plan.shell) return plan;
    const W = Math.round(num(size.w) || R.w), D = Math.round(num(size.d) || R.d), H = Math.round(num(size.h) || R.ceiling);
    const SX = W - R.w, SY = D - R.d, DZ = H - R.ceiling, T = R.wall;
    if (!SX && !SY && !DZ) return plan;
    const sh = plan.items.find((i) => i.kind === "shower"), sb = sh && box(sh.poly);
    const ramp = (c, len, grow) => grow * Math.max(0, Math.min(1, (c / len - 0.35) / 0.3));
    const shiftOf = (x0, x1, y0, y1) => (sb && x0 >= sb.x0 - 20 && y0 >= sb.y0 - 20 ? { dx: SX, dy: SY }
      : { dx: ramp((x0 + x1) / 2, R.w, SX), dy: ramp((y0 + y1) / 2, R.d, SY) });
    const mv = (s) => ([x, y]) => [Math.round(x + s.dx), Math.round(y + s.dy)];
    // Things that touch or overlap seen from above move as one (the vanity with its basin, taps and mirror; the
    // ledge with the WC and the slatted wall), by where the group is; a group that would run into the shower is
    // pushed clear of it (a smaller room), staying inside the room.
    const isWall = new Set(Object.values(plan.walls.objects));
    const things = [
      ...plan.items.map((i) => { const b = box(i.poly); return { key: `i:${i.id}`, b, z: i.z }; }),
      ...plan.shell.map(({ name, box: [x0, x1, y0, y1, z0, z1] }) => ({ key: `s:${name}`, b: { x0, x1, y0, y1 }, z: [z0, z1] })),
    ].filter((t) => !isWall.has(t.key.slice(2)) && !(t.b.x1 - t.b.x0 > 0.6 * R.w && t.b.y1 - t.b.y0 > 0.6 * R.d) &&
                    !(sb && t.b.x0 >= sb.x0 - 20 && t.b.y0 >= sb.y0 - 20) && t.z[1] > 50); // not walls, floor/ceiling, the shower corner, rugs
    const up = things.map((_, k) => k), root = (k) => (up[k] === k ? k : (up[k] = root(up[k])));
    const touch = (a, b) => a.x0 <= b.x1 + 10 && b.x0 <= a.x1 + 10 && a.y0 <= b.y1 + 10 && b.y0 <= a.y1 + 10;
    for (let a = 0; a < things.length; a++) for (let c = a + 1; c < things.length; c++) if (touch(things[a].b, things[c].b)) up[root(a)] = root(c);
    const groupShift = {}, byRoot = {};
    things.forEach((t, k) => { const g = (byRoot[root(k)] ||= { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, keys: [] });
      g.x0 = Math.min(g.x0, t.b.x0); g.x1 = Math.max(g.x1, t.b.x1); g.y0 = Math.min(g.y0, t.b.y0); g.y1 = Math.max(g.y1, t.b.y1); g.keys.push(t.key); });
    for (const g of Object.values(byRoot)) {
      const s = shiftOf(g.x0, g.x1, g.y0, g.y1);
      if (sb) { // clear of the shower in its corner: back south, or west, whichever is less, not out of the room
        const into = { y: g.y1 + s.dy - (sb.y0 + SY - 40), x: g.x1 + s.dx - (sb.x0 + SX - 40) }; // 40 mm short of its glass
        const overlaps = into.y > 0 && into.x > 0 && g.x0 + s.dx < sb.x1 + SX && g.y0 + s.dy < sb.y1 + SY;
        if (overlaps) {
          if (into.y <= into.x && g.y0 + s.dy - into.y >= 0) s.dy -= into.y;
          else if (g.x0 + s.dx - into.x >= 0) s.dx -= into.x;
        }
      }
      for (const k of g.keys) groupShift[k] = s;
    }
    const shiftFor = (key, x0, x1, y0, y1) => groupShift[key] || shiftOf(x0, x1, y0, y1);
    const items = plan.items.map((i) => { const b = box(i.poly), s = shiftFor(`i:${i.id}`, b.x0, b.x1, b.y0, b.y1); return { ...i, poly: i.poly.map(mv(s)), pre: s }; });
    const doors = plan.doors.map((d) => {
      // The room door keeps its distance from the west end (the south wall goes with it); the shower door its corner.
      const s = d.hinge[1] < 0 ? { dx: 0, dy: 0 } : shiftOf(Math.min(d.hinge[0], d.closed[0]), Math.max(d.hinge[0], d.closed[0]), d.hinge[1], d.closed[1]);
      return { ...d, hinge: mv(s)(d.hinge), closed: mv(s)(d.closed), open: mv(s)(d.open), pre: s };
    });
    const top = plan.walls.height, wallTop = top + Math.max(0, DZ);
    // The 3D room's other objects: plan-mm placements with height (tz) and stretch up (sz).
    const xf3d = {};
    const ex = (e) => (e > R.w / 2 ? e + SX : e), ey = (e) => (e > R.d / 2 ? e + SY : e);
    for (const { name, box: [x0, x1, y0, y1, z0] } of plan.shell) {
      const tz = z0 >= 2700 ? DZ : 0;
      if (x1 - x0 > 0.6 * R.w && y1 - y0 > 0.6 * R.d) { // floor and ceiling: stretched to the new walls
        const a = (ex(x1) - ex(x0)) / (x1 - x0), d = (ey(y1) - ey(y0)) / (y1 - y0);
        xf3d[name] = { a, b: 0, c: 0, d, tx: ex(x0) - a * x0, ty: ey(y0) - d * y0, tz, sz: 1 };
      } else {
        const s = shiftFor(`s:${name}`, x0, x1, y0, y1);
        xf3d[name] = { ...IDENT, tx: s.dx, ty: s.dy, tz, sz: 1 };
      }
    }
    // A light goes with the fitting it's in or on (the mirror's ring, the vanity, a niche, a downlight), so they stay
    // together; one on its own (the coves) by where it is.
    const near = (v, lo, hi) => v >= lo - 60 && v <= hi + 60;
    for (const [name, [x, y, z]] of Object.entries(plan.lights || {})) {
      const host = plan.shell.find(({ name: n, box: b }) => !isWall.has(n) && xf3d[n].a === 1 && xf3d[n].d === 1 && near(x, b[0], b[1]) && near(y, b[2], b[3]) && near(z, b[4], b[5]));
      const item = !host && items.find((i) => { const b = box(i.poly); return near(x, b.x0 - i.pre.dx, b.x1 - i.pre.dx) && near(y, b.y0 - i.pre.dy, b.y1 - i.pre.dy) && near(z, i.z[0], i.z[1]); });
      const s = host ? { dx: xf3d[host.name].tx, dy: xf3d[host.name].ty } : item ? item.pre : shiftOf(x, x, y, y);
      xf3d[name] = { ...IDENT, tx: s.dx, ty: s.dy, tz: z >= 2700 ? DZ : 0, sz: 1 };
    }
    const wo = plan.walls.objects, at = (tx, ty, extra) => ({ ...IDENT, tx, ty, tz: 0, sz: 1, ...extra });
    const wallXf = { S: at(0, 0), N: at(SX, SY), W: at(0, SY), E: at(SX, 0, { d: D / R.d }) };
    for (const w of "SNWE") xf3d[wo[w]] = wallXf[w];
    // Spare tiled pieces: where a sliding wall no longer reaches its corner, and above the walls for a taller room.
    const fill = {};
    const piece = (n, x0, x1, y0, y1, z0, z1) => { if (x1 - x0 > 1 && y1 - y0 > 1 && z1 - z0 > 1) fill[n] = blockXf(x0, x1, y0, y1, z0, z1); };
    piece("SM_WallPiece_S_R", R.w + T, W + T, -T, 0, 0, top);
    piece("SM_WallPiece_N_L", -T, -T + SX, D, D + T, 0, top);
    piece("SM_WallPiece_W_L", -T, 0, 0, SY, 0, top);
    piece("SM_WallPiece_S_H", -T, W + T, -T, 0, top, wallTop);
    piece("SM_WallPiece_N_H", -T, W + T, D, D + T, top, wallTop);
    piece("SM_WallPiece_W_H", -T, 0, 0, D, top, wallTop);
    piece("SM_WallPiece_E_H", W, W + T, 0, D, top, wallTop);
    return { ...plan, room: { ...R, w: W, d: D, ceiling: H }, items, doors,
             openings: plan.openings.map((o) => ({ ...o })), // the door opening stays with the door (no shift)
             walls: { ...plan.walls, height: wallTop }, xf3d, wallXf, fill, resized: { w: W, d: D, h: H } };
  }
  // The room door's layout offset ("door-0") that puts it where an uploaded plan has it: on wall S / N / W / E,
  // centred `at` mm from that wall's west (S, N) or south (W, E) end.
  function doorLayout(plan, door) {
    const room = plan.room, op = plan.openings[0];
    const base = FACES[WALL_LETTER[op.wall] || "S"](room).at((op.from + op.to) / 2);
    const p = FACES[door.wall](room).at(door.at);
    return { dx: Math.round(p[0] - base[0]), dy: Math.round(p[1] - base[1]) };
  }
  // A plan-mm move with a shift applied first (an item's place in the resized room): p -> M (p + s) + t.
  const withPre = (xf, s) => (s ? { ...xf, tx: xf.tx + xf.a * s.dx + xf.b * s.dy, ty: xf.ty + xf.c * s.dx + xf.d * s.dy } : xf);

  // A door in its 2D state: r bit 1 hinges it on the other jamb, bit 2 swings it to the other side. The room
  // door goes in any wall (wallDoor); the shower door slides along the shower front, kept within it, and goes
  // with the shower's walls (pre).
  function doorAt(d, k, layout, plan, showerBox, pre = { dx: 0, dy: 0 }) {
    const key = `door-${k}`, o = ownOf(layout, key), w = d.width;
    const inWallDoor = d.hinge[1] < 0 || d.hinge[0] < 0 || d.hinge[1] > plan.room.d || d.hinge[0] > plan.room.w;
    if (inWallDoor && plan.openings[0]) return wallDoor(d, key, o, plan);
    const ax = (d.closed[0] - d.hinge[0]) / w, ay = (d.closed[1] - d.hinge[1]) / w;
    let nx = (d.open[0] - d.hinge[0]) / w, ny = (d.open[1] - d.hinge[1]) / w;
    let h = [d.hinge[0] + pre.dx, d.hinge[1] + pre.dy], c = [d.closed[0] + pre.dx, d.closed[1] + pre.dy];
    if (o.r & 1) [h, c] = [c, h];
    if (o.r & 2) [nx, ny] = [-nx, -ny];
    // Range along the door's line: the room's wall for a door in a wall, else the shower's front.
    const inWall = d.hinge[1] < 0 || d.hinge[0] < 0 || d.hinge[1] > plan.room.d || d.hinge[0] > plan.room.w;
    const horiz = Math.abs(ax) > Math.abs(ay);
    const [lo, hi] = inWall ? [0, horiz ? plan.room.w : plan.room.d]
      : showerBox ? (horiz ? [showerBox.x0 + 15, showerBox.x1 - 10] : [showerBox.y0 + 15, showerBox.y1 - 10]) : [-1e9, 1e9];
    // Kept in range by its opening in the wall (a few mm wider than the leaf), else by the leaf itself.
    const op = inWall && horiz && plan.openings[0];
    const p0 = op ? op.from : horiz ? Math.min(h[0], c[0]) : Math.min(h[1], c[1]), p1 = op ? op.to : p0 + w;
    let t = o.dx * ax + o.dy * ay; // only the along-the-line part counts
    t = Math.max(lo - p0, Math.min(hi - p1, t));
    const s = { dx: ax * t, dy: ay * t };
    const sh = (p) => [p[0] + s.dx, p[1] + s.dy];
    const hinge = sh(h), closed = sh(c), open = [hinge[0] + nx * w, hinge[1] + ny * w];
    return { key, label: d.label, hinge, closed, open, width: w, s, r: o.r, inWall, horiz, objects: d.objects || [],
             xf: { ...IDENT, tx: pre.dx + s.dx, ty: pre.dy + s.dy }, // in 3D the glass door moves; its swing is plan only
             mode: "slide", wall: horiz ? "S" : "W", moved: !!(t || o.r || pre.dx || pre.dy) };
  }

  // The items on plan for this configuration, each moved (turned, shifted, kept in the room) BEFORE its box is
  // taken, so every dimension, clearance, tag and area below follows the move. Linked items: the basin stands
  // on the vanity and goes with it; a deck tap goes with the basin (and so the vanity); a wall tap (above
  // 900 mm) only slides along its wall with where the basin went. Each item's back turns with it, so "clear
  // in front" knows which way is front.
  function prepare(plan, config, layout = {}) {
    const room = plan.room;
    const base = plan.items
      .filter((i) => !i.category || (config[i.category] || "A") === i.option)
      .map((i) => ({ ...i, box: box(i.poly), key: keyOf(i), mode: moveMode(i) }));
    const baseOcc = base.filter((i) => OCCUPIES.has(i.kind));
    const find = (k) => base.find((i) => i.key === k);
    const SH = showerFit(base, layout, room);
    const showerRole = (i) => SH && ({ shower: SH.tray, drain: SH.drain, glass_fixed: SH.side, glass_return: SH.front }[i.id]);
    // An item's own move: turn about its centre, then whatever it stands on, then its own shift (world mm).
    const moveOf = (i) => {
      if (!i) return { f: (p) => p, r: 0 };
      const o = ownOf(layout, i.key);
      if (i.mode === "slide") { const s = along(wallOf(i.box, room), o); return { f: ([x, y]) => [x + s.dx, y + s.dy], r: 0, slide: true }; }
      if (i.mode !== "free") return { f: (p) => p, r: 0 };
      const t = turn(o.r, centre(i.box));
      return { f: (p) => { const q = t(p); return [q[0] + o.dx, q[1] + o.dy]; }, r: o.r, rot: t, o };
    };
    const vanity = moveOf(find("vanity")), basinItem = find("washbasin");
    const basinFull = (() => { // the basin's full move (its own, on top of the vanity's)
      const b = moveOf(basinItem);
      if (!b.rot) return vanity;
      return { f: (p) => { const q = vanity.f(b.rot(p)); return [q[0] + b.o.dx, q[1] + b.o.dy]; }, r: b.r + vanity.r };
    })();
    const fullOf = (i) => {
      const sf = showerRole(i);
      if (sf) return { f: sf, r: 0, shower: true };
      if (!i.mode) return null;
      const m = moveOf(i);
      if (i.category === "washbasin") return basinFull;
      if (i.category === "tap") {
        if (i.z[0] > 900) { // wall tap: only the along-the-wall part of where the basin went
          const c = centre(basinItem ? basinItem.box : i.box), to = basinFull.f(c);
          const d = along(wallOf(i.box, room), { dx: to[0] - c[0], dy: to[1] - c[1] });
          return { f: (p) => { const q = m.f(p); return [q[0] + d.dx, q[1] + d.dy]; }, r: 0 };
        }
        return { f: (p) => basinFull.f(m.f(p)), r: basinFull.r }; // deck tap: rides on the basin
      }
      return m;
    };
    const items = base.map((i) => {
      const back = i.kind === "shower" ? null : backOf(i, baseOcc, room);
      const m = fullOf(i);
      let poly = m ? i.poly.map((p) => m.f(p)) : i.poly, b = box(poly);
      const fix = m && !m.shower ? fitIn(b, room) : { dx: 0, dy: 0 };
      if (fix.dx || fix.dy) { poly = poly.map(([x, y]) => [x + fix.dx, y + fix.dy]); b = shiftBox(b, fix); }
      const r = m ? m.r % 4 : 0;
      const moved = !!m && (r !== 0 || Math.abs(b.x0 - i.box.x0) > 0.5 || Math.abs(b.y0 - i.box.y0) > 0.5);
      return { ...i, back: back && turnDir(back, r), turned: r, wall: wallOf(i.box, room), baseBox: i.box, fix,
               off: { dx: b.x0 - i.box.x0, dy: b.y0 - i.box.y0 }, moved, xf: m ? affine(m.f, fix) : IDENT,
               poly: moved ? poly.map(([x, y]) => [Math.round(x), Math.round(y)]) : i.poly, box: moved ? b : i.box };
    });
    // Doors, the opening in the wall, and the shower front's glass around its door.
    const shower = items.find((i) => i.kind === "shower");
    const doors = plan.doors.map((d, k) => doorAt(d, k, layout, plan, shower && shower.box,
      SH ? { dx: SH.sideDx, dy: SH.frontDy } : undefined));
    const openings = plan.openings.map((op, k) => {
      const d = doors.find((x) => x.opening);
      return k === 0 && d ? d.opening : { ...op, wall: WALL_LETTER[op.wall] || "S" };
    });
    // A door moved into a wall where something stands against it (the ledge, the vanity...): drawn red.
    for (const d of doors.filter((x) => x.opening && x.moved)) {
      const o = d.opening, along = o.wall === "S" || o.wall === "N";
      d.clash = items.some((i) => OCCUPIES.has(i.kind) && i.kind !== "glass" &&
        { S: i.box.y0 <= TOUCH, N: i.box.y1 >= room.d - TOUCH, W: i.box.x0 <= TOUCH, E: i.box.x1 >= room.w - TOUCH }[o.wall] &&
        (along ? i.box.x0 < o.to && i.box.x1 > o.from : i.box.y0 < o.to && i.box.y1 > o.from));
    }
    const sd = doors.find((d) => !d.inWall), gr = items.findIndex((i) => i.id === "glass_return");
    let gone = null; // objects shrunk away in 3D (the return glass when the door slid over all of it)
    let frontA = null; // where the spare front glass goes in 3D, when the door leaves a gap on its left
    if (sd && gr >= 0 && shower && Math.abs(sd.s.dx) > 0.5) {
      const g = items[gr], [y0, y1] = [g.box.y0, g.box.y1], gap = 40, ob = g.baseBox;
      const dx0 = Math.min(sd.hinge[0], sd.closed[0]), dx1 = Math.max(sd.hinge[0], sd.closed[0]);
      const seg = (a, b, id) => ({ ...g, id, poly: [[a, y0], [b, y0], [b, y1], [a, y1]], box: { x0: a, x1: b, y0, y1 } });
      const parts = [];
      // The glass left of the door is drawn on the plan only (the 3D room has one return panel: right of it).
      if (dx0 - gap - (shower.box.x0 + 10) > 60) { // the spare front panel and frame fill this in 3D
        const l = seg(shower.box.x0 + 10, dx0 - gap, "glass_front_a"), k = (l.box.x1 - l.box.x0) / (ob.x1 - ob.x0);
        frontA = withPre({ a: k, b: 0, c: 0, d: 1, tx: l.box.x0 - ob.x0 * k, ty: g.xf.ty }, g.pre);
        parts.push({ ...l, key: "glass_front_a", mode: null, objects: [] });
      }
      if (g.box.x1 - (dx1 + gap) > 60) {
        const r = seg(dx1 + gap, g.box.x1, "glass_return"), k = (r.box.x1 - r.box.x0) / (ob.x1 - ob.x0);
        parts.push({ ...r, xf: { a: k, b: 0, c: 0, d: 1, tx: r.box.x0 - ob.x0 * k, ty: g.xf.ty } });
      } else gone = { objects: g.objects, xf: withPre({ a: 0.001, b: 0, c: 0, d: 1, tx: ob.x1 * 0.999, ty: g.xf.ty }, g.pre) };
      items.splice(gr, 1, ...parts);
    }
    // A moved item drawn red while it overlaps something it didn't overlap in the 3D room.
    const occ = items.filter((i) => OCCUPIES.has(i.kind));
    for (const i of items) {
      if (!i.moved || !OCCUPIES.has(i.kind)) continue;
      i.clash = occ.some((o) => o !== i && o.baseBox && overlaps(i.box, o.box) && !overlaps(i.baseBox, o.baseBox) &&
                                !(i.category === "tap" && o.category === "washbasin"));
    }
    const extra = [{ objects: FRONT_A, ...(frontA || HIDE) }, ...wallBlocks(plan, doors.find((d) => d.opening))];
    return { room, items, occ, doors, openings, shower: SH, gone, extra };
  }

  // Every object's move for the 3D room: the chosen models and, so a swap is instant, every other model of
  // each fitting as if it were chosen. [{ objects: [mesh names], a, b, c, d, tx, ty }] in plan mm; the
  // control server turns them into Unreal positions. Unmoved objects come back to where they were built.
  function moves3d(plan, config, layout = {}) {
    const out = [], seen = new Set();
    const push = (objects, xf) => {
      const o = (objects || []).filter((n) => !seen.has(n));
      o.forEach((n) => seen.add(n));
      if (o.length) out.push({ ...xf, objects: o });
    };
    const p = prepare(plan, config, layout);
    for (const i of p.items) push(i.objects, withPre(i.xf, i.pre));
    p.doors.forEach((d, k) => push(d.objects, withPre(d.xf, plan.doors[k].pre))); // the room door moves with its frame; wallBlocks cut its new opening
    for (const e of p.extra) push(e.objects, e);
    if (p.gone) push(p.gone.objects, p.gone.xf);
    for (const i of plan.items) {
      if (!i.category || seen.has((i.objects || [])[0])) continue;
      const q = prepare(plan, { ...config, [i.category]: i.option }, layout);
      const it = q.items.find((x) => x.category === i.category);
      if (it) push(it.objects, withPre(it.xf, it.pre));
    }
    // The rest of the room (floor, ceiling, props, lights): where a resized room puts them, else as built.
    const rest = { ...IDENT, tz: 0, sz: 1 };
    for (const s of plan.shell || []) push([s.name], (plan.xf3d && plan.xf3d[s.name]) || rest);
    for (const n of Object.keys(plan.lights || {})) push([n], (plan.xf3d && plan.xf3d[n]) || rest);
    return out;
  }

  // Clear distance in front of an item (from the side opposite its back), or null.
  function frontClear(item, occ, room) {
    if (!item.back) return null;
    const f = sweep(item, OPP[item.back], occ, room);
    return f.t < Infinity ? f : null;
  }

  // Where an item lands when dropped or turned: its own { dx, dy, r }, kept in the room, its back snapped
  // flush to a wall or a built-in within 50 mm. Returns what to store in layout. Doors: kept on their line.
  function place(plan, config, layout, key, o) {
    if (key === "camera") return camPlace(plan.room, o);
    const r = ((Math.round(num(o.r)) % 4) + 4) % 4;
    const p = prepare(plan, config, { ...layout, [key]: { ...o, r } });
    const door = p.doors.find((d) => d.key === key);
    if (door) return { dx: Math.round(door.s.dx), dy: Math.round(door.s.dy), r };
    if (key === "shower-side" && p.shower) return { dx: Math.round(p.shower.sideDx), dy: 0, r: 0 };
    if (key === "shower-front" && p.shower) return { dx: 0, dy: Math.round(p.shower.frontDy), r: 0 };
    const i = p.items.find((x) => x.key === key && x.mode);
    if (!i) return null;
    const asked = i.mode === "slide" ? along(i.wall, o) : o;
    let res = { dx: asked.dx + i.fix.dx, dy: asked.dy + i.fix.dy }; // what prepare had to pull back into the room
    if (i.mode === "free") { // snap the back (or, with no back, the nearest side) flush within 50 mm
      const dirs = i.back ? [i.back] : Object.keys(DIRS);
      let best = null;
      for (const d of dirs) {
        const t = sweep(i, d, p.occ, p.room).t;
        if (t > 0.5 && t < 50 && (!best || t < best[1])) best = [d, t];
      }
      if (best) res = { dx: res.dx + DIRS[best[0]][0] * best[1], dy: res.dy + DIRS[best[0]][1] * best[1] };
    }
    return { dx: Math.round(res.dx), dy: Math.round(res.dy), r: i.mode === "free" ? r : 0 };
  }

  // A layout with one key set (all zero removes the key, so "nothing moved" is {}).
  function withOff(layout, key, o) {
    const next = { ...layout };
    if (o && (o.dx || o.dy || o.r)) next[key] = o.r ? { dx: o.dx, dy: o.dy, r: o.r } : { dx: o.dx, dy: o.dy };
    else delete next[key];
    return next;
  }

  window.InhabitPlanCore = {
    TOUCH, DIRS, OPP, CAMERA, num, box, inside, cast, sweep, raster, along, ownOf, camPlace,
    prepare, frontClear, place, withOff, doorAt, resize, doorLayout, moves3d,
  };
})();

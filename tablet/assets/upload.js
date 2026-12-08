// "Upload a floor plan": a PDF (or a picture) of one room goes to the control server's POST /floorplan, which
// reads it with XPLOR's model (tools/floorplan/read_plan.py): the room's inside size and its door. The size is
// shown to check (and correct), the ceiling height asked for (no plan has it), then {"type":"room"} goes out
// through opts.send and every screen and the 3D room take the new size. Shared by the PC display and the phone.
//   InhabitUpload.open({ base: "http://host:8787", send(room) {...}, current: room | null })
(function () {
  const LIMITS = { w: [1800, 6000], d: [1500, 5000], h: [2100, 3600] }; // as the server checks (schema/layout/room.schema.json)
  const WALLS = { S: "south (bottom) wall", N: "north (top) wall", W: "west (left) wall", E: "east (right) wall" };
  const FROM = { S: "west", N: "west", W: "south", E: "south" };
  let box = null;

  function el(tag, attrs = {}, text) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function open(opts) {
    close();
    box = el("div", { class: "inhabit-upload", role: "dialog", "aria-modal": "true", "aria-labelledby": "upTitle" });
    const card = el("div", { class: "up-card" });
    box.appendChild(card);
    document.body.appendChild(box);
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    pick(card, opts);
  }

  function close() { if (box) { box.remove(); box = null; } }

  // Step 1: choose the file.
  function pick(card, opts, message) {
    card.replaceChildren();
    card.append(el("h2", { id: "upTitle" }, "Upload a floor plan"),
      el("p", { class: "up-sub" }, "A PDF or picture of one room, drawn to scale (with a 1:N scale note, or its dimensions written on it). The room is rebuilt to its size, in 2D and in 3D."));
    if (message) card.append(el("p", { class: "up-error", role: "alert" }, message));
    const input = el("input", { type: "file", accept: ".pdf,application/pdf,image/png,image/jpeg", id: "upFile", class: "up-file" });
    const label = el("label", { for: "upFile", class: "up-drop" });
    label.append(el("strong", {}, "Choose a PDF"), el("span", {}, "or drop it here"));
    label.addEventListener("dragover", (e) => { e.preventDefault(); label.classList.add("over"); });
    label.addEventListener("dragleave", () => label.classList.remove("over"));
    label.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) read(card, opts, e.dataTransfer.files[0]); });
    input.onchange = () => { if (input.files[0]) read(card, opts, input.files[0]); };
    const row = el("div", { class: "up-actions" });
    if (opts.current) {
      const back = el("button", { type: "button", class: "up-ghost" }, "Back to the original room");
      back.onclick = () => { opts.send(null); close(); };
      row.append(back);
    }
    const cancel = el("button", { type: "button", class: "up-ghost" }, "Cancel");
    cancel.onclick = close;
    row.append(cancel);
    card.append(input, label, row);
    label.focus();
  }

  // Step 2: the server reads it (XPLOR's model, about 15 s on the CPU).
  async function read(card, opts, file) {
    card.replaceChildren(el("h2", { id: "upTitle" }, "Reading the plan…"),
      el("p", { class: "up-sub" }, `${file.name}: finding the walls, the room and the door. About 15 seconds.`),
      el("div", { class: "up-spin", "aria-hidden": "true" }));
    const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
    let out;
    try {
      const r = await fetch(`${opts.base}/floorplan`, { method: "POST", headers: { "Content-Type": type }, body: file });
      out = await r.json();
    } catch {
      out = { error: "Can't reach the control server." };
    }
    if (!box) return; // closed while reading
    if (out.error) return pick(card, opts, out.error);
    confirm(card, opts, out, file.name);
  }

  // Step 3: check the size, give the height, build.
  function confirm(card, opts, out, name) {
    card.replaceChildren();
    card.append(el("h2", { id: "upTitle" }, "Check the room"));
    const img = el("img", { class: "up-preview", alt: `${name}, as read: walls red, room yellow, door green; the room's inside outlined` });
    img.src = out.preview;
    card.append(img, el("p", { class: "up-sub" }, `Sizes from ${out.scale}. Change any that are wrong.`));
    const form = el("form", { class: "up-form", novalidate: "" });
    const field = (key, label, value, hint) => {
      const id = `up_${key}`, f = el("div", { class: "up-field" });
      const input = el("input", { id, name: key, type: "number", inputmode: "numeric", min: LIMITS[key][0], max: LIMITS[key][1], step: 10, required: "" });
      if (value) input.value = value;
      f.append(el("label", { for: id }, label), input, el("small", {}, hint));
      form.append(f);
      return input;
    };
    const w = field("w", "Width, inside (mm)", out.w, "West to east wall");
    const d = field("d", "Depth, inside (mm)", out.d, "South to north wall");
    const h = field("h", "Ceiling height (mm)", "", "Not on a floor plan: measure it or ask. Most are 2400–3000.");
    h.placeholder = "e.g. 2700";
    if (out.door) {
      card.dataset.door = JSON.stringify(out.door);
      form.append(el("p", { class: "up-door" }, `Door: on the ${WALLS[out.door.wall]}, its middle ${out.door.at} mm from the ${FROM[out.door.wall]} corner (${out.door.width} mm wide on the plan).`));
    } else {
      form.append(el("p", { class: "up-door" }, "No door found: it stays where it is now (drag it on the 2D plan)."));
    }
    const err = el("p", { class: "up-error", role: "alert" });
    const row = el("div", { class: "up-actions" });
    const again = el("button", { type: "button", class: "up-ghost" }, "Another file");
    again.onclick = () => pick(card, opts);
    const build = el("button", { type: "submit", class: "up-go" }, "Build this room");
    row.append(again, build);
    form.append(err, row);
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = { w: +w.value, d: +d.value, h: +h.value };
      const bad = Object.keys(v).find((k) => !(v[k] >= LIMITS[k][0] && v[k] <= LIMITS[k][1]));
      if (bad) {
        err.textContent = { w: "Width", d: "Depth", h: "Ceiling height" }[bad] + ` must be ${LIMITS[bad][0]}–${LIMITS[bad][1]} mm.`;
        ({ w, d, h })[bad].focus();
        return;
      }
      const room = { ...v };
      if (out.door && out.door.at <= (out.door.wall === "S" || out.door.wall === "N" ? v.w : v.d)) room.door = { wall: out.door.wall, at: out.door.at };
      opts.send(room);
      close();
    };
    card.append(form);
    h.focus();
  }

  window.InhabitUpload = { open, close };
})();

"use strict";

(function () {
  const { geometry, grading, magazines, clients, PAGE, CANVAS } = globalThis.PasteUp;
  const $ = (id) => document.getElementById(id);

  const SAVE_KEY = "paste-up-save-1";
  const DETAIL = 2; // drawing pixels per game unit
  const MIN_CUT = 150; // smallest cutout, in square units
  const MIN_SCALE = 0.3;
  const MAX_SCALE = 3;
  const STARTING_MAGAZINES = ["homebody"];

  const client = clients[0];
  const pageCtx = $("page").getContext("2d");
  const collageCtx = $("collage").getContext("2d");

  let owned = [...STARTING_MAGAZINES];
  // Bottom to top. Each piece: { mag, page, points, ox, oy, x, y, rotation, scale, flip }
  // points are relative to the piece's middle, which sat at (ox, oy) on the page.
  let pieces = [];
  let selected = -1;
  let history = [];
  let magazine = owned[0];
  let pageIndex = 0;
  let lasso = null;
  let drag = null;

  // ---------- Saving ----------

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ owned, pieces }));
    } catch {
      // Storage can be off or full. The game still works, it just won't be saved.
    }
  }

  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!data) return;
      owned = data.owned.filter((id) => magazines[id]);
      pieces = data.pieces.filter((p) => owned.includes(p.mag) && magazines[p.mag].pages[p.page]);
    } catch {
      owned = [...STARTING_MAGAZINES];
      pieces = [];
    }
    if (!owned.length) owned = [...STARTING_MAGAZINES];
  }

  // ---------- Images ----------

  function makeCanvas(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  const pageCache = new Map();
  function pageImage(mag, index) {
    const key = `${mag}/${index}`;
    if (!pageCache.has(key)) {
      const canvas = makeCanvas(PAGE.w * DETAIL, PAGE.h * DETAIL);
      const ctx = canvas.getContext("2d");
      ctx.scale(DETAIL, DETAIL);
      magazines[mag].pages[index](ctx);
      pageCache.set(key, canvas);
    }
    return pageCache.get(key);
  }

  const photo = makeCanvas(CANVAS.w, CANVAS.h);
  const partMap = new Int8Array(CANVAS.w * CANVAS.h).fill(-1);

  function preparePhoto() {
    const ctx = photo.getContext("2d", { willReadFrequently: true });
    const map = makeCanvas(CANVAS.w, CANVAS.h).getContext("2d");
    client.parts.forEach((part, i) => {
      ctx.fillStyle = part.color;
      part.outline(ctx);
      ctx.fill();
      map.fillStyle = `rgb(${(i + 1) * 20} 0 0)`;
      part.outline(map);
      map.fill();
    });
    client.drawDetails(ctx);
    const data = map.getImageData(0, 0, CANVAS.w, CANVAS.h).data;
    for (let i = 0; i < partMap.length; i++) partMap[i] = Math.round(data[i * 4] / 20) - 1;
  }

  function drawPhoto(id) {
    $(id).getContext("2d").drawImage(photo, 0, 0);
  }

  function drawPortrait(id, mood) {
    const ctx = $(id).getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    client.drawPortrait(ctx, mood);
    $(id).setAttribute("aria-label", client.name);
  }

  // ---------- Drawing the desk ----------

  function trace(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
  }

  function drawPiece(ctx, piece, paperEdge) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    ctx.scale(piece.scale * (piece.flip ? -1 : 1), piece.scale);
    trace(ctx, piece.points);
    if (paperEdge) {
      ctx.save();
      ctx.shadowColor = "rgb(0 0 0 / 45%)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = ctx.strokeStyle = "#fffdf6";
      ctx.lineWidth = 2.5 / piece.scale;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    ctx.clip();
    ctx.drawImage(pageImage(piece.mag, piece.page), -piece.ox, -piece.oy, PAGE.w, PAGE.h);
    ctx.restore();
  }

  function drawCollage(ctx) {
    ctx.setTransform(DETAIL, 0, 0, DETAIL, 0, 0);
    ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
    pieces.forEach((piece) => drawPiece(ctx, piece, true));
  }

  // The handle sits on a corner, but is kept inside the canvas so it can always be reached.
  function handleAt(piece) {
    const box = geometry.bounds(piece.points);
    const [x, y] = geometry.toCanvas(piece, [box.x + box.w, box.y + box.h]);
    return [Math.min(CANVAS.w - 14, Math.max(14, x)), Math.min(CANVAS.h - 14, Math.max(14, y))];
  }

  function outline(ctx, points) {
    trace(ctx, points);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "#1d2622";
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function renderCollage() {
    drawCollage(collageCtx);
    const piece = pieces[selected];
    if (piece) {
      outline(collageCtx, piece.points.map((p) => geometry.toCanvas(piece, p)));
      const [x, y] = handleAt(piece);
      collageCtx.beginPath();
      collageCtx.arc(x, y, 10, 0, Math.PI * 2);
      collageCtx.fillStyle = "#b5342e";
      collageCtx.fill();
      collageCtx.lineWidth = 2.5;
      collageCtx.strokeStyle = "#fff";
      collageCtx.stroke();
    }
    document.querySelectorAll("[data-piece]").forEach((button) => (button.disabled = !piece));
    $("undo").disabled = !history.length;
    $("submit").disabled = !pieces.length;
  }

  function renderPage() {
    const { title, pages } = magazines[magazine];
    pageCtx.setTransform(DETAIL, 0, 0, DETAIL, 0, 0);
    pageCtx.drawImage(pageImage(magazine, pageIndex), 0, 0, PAGE.w, PAGE.h);
    if (lasso && lasso.length > 1) outline(pageCtx, lasso);
    $("page").setAttribute("aria-label", `${title}, page ${pageIndex + 1}. Draw around something to cut it out.`);
    $("page-number").textContent = `${pageIndex + 1} of ${pages.length}`;
    $("prev-page").disabled = pageIndex === 0;
    $("next-page").disabled = pageIndex === pages.length - 1;
  }

  function renderTabs() {
    $("tabs").replaceChildren(
      ...owned.map((id) => {
        const button = document.createElement("button");
        button.textContent = magazines[id].title;
        button.setAttribute("aria-pressed", String(id === magazine));
        button.onclick = () => {
          magazine = id;
          pageIndex = 0;
          renderTabs();
          renderPage();
          [...$("tabs").children][owned.indexOf(id)].focus();
        };
        return button;
      })
    );
    $("collection").textContent = `Your collection: ${owned.map((id) => magazines[id].title).join(", ")}`;
  }

  function hint(message) {
    $("hint").textContent = message;
  }

  // ---------- Changing the collage ----------

  // Pieces are replaced rather than altered, so old lists can be kept for undo.
  function remember(previous = pieces) {
    history.push(previous);
    if (history.length > 100) history.shift();
  }

  function replaceSelected(changes) {
    const next = { ...pieces[selected], ...changes };
    next.x = Math.min(CANVAS.w, Math.max(0, next.x));
    next.y = Math.min(CANVAS.h, Math.max(0, next.y));
    next.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale));
    pieces = pieces.map((p, i) => (i === selected ? next : p));
  }

  function changed() {
    save();
    renderCollage();
  }

  function moveInStack(to) {
    if (to < 0 || to >= pieces.length) return;
    const next = [...pieces];
    next.splice(to, 0, next.splice(selected, 1)[0]);
    pieces = next;
    selected = to;
  }

  const TURN = Math.PI / 24;
  const pieceActions = {
    smaller: (p) => replaceSelected({ scale: p.scale / 1.1 }),
    larger: (p) => replaceSelected({ scale: p.scale * 1.1 }),
    left: (p) => replaceSelected({ rotation: p.rotation - TURN }),
    right: (p) => replaceSelected({ rotation: p.rotation + TURN }),
    flip: (p) => replaceSelected({ flip: !p.flip }),
    forward: () => moveInStack(selected + 1),
    back: () => moveInStack(selected - 1),
    remove: () => {
      pieces = pieces.filter((_, i) => i !== selected);
      selected = -1;
    },
  };

  function act(name) {
    const piece = pieces[selected];
    if (!piece) return;
    const previous = pieces;
    pieceActions[name](piece);
    if (pieces !== previous) remember(previous);
    changed();
  }

  function undo() {
    if (!history.length || drag) return;
    pieces = history.pop();
    selected = -1;
    changed();
  }

  // ---------- Pointer input ----------

  function pointIn(canvas, event, size) {
    const box = canvas.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * size.w,
      ((event.clientY - box.top) / box.height) * size.h,
    ];
  }

  function pagePoint(event) {
    const [x, y] = pointIn($("page"), event, PAGE);
    return [Math.min(PAGE.w, Math.max(0, x)), Math.min(PAGE.h, Math.max(0, y))];
  }

  $("page").addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    $("page").setPointerCapture(event.pointerId);
    lasso = [pagePoint(event)];
  });

  $("page").addEventListener("pointermove", (event) => {
    if (!lasso || !event.isPrimary) return;
    const point = pagePoint(event);
    const last = lasso[lasso.length - 1];
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 2) return;
    lasso.push(point);
    renderPage();
  });

  $("page").addEventListener("pointerup", (event) => {
    if (!lasso || !event.isPrimary) return;
    const points = lasso;
    lasso = null;
    renderPage();
    cut(points);
  });

  $("page").addEventListener("pointercancel", () => {
    lasso = null;
    renderPage();
  });

  function cut(points) {
    if (points.length < 3 || geometry.area(points) < MIN_CUT) {
      hint("That snip was too small. Hold down and draw all the way around something.");
      return;
    }
    const box = geometry.bounds(points);
    const ox = box.x + box.w / 2;
    const oy = box.y + box.h / 2;
    remember();
    pieces = [
      ...pieces,
      {
        mag: magazine,
        page: pageIndex,
        points: points.map(([x, y]) => [+(x - ox).toFixed(1), +(y - oy).toFixed(1)]),
        ox, oy,
        x: CANVAS.w / 2,
        y: CANVAS.h / 2,
        rotation: 0,
        scale: 1,
        flip: false,
      },
    ];
    selected = pieces.length - 1;
    hint("Drag the cutout into place. Drag its red handle to resize and turn it.");
    changed();
  }

  $("collage").addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const [x, y] = pointIn($("collage"), event, CANVAS);
    $("collage").setPointerCapture(event.pointerId);

    const current = pieces[selected];
    if (current) {
      const [hx, hy] = handleAt(current);
      if (Math.hypot(x - hx, y - hy) < 20) {
        drag = { kind: "handle", before: pieces, piece: current, x, y };
        return;
      }
    }
    selected = pieces.findLastIndex((p) => geometry.contains(p.points, ...geometry.toPiece(p, [x, y])));
    if (selected >= 0) drag = { kind: "move", before: pieces, piece: pieces[selected], x, y };
    renderCollage();
  });

  $("collage").addEventListener("pointermove", (event) => {
    if (!drag || !event.isPrimary) return;
    const [x, y] = pointIn($("collage"), event, CANVAS);
    const { piece } = drag;
    if (drag.kind === "move") {
      replaceSelected({ x: piece.x + x - drag.x, y: piece.y + y - drag.y });
    } else {
      const from = [drag.x - piece.x, drag.y - piece.y];
      const to = [x - piece.x, y - piece.y];
      const turn = Math.atan2(to[1], to[0]) - Math.atan2(from[1], from[0]);
      const grow = Math.hypot(...to) / Math.max(1, Math.hypot(...from));
      replaceSelected({ rotation: piece.rotation + turn, scale: piece.scale * grow });
    }
    renderCollage();
  });

  function endDrag() {
    if (!drag) return;
    if (pieces !== drag.before) remember(drag.before);
    drag = null;
    changed();
  }
  $("collage").addEventListener("pointerup", endDrag);
  $("collage").addEventListener("pointercancel", endDrag);

  // ---------- Keyboard ----------

  $("collage").addEventListener("keydown", (event) => {
    const piece = pieces[selected];
    if (!piece || drag) return;
    const step = event.shiftKey ? 20 : 4;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      remember();
      replaceSelected({ x: piece.x + moves[event.key][0], y: piece.y + moves[event.key][1] });
      changed();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      act("remove");
    } else {
      return;
    }
    event.preventDefault();
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key === "z" && !$("desk").hidden) {
      event.preventDefault();
      undo();
    }
  });

  // ---------- Screens ----------

  function show(id) {
    for (const name of ["brief", "desk", "result"]) $(name).hidden = name !== id;
    window.scrollTo(0, 0);
  }

  function showBrief() {
    $("start").textContent = pieces.length ? "Back to the collage" : "Take the job";
    $("reset").hidden = !pieces.length && owned.length === STARTING_MAGAZINES.length;
    show("brief");
    $("brief-name").focus();
  }

  function showDesk() {
    if (!pieces.length) hint("Hold down and draw around part of a magazine page to cut it out.");
    renderTabs();
    renderPage();
    renderCollage();
    show("desk");
  }

  function gradeCollage() {
    // Graded without shadows or paper edges, which are only there for looks.
    const ctx = makeCanvas(CANVAS.w, CANVAS.h).getContext("2d");
    pieces.forEach((piece) => drawPiece(ctx, piece, false));
    return grading.grade({
      reference: photo.getContext("2d").getImageData(0, 0, CANVAS.w, CANVAS.h).data,
      collage: ctx.getImageData(0, 0, CANVAS.w, CANVAS.h).data,
      width: CANVAS.w,
      height: CANVAS.h,
      parts: client.parts,
      partAt: (x, y) => partMap[y * CANVAS.w + x],
    });
  }

  function describe(match) {
    if (match >= 0.85) return "Spot on";
    if (match >= 0.6) return "Close";
    if (match >= 0.3) return "Rough";
    return "Missing";
  }

  function showResult() {
    const result = gradeCollage();
    const passed = result.verdict !== "fail";
    drawPortrait("result-portrait", result.verdict);
    drawCollage($("result-collage").getContext("2d"));
    $("result-heading").textContent = `${result.score} out of 100`;
    $("result-words").textContent = client.verdicts[result.verdict];

    const complaints = result.parts
      .map((p, i) => ({ match: p.match, words: client.parts[i].missing }))
      .filter((p) => p.match < 0.3)
      .sort((a, b) => a.match - b.match)
      .slice(0, 2);
    $("result-notes").replaceChildren(
      ...complaints.map(({ words }) => Object.assign(document.createElement("li"), { textContent: words }))
    );
    $("result-parts").replaceChildren(
      ...result.parts.map((p, i) => {
        const group = document.createElement("div");
        group.append(
          Object.assign(document.createElement("dt"), { textContent: client.parts[i].name }),
          Object.assign(document.createElement("dd"), { textContent: describe(p.match) })
        );
        return group;
      })
    );

    const newReward = passed && !owned.includes(client.reward);
    $("payment").hidden = !newReward;
    if (newReward) {
      owned = [...owned, client.reward];
      save();
      renderTabs();
      const { title } = magazines[client.reward];
      $("payment-cover").getContext("2d").drawImage(pageImage(client.reward, 0), 0, 0);
      $("payment-cover").setAttribute("aria-label", `Cover of ${title}`);
      $("payment-heading").textContent = `${title} joins your collection`;
      $("payment-words").textContent = client.payment;
    }
    $("again").hidden = !passed;
    $("keep-working").classList.toggle("primary", !passed);
    show("result");
    $("result-heading").focus();
  }

  // ---------- Buttons ----------

  $("start").onclick = showDesk;
  $("see-brief").onclick = showBrief;
  $("submit").onclick = showResult;
  $("keep-working").onclick = showDesk;
  $("undo").onclick = undo;
  $("again").onclick = () => {
    pieces = [];
    history = [];
    selected = -1;
    save();
    showBrief();
  };
  $("reset").onclick = () => {
    if (!confirm("Erase your collage and the magazines you've earned?")) return;
    owned = [...STARTING_MAGAZINES];
    magazine = owned[0];
    pageIndex = 0;
    pieces = [];
    history = [];
    selected = -1;
    save();
    renderTabs();
    showBrief();
  };
  const turnPage = (step) => {
    pageIndex += step;
    renderPage();
  };
  $("prev-page").onclick = () => turnPage(-1);
  $("next-page").onclick = () => turnPage(1);
  document.querySelectorAll("[data-piece]").forEach((button) => {
    button.onclick = () => act(button.dataset.piece);
  });

  // ---------- Start ----------

  load();
  preparePhoto();
  ["brief-photo", "desk-photo", "result-photo"].forEach(drawPhoto);
  drawPortrait("brief-portrait");
  $("brief-name").textContent = client.name;
  $("brief-about").textContent = client.about;
  $("brief-request").textContent = client.request;
  renderTabs();
  showBrief();
})();

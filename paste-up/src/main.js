"use strict";

(function () {
  const { geometry, grading, magazines, clients, PAGE, CANVAS } = globalThis.PasteUp;
  const $ = (id) => document.getElementById(id);

  const SAVE_KEY = "paste-up-save-2";
  const OLD_SAVE_KEY = "paste-up-save-1"; // same shape, but its cutouts are from older, smaller pages
  const DETAIL = 2; // drawing pixels per game unit
  const MIN_CUT = 150; // smallest cutout, in square units
  const STARTING_MAGAZINES = ["homebody"];

  const client = clients[0];
  const pageCtx = $("page").getContext("2d");
  const collageCtx = $("collage").getContext("2d");

  let owned = [...STARTING_MAGAZINES];
  // Bottom to top. Each piece: { mag, page, points, ox, oy, gaps, x, y, rotation, flip }
  // points are relative to the piece's middle, which sat at (ox, oy) on the page.
  // gaps are outlines on the page that were already missing when it was cut.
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
      const saved = localStorage.getItem(SAVE_KEY);
      const data = JSON.parse(saved ?? localStorage.getItem(OLD_SAVE_KEY));
      if (!data) return;
      if (!saved) data.pieces = []; // keep the collection only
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
      ctx.scale(DETAIL * PAGE.print, DETAIL * PAGE.print);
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

  function onPage(piece) {
    return piece.points.map(([x, y]) => [x + piece.ox, y + piece.oy]);
  }

  // Everything already cut from a page. Putting a piece back fills its hole.
  function holesIn(mag, page) {
    return pieces.filter((p) => p.mag === mag && p.page === page).map(onPage);
  }

  // A piece's picture and its paper edge. Moving a piece keeps the same points
  // array, so that is what the pictures are stored against.
  const MARGIN = 3;
  const cutoutCache = new WeakMap();
  function cutoutImages(piece) {
    if (cutoutCache.has(piece.points)) return cutoutCache.get(piece.points);
    const box = geometry.bounds(piece.points);
    const x = box.x - MARGIN;
    const y = box.y - MARGIN;
    const w = Math.ceil(box.w + MARGIN * 2);
    const h = Math.ceil(box.h + MARGIN * 2);

    const image = makeCanvas(w * DETAIL, h * DETAIL);
    const ctx = image.getContext("2d");
    ctx.scale(DETAIL, DETAIL);
    ctx.translate(-x - piece.ox, -y - piece.oy);
    ctx.save();
    trace(ctx, onPage(piece));
    ctx.clip();
    ctx.drawImage(pageImage(piece.mag, piece.page), 0, 0, PAGE.w, PAGE.h);
    ctx.restore();
    ctx.globalCompositeOperation = "destination-out";
    for (const gap of piece.gaps) {
      trace(ctx, gap);
      ctx.fill();
    }

    const edge = makeCanvas(image.width, image.height);
    const edgeCtx = edge.getContext("2d");
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      edgeCtx.drawImage(image, Math.cos(angle) * 2.5, Math.sin(angle) * 2.5);
    }
    edgeCtx.globalCompositeOperation = "source-in";
    edgeCtx.fillStyle = "#fffdf6";
    edgeCtx.fillRect(0, 0, edge.width, edge.height);

    const images = { image, edge, x, y, w, h };
    cutoutCache.set(piece.points, images);
    return images;
  }

  // How much paper a piece really has, leaving out holes it was cut across.
  function paperArea(piece) {
    const { image } = cutoutImages(piece);
    const { data } = image.getContext("2d").getImageData(0, 0, image.width, image.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 127) count++;
    return count / DETAIL ** 2;
  }

  function drawPiece(ctx, piece, paperEdge) {
    const { image, edge, x, y, w, h } = cutoutImages(piece);
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    if (piece.flip) ctx.scale(-1, 1);
    if (paperEdge) {
      ctx.save();
      ctx.shadowColor = "rgb(0 0 0 / 45%)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.drawImage(edge, x, y, w, h);
      ctx.restore();
    }
    ctx.drawImage(image, x, y, w, h);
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
    pageCtx.clearRect(0, 0, PAGE.w, PAGE.h);
    pageCtx.drawImage(pageImage(magazine, pageIndex), 0, 0, PAGE.w, PAGE.h);
    const holes = holesIn(magazine, pageIndex);
    pageCtx.globalCompositeOperation = "destination-out";
    for (const hole of holes) {
      trace(pageCtx, hole);
      pageCtx.fill();
    }
    pageCtx.globalCompositeOperation = "source-atop"; // only on paper that's left
    pageCtx.strokeStyle = "rgb(0 0 0 / 40%)";
    pageCtx.lineWidth = 2;
    for (const hole of holes) {
      trace(pageCtx, hole);
      pageCtx.stroke();
    }
    pageCtx.globalCompositeOperation = "source-over";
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
    pieces = pieces.map((p, i) => (i === selected ? next : p));
  }

  function changed() {
    save();
    renderPage();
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

  function overlaps(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  function cut(points) {
    if (points.length < 3 || geometry.area(points) < MIN_CUT) {
      hint("That snip was too small. Hold down and draw all the way around something.");
      return;
    }
    const box = geometry.bounds(points);
    const ox = box.x + box.w / 2;
    const oy = box.y + box.h / 2;
    const piece = {
      mag: magazine,
      page: pageIndex,
      points: points.map(([x, y]) => [+(x - ox).toFixed(1), +(y - oy).toFixed(1)]),
      ox, oy,
      gaps: holesIn(magazine, pageIndex).filter((hole) => overlaps(box, geometry.bounds(hole))),
      x: CANVAS.w / 2,
      y: CANVAS.h / 2,
      rotation: 0,
      flip: false,
    };
    if (paperArea(piece) < MIN_CUT) {
      hint("That part has already been cut out. Try somewhere with paper left.");
      return;
    }
    remember();
    pieces = [...pieces, piece];
    selected = pieces.length - 1;
    hint("Drag the cutout into place. Drag its red handle to turn it.");
    changed();
  }

  function isOnPiece(piece, point) {
    const [x, y] = geometry.toPiece(piece, point);
    return (
      geometry.contains(piece.points, x, y) &&
      !piece.gaps.some((gap) => geometry.contains(gap, x + piece.ox, y + piece.oy))
    );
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
    selected = pieces.findLastIndex((p) => isOnPiece(p, [x, y]));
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
      replaceSelected({ rotation: piece.rotation + turn });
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

"use strict";

// Magazine pages, drawn in code. Each page draws in a 360 x 480 space.
// To add a magazine, add an entry here and give it as a client's reward.
(function (root) {
  const PasteUp = (root.PasteUp = root.PasteUp || {});
  const W = 360;
  const H = 480;

  // Seeded random numbers, so a page looks the same every time it is drawn.
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fill(ctx, color, x = 0, y = 0, w = W, h = H) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function circle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function shape(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fill();
  }

  function text(ctx, words, x, y, size, color, { align = "left", style = "bold", font = "Georgia, serif" } = {}) {
    ctx.fillStyle = color;
    ctx.font = `${style} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.fillText(words, x, y);
  }

  function speckle(ctx, seed, count, colors, size, x = 0, y = 0, w = W, h = H) {
    const rand = random(seed);
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      const s = size * (0.5 + rand());
      ctx.fillRect(x + rand() * w, y + rand() * h, s, s);
    }
  }

  function orangeSlice(ctx, x, y, r) {
    circle(ctx, x, y, r, "#e8842a");
    circle(ctx, x, y, r * 0.93, "#fbd9a0");
    ctx.fillStyle = "#f59c2f";
    for (let i = 0; i < 9; i++) {
      const start = (i / 9) * Math.PI * 2 + 0.05;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(start + 0.3) * r * 0.08, y + Math.sin(start + 0.3) * r * 0.08);
      ctx.arc(x, y, r * 0.87, start, start + 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function orange(ctx, x, y, r) {
    const glow = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    glow.addColorStop(0, "#fbb04a");
    glow.addColorStop(1, "#ee8f24");
    circle(ctx, x, y, r, glow);
    circle(ctx, x + r * 0.15, y - r * 0.7, r * 0.07, "#5c7038");
  }

  function homebodyCover(ctx) {
    fill(ctx, "#efe3cd");
    fill(ctx, "#b9604a", 0, 400, W, 80);
    text(ctx, "Homebody", W / 2, 70, 60, "#7d2f27", { align: "center" });
    text(ctx, "for people who would rather stay in", W / 2, 98, 15, "#7d2f27", { align: "center", style: "italic" });
    orange(ctx, 118, 262, 60);
    orange(ctx, 238, 252, 64);
    orange(ctx, 180, 200, 56);
    ctx.fillStyle = "#4f7f86";
    ctx.beginPath();
    ctx.ellipse(180, 290, 145, 120, 0, 0, Math.PI);
    ctx.fill();
    fill(ctx, "#69999e", 30, 284, 300, 13);
    fill(ctx, "#3f6a70", 130, 402, 100, 12);
    text(ctx, "The citrus issue", 24, 452, 25, "#fbeed6");
  }

  function wallpaper(ctx) {
    fill(ctx, "#8fc6e6");
    for (let x = 0; x < W; x += 40) fill(ctx, "#84bde0", x, 0, 20, H);
    for (let y = 26; y < 400; y += 48) {
      for (let x = 10; x < W; x += 40) circle(ctx, x + ((y - 26) / 48) % 2 * 20, y, 2.6, "#b5dcf0");
    }
    fill(ctx, "#f4efe2", 0, 404, W, 76);
    text(ctx, "Walls worth staring at", 20, 436, 23, "#2d4f63");
    text(ctx, "Sky-blue stripes for rooms without a view.", 20, 459, 14, "#4d6472", { style: "normal" });
  }

  function denim(ctx) {
    fill(ctx, "#34557f");
    const rand = random(7);
    ctx.lineWidth = 1;
    for (let i = -H; i < W; i += 4) {
      ctx.strokeStyle = rand() > 0.5 ? "#426592" : "#2b4a71";
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + H, H);
      ctx.stroke();
    }
    ctx.strokeStyle = "#d59a4a";
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 5]);
    for (const x of [318, 326]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    text(ctx, "Deep denim", 20, 440, 38, "#f1e6cf");
    text(ctx, "Mend it, wash it, wear it out.", 20, 463, 15, "#f1e6cf", { style: "italic" });
  }

  function toast(ctx) {
    fill(ctx, "#f3ead9");
    text(ctx, "Breakfast, slowly", 20, 44, 32, "#6d3f22");
    ctx.fillStyle = "#9c6632";
    ctx.beginPath();
    ctx.roundRect(14, 64, 332, 268, 46);
    ctx.fill();
    ctx.fillStyle = "#d9b27c";
    ctx.beginPath();
    ctx.roundRect(24, 74, 312, 248, 38);
    ctx.fill();
    speckle(ctx, 11, 420, ["#cfa468", "#e4c391", "#c99c5f"], 4, 36, 84, 285, 226);
    orangeSlice(ctx, 72, 404, 54);
    orangeSlice(ctx, 180, 404, 46);
    orangeSlice(ctx, 286, 404, 60);
  }

  function laundry(ctx) {
    fill(ctx, "#a9bf8f");
    speckle(ctx, 5, 500, ["#9db483", "#b6ca9d", "#93ab79"], 7);
    ctx.strokeStyle = "#6b5a44";
    ctx.lineWidth = 2.5;
    for (const y of [50, 266]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(180, y + 14, W, y);
      ctx.stroke();
    }
    // A bedsheet
    shape(ctx, "#f7f3e9", [[22, 52], [202, 58], [196, 232], [28, 226]]);
    ctx.strokeStyle = "#e6dfd0";
    ctx.lineWidth = 3;
    for (const x of [66, 112, 158]) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x - 3, 224);
      ctx.stroke();
    }
    // A towel
    shape(ctx, "#5b8f8a", [[232, 58], [334, 54], [332, 214], [236, 218]]);
    fill(ctx, "#cfe0d6", 236, 180, 96, 10);
    // A red sweater
    shape(ctx, "#c23d36", [
      [92, 274], [142, 278], [180, 290], [218, 278], [268, 274], [344, 384],
      [306, 408], [266, 352], [266, 424], [94, 424], [94, 352], [54, 408], [16, 384],
    ]);
    ctx.strokeStyle = "#ad332e";
    ctx.lineWidth = 2;
    for (let x = 104; x < 264; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 300);
      ctx.lineTo(x, 412);
      ctx.stroke();
    }
    for (const [x, y] of [[40, 48], [186, 53], [244, 52], [320, 49], [104, 268], [256, 268]]) {
      fill(ctx, "#8a6a42", x, y, 6, 17);
    }
    text(ctx, "Laundry day, reconsidered", W / 2, 462, 24, "#33472a", { align: "center" });
  }

  function nightCover(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#141c3a");
    sky.addColorStop(1, "#3b3f73");
    fill(ctx, sky);
    speckle(ctx, 21, 90, ["#f6efcf", "#aeb6df"], 2.4);
    circle(ctx, 180, 236, 92, "#f3e7b8");
    for (const [x, y, r] of [[150, 200, 17], [214, 226, 24], [168, 276, 13], [226, 284, 9]]) circle(ctx, x, y, r, "#e2d39b");
    text(ctx, "Night Garden", W / 2, 72, 50, "#f3e7b8", { align: "center" });
    text(ctx, "What blooms after bedtime", W / 2, 440, 20, "#f3e7b8", { align: "center", style: "italic" });
  }

  function leaves(ctx) {
    fill(ctx, "#1f4a35");
    const rand = random(33);
    for (let i = 0; i < 130; i++) {
      ctx.save();
      ctx.translate(rand() * W, rand() * H);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillStyle = ["#2f6b48", "#43825a", "#275a3e", "#5b9a66"][Math.floor(rand() * 4)];
      ctx.beginPath();
      ctx.moveTo(-34, 0);
      ctx.quadraticCurveTo(0, -22, 34, 0);
      ctx.quadraticCurveTo(0, 22, -34, 0);
      ctx.fill();
      ctx.strokeStyle = "#1f4a35";
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      ctx.restore();
    }
    fill(ctx, "#f3e7b8", 0, 420, W, 60);
    text(ctx, "In praise of hedges", 20, 458, 27, "#1f4a35");
  }

  function peonies(ctx) {
    fill(ctx, "#f2d9cf");
    for (const [x, y, r] of [[112, 150, 92], [262, 226, 80], [120, 336, 84]]) {
      for (let ring = 5; ring > 0; ring--) {
        const petals = 5 + ring * 2;
        for (let i = 0; i < petals; i++) {
          const angle = (i / petals) * Math.PI * 2 + ring;
          const d = (r * ring) / 7;
          circle(ctx, x + Math.cos(angle) * d, y + Math.sin(angle) * d, r * 0.27,
            ["#a83a62", "#c04f76", "#d36c8d", "#e08ba4", "#eba9ba"][ring - 1]);
        }
      }
      circle(ctx, x, y, r * 0.12, "#edc35a");
    }
    text(ctx, "Peonies, up late", W - 20, 456, 28, "#7e2747", { align: "right" });
  }

  PasteUp.PAGE = { w: W, h: H };
  PasteUp.magazines = {
    homebody: { title: "Homebody", pages: [homebodyCover, wallpaper, denim, toast, laundry] },
    nightGarden: { title: "Night Garden", pages: [nightCover, leaves, peonies] },
  };
})(globalThis);

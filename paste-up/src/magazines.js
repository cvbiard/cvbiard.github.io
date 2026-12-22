"use strict";

// Magazine pages, drawn in code. Each page draws in a 360 x 480 space and
// is then printed larger, at PAGE size.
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

  function ellipse(ctx, x, y, rx, ry, color, turn = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
  }

  function yarn(ctx) {
    fill(ctx, "#d9d3e3");
    text(ctx, "Knit one, nap two", 20, 46, 33, "#4a3f66");
    const balls = [
      [98, 144, 74, "#e3b23c", "#c8962a"], [258, 128, 66, "#3f8d8a", "#2f7472"],
      [262, 286, 80, "#c8603d", "#ab4c2d"], [100, 316, 78, "#f1e8d6", "#d8ccb4"],
    ];
    for (const [x, y, r, color, line] of balls) {
      circle(ctx, x, y, r, color);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = line;
      ctx.lineWidth = 2;
      for (let i = -r; i <= r; i += 9) {
        ctx.beginPath();
        ctx.ellipse(x, y + i, r * 1.1, r * 0.4, 0.5, 0, Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.lineCap = "round";
    ctx.strokeStyle = "#8b5e3c";
    ctx.lineWidth = 7;
    for (const [x1, y1, x2, y2] of [[30, 432, 330, 392], [30, 392, 330, 432]]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    text(ctx, "Four balls of wool, one long winter.", 20, 464, 14, "#4a3f66", { style: "italic" });
  }

  function floorboards(ctx) {
    fill(ctx, "#4a2c17");
    const rand = random(14);
    for (let row = 0; row < 10; row++) {
      let x = -rand() * 120;
      while (x < W) {
        const w = 110 + rand() * 90;
        fill(ctx, ["#8a5a36", "#96643d", "#7d4f2e", "#a06d45"][Math.floor(rand() * 4)], x, row * 42, w - 2, 40);
        ctx.strokeStyle = "rgb(60 32 14 / 28%)";
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          const y = row * 42 + 8 + i * 11 + rand() * 4;
          ctx.beginPath();
          ctx.moveTo(x + 6, y);
          ctx.quadraticCurveTo(x + w / 2, y + rand() * 8 - 4, x + w - 8, y);
          ctx.stroke();
        }
        x += w;
      }
    }
    fill(ctx, "#f1e5d0", 0, 420, W, 60);
    text(ctx, "Floors that creak kindly", 20, 458, 26, "#5b3719");
  }

  function plates(ctx) {
    fill(ctx, "#27406b");
    for (const [x, y, r, rim] of [[106, 128, 88, "#6f9bc9"], [264, 226, 80, "#c9574a"], [104, 326, 82, "#d9a83f"]]) {
      circle(ctx, x, y, r, "#fbf8f0");
      ctx.strokeStyle = rim;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#e3ddcf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    fill(ctx, "#d5d9dc", 228, 52, 8, 84); // fork
    for (const x of [218, 229, 240]) fill(ctx, "#d5d9dc", x, 26, 5, 36);
    fill(ctx, "#d5d9dc", 218, 56, 27, 9);
    ellipse(ctx, 302, 50, 17, 25, "#d5d9dc"); // spoon
    fill(ctx, "#d5d9dc", 298, 66, 8, 70);
    text(ctx, "Use the good plates", 20, 456, 30, "#fbf8f0");
  }

  function paintChips(ctx) {
    fill(ctx, "#fbf9f3");
    text(ctx, "Twenty colors to argue about", 18, 40, 21, "#33332f");
    const chips = [
      ["Beet", "#7c2444"], ["Brick", "#b04a35"], ["Apricot", "#ee9a62"], ["Butter", "#f2d272"],
      ["Moss", "#6f7f3f"], ["Fern", "#3f7d4e"], ["Mint", "#a5d3b8"], ["Lagoon", "#2f8f96"],
      ["Rain", "#9db4c4"], ["Noon", "#6fb2dd"], ["Ink", "#27365f"], ["Plum", "#5b3b70"],
      ["Lilac", "#b9a0d0"], ["Rose", "#df8fa2"], ["Blush", "#f3cfc4"], ["Oat", "#dccbaa"],
      ["Cocoa", "#6b4530"], ["Slate", "#596069"], ["Soot", "#2a2a2c"], ["Chalk", "#eceae2"],
    ];
    chips.forEach(([name, color], i) => {
      const x = 18 + (i % 4) * 83;
      const y = 56 + Math.floor(i / 4) * 83;
      fill(ctx, color, x, y, 76, 62);
      text(ctx, name, x + 2, y + 75, 11, "#33332f", { style: "normal" });
    });
  }

  function cat(ctx) {
    fill(ctx, "#7fb0a4");
    text(ctx, "Cat of the month", W / 2, 48, 36, "#1f423b", { align: "center" });
    ellipse(ctx, 180, 420, 128, 120, "#d9813a"); // body
    ellipse(ctx, 180, 424, 62, 96, "#f6e6cd");
    fill(ctx, "#1f423b", 0, 424, W, 56);
    shape(ctx, "#d9813a", [[84, 190], [88, 84], [164, 140]]);
    shape(ctx, "#d9813a", [[276, 190], [272, 84], [196, 140]]);
    shape(ctx, "#eeb3a0", [[98, 166], [100, 108], [142, 142]]);
    shape(ctx, "#eeb3a0", [[262, 166], [260, 108], [218, 142]]);
    ellipse(ctx, 180, 214, 108, 94, "#d9813a"); // head
    for (const x of [156, 180, 204]) ellipse(ctx, x, 146, 6, 22, "#b5602a");
    for (const side of [-1, 1]) {
      for (const y of [214, 236]) ellipse(ctx, 180 + side * 92, y, 18, 5, "#b5602a", side * 0.15);
      ellipse(ctx, 180 + side * 44, 204, 19, 22, "#e9dd6a");
      ellipse(ctx, 180 + side * 44, 204, 6, 19, "#22201d");
      ellipse(ctx, 180 + side * 19, 256, 25, 20, "#f6e6cd");
    }
    shape(ctx, "#c4606a", [[168, 236], [192, 236], [180, 249]]);
    text(ctx, "Biscuit, 9, has opinions", W / 2, 459, 21, "#f6e6cd", { align: "center", style: "italic" });
  }

  function soup(ctx) {
    fill(ctx, "#f4e3b5");
    for (let x = 0; x < W; x += 48) fill(ctx, "rgb(214 160 74 / 35%)", x, 0, 24, H);
    for (let y = 0; y < H; y += 48) fill(ctx, "rgb(214 160 74 / 35%)", 0, y, W, 24);
    circle(ctx, 180, 214, 158, "#fdfaf2");
    circle(ctx, 180, 214, 134, "#e4dccb");
    circle(ctx, 180, 214, 128, "#cf4427");
    ctx.strokeStyle = "#f7e4c8";
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let a = 0; a < 13; a += 0.1) ctx.lineTo(180 + Math.cos(a) * a * 6, 214 + Math.sin(a) * a * 6);
    ctx.stroke();
    for (const [x, y, turn] of [[116, 150, 0.6], [252, 156, 2.2], [232, 294, 0.2], [112, 274, 1.6]]) {
      ellipse(ctx, x, y, 17, 8, "#3f7a3c", turn);
    }
    fill(ctx, "#8a2a17", 0, 408, W, 72);
    text(ctx, "Tomato soup, no notes", 20, 453, 26, "#f7e4c8");
  }

  function smallAds(ctx) {
    fill(ctx, "#e9e2cf");
    text(ctx, "Small ads", 20, 48, 40, "#2b2a27");
    fill(ctx, "#2b2a27", 20, 60, 320, 3);
    const ads = [
      ["WANTED", "Someone to finish", "my jigsaw. Sky only."],
      ["FOR SALE", "Umbrella, one owner.", "Used twice, lost once."],
      ["SWAP", "Trombone for quiet", "neighbor's forgiveness."],
      ["FOUND", "Left glove. Left it", "where I found it."],
      ["LESSONS", "Learn to whistle.", "Dogs welcome."],
      ["FREE", "Zucchini. Please.", "There are so many."],
    ];
    ads.forEach(([title, a, b], i) => {
      const x = 20 + (i % 2) * 166;
      const y = 78 + Math.floor(i / 2) * 128;
      ctx.strokeStyle = "#2b2a27";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 154, 116);
      text(ctx, title, x + 10, y + 32, 21, i % 3 === 1 ? "#a8352b" : "#2b2a27");
      text(ctx, a, x + 10, y + 62, 13, "#2b2a27", { style: "normal" });
      text(ctx, b, x + 10, y + 82, 13, "#2b2a27", { style: "normal" });
    });
    text(ctx, "All ads are read aloud before printing.", 20, 472, 12, "#2b2a27", { style: "italic" });
  }

  function hills(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 300);
    sky.addColorStop(0, "#5a4a86");
    sky.addColorStop(0.6, "#c9738c");
    sky.addColorStop(1, "#f3b07c");
    fill(ctx, sky);
    [["#8d5f8f", 218, 30, 0.6], ["#694a80", 276, 26, 2.1], ["#47386a", 334, 22, 4], ["#2b2750", 390, 16, 5.2]].forEach(
      ([color, base, height, phase]) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 6) {
          ctx.lineTo(x, base + Math.sin(x / 52 + phase) * height + Math.sin(x / 23 + phase) * height * 0.25);
        }
        ctx.lineTo(W, H);
        ctx.fill();
      }
    );
    text(ctx, "The hour before", 20, 56, 38, "#fbe6cf");
    text(ctx, "A walk, a flask, a borrowed coat.", 20, 456, 17, "#fbe6cf", { style: "italic" });
  }

  function pond(ctx) {
    fill(ctx, "#1d5f69");
    ctx.lineWidth = 2;
    const rand = random(52);
    for (let i = 0; i < 60; i++) {
      const x = rand() * W;
      const y = rand() * 420;
      ctx.strokeStyle = rand() > 0.5 ? "#2f7c85" : "#174e58";
      ctx.beginPath();
      ctx.ellipse(x, y, 20 + rand() * 34, 5, 0, 0, Math.PI);
      ctx.stroke();
    }
    for (const [x, y, r, turn] of [[84, 104, 58, 0.3], [260, 76, 44, 2], [284, 210, 60, 4], [120, 246, 48, 5.4], [220, 348, 56, 1.1], [58, 370, 40, 3]]) {
      ctx.fillStyle = "#6fa65a";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, turn, turn + Math.PI * 1.86);
      ctx.fill();
      ctx.strokeStyle = "#548a45";
      for (let i = 1; i < 8; i++) {
        const a = turn + (i / 8) * Math.PI * 1.86;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85);
        ctx.stroke();
      }
    }
    for (const [x, y] of [[96, 96], [232, 340]]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ellipse(ctx, x + Math.cos(a) * 17, y + Math.sin(a) * 17, 17, 8, "#f8dfe6", a);
      }
      circle(ctx, x, y, 9, "#eebf45");
    }
    fill(ctx, "#f3e7b8", 0, 428, W, 52);
    text(ctx, "The pond keeps late hours", 20, 462, 23, "#1d5f69");
  }

  function mushrooms(ctx) {
    fill(ctx, "#26382f");
    fill(ctx, "#4a3426", 0, 366, W, 114);
    speckle(ctx, 61, 160, ["#5c4332", "#3a281d"], 6, 0, 370, W, 106);
    for (const [x, y, r, cap] of [[124, 210, 96, "#c23a2e"], [276, 268, 66, "#d98b3a"], [232, 338, 34, "#c23a2e"]]) {
      ctx.fillStyle = "#f1e6d2";
      ctx.beginPath();
      ctx.moveTo(x - r * 0.24, y);
      ctx.quadraticCurveTo(x - r * 0.2, y + r, x - r * 0.36, 388);
      ctx.lineTo(x + r * 0.36, 388);
      ctx.quadraticCurveTo(x + r * 0.2, y + r, x + r * 0.24, y);
      ctx.fill();
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.86, 0, Math.PI, 0);
      ctx.fill();
      ellipse(ctx, x, y, r, r * 0.16, "#dccbb0");
      for (const [dx, dy, s] of [[-0.5, -0.36, 0.12], [0.02, -0.6, 0.15], [0.5, -0.32, 0.11], [-0.12, -0.27, 0.08]]) {
        circle(ctx, x + dx * r, y + dy * r, s * r, "#f8f0e0");
      }
    }
    text(ctx, "Up overnight", 20, 56, 40, "#f1e6d2");
    text(ctx, "Look, admire, do not lick.", 20, 452, 18, "#f1e6d2", { style: "italic" });
  }

  function moths(ctx) {
    fill(ctx, "#cfd3c4");
    for (const [x, y, s, wing, spot] of [
      [180, 130, 1.25, "#8c6f52", "#e6cfa4"], [98, 282, 0.85, "#6d8a72", "#e3e8c9"],
      [264, 292, 0.9, "#a65f63", "#f0cfc0"], [180, 386, 0.55, "#5a5f7d", "#d5d8ea"],
    ]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      for (const side of [-1, 1]) {
        shape(ctx, wing, [[0, -18], [side * 104, -58], [side * 92, 8], [side * 34, 24], [0, 14]]);
        shape(ctx, wing, [[0, 6], [side * 62, 18], [side * 50, 62], [side * 14, 54]]);
        circle(ctx, side * 66, -20, 12, spot);
        circle(ctx, side * 66, -20, 5, "#2e2a26");
        circle(ctx, side * 38, 38, 7, spot);
        ctx.strokeStyle = "#3c342c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(side * 3, -28);
        ctx.quadraticCurveTo(side * 10, -52, side * 28, -58);
        ctx.stroke();
      }
      ellipse(ctx, 0, 8, 9, 40, "#3c342c");
      ctx.restore();
    }
    text(ctx, "Guests at the porch light", W / 2, 464, 24, "#3c342c", { align: "center" });
  }

  function owl(ctx) {
    fill(ctx, "#2f3560");
    circle(ctx, 290, 86, 46, "#f1e3a9");
    ellipse(ctx, 180, 274, 104, 140, "#7a5a42");
    ellipse(ctx, 180, 316, 68, 92, "#d8bd94");
    ctx.strokeStyle = "#a88560";
    ctx.lineWidth = 3;
    for (let row = 0; row < 6; row++) {
      for (let x = 140 + (row % 2) * 10; x < 226; x += 20) {
        ctx.beginPath();
        ctx.arc(x, 258 + row * 22, 8, 0, Math.PI);
        ctx.stroke();
      }
    }
    shape(ctx, "#7a5a42", [[86, 218], [88, 118], [160, 152]]);
    shape(ctx, "#7a5a42", [[274, 218], [272, 118], [200, 152]]);
    for (const side of [-1, 1]) {
      ellipse(ctx, 180 + side * 96, 300, 26, 94, "#5e4431", side * 0.14);
      circle(ctx, 180 + side * 42, 200, 42, "#d8bd94");
      circle(ctx, 180 + side * 42, 200, 28, "#eda73a");
      circle(ctx, 180 + side * 42, 200, 15, "#1d1a1a");
      circle(ctx, 180 + side * 42 + 5, 194, 5, "#fff");
    }
    shape(ctx, "#e2953a", [[168, 214], [192, 214], [180, 240]]);
    fill(ctx, "#4d3627", 0, 404, W, 22);
    text(ctx, "She's up. Are you?", W / 2, 462, 29, "#f1e3a9", { align: "center" });
  }

  const PRINT = 4 / 3;
  PasteUp.PAGE = { w: W * PRINT, h: H * PRINT, print: PRINT };
  PasteUp.magazines = {
    homebody: {
      title: "Homebody",
      pages: [homebodyCover, smallAds, wallpaper, toast, yarn, denim, floorboards, plates, laundry, soup, paintChips, cat],
    },
    nightGarden: {
      title: "Night Garden",
      pages: [nightCover, hills, leaves, moths, pond, peonies, mushrooms, owl],
    },
  };
})(globalThis);

"use strict";

// Clients and their requests. A photo is a list of named parts, painted in
// order. The same outlines are used to grade the collage part by part.
(function (root) {
  const PasteUp = (root.PasteUp = root.PasteUp || {});
  const W = 600;
  const H = 450;

  const polygon = (...points) => (ctx) => {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
  };

  function drawMarguerite(ctx, mood) {
    // Draws in a 240 x 280 space.
    ctx.fillStyle = "#d8b25f";
    ctx.fillRect(0, 0, 240, 280);
    ctx.fillStyle = "#2c4766"; // coat
    polygon([14, 280], [34, 226], [92, 200], [148, 200], [206, 226], [226, 280])(ctx);
    ctx.fill();
    ctx.fillStyle = "#e9e2d2"; // hair
    ctx.beginPath();
    ctx.ellipse(120, 132, 70, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b9795a"; // neck and face
    ctx.fillRect(100, 176, 40, 40);
    ctx.fillStyle = "#cc8f6d";
    ctx.beginPath();
    ctx.ellipse(120, 138, 50, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c23d36"; // scarf
    polygon([78, 204], [120, 220], [162, 204], [168, 224], [120, 242], [72, 224])(ctx);
    ctx.fill();
    ctx.fillStyle = "#f4efe2"; // cap
    ctx.beginPath();
    ctx.ellipse(120, 74, 74, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#22364e";
    polygon([60, 82], [180, 82], [174, 104], [66, 104])(ctx);
    ctx.fill();
    ctx.fillStyle = "#d8b25f";
    ctx.beginPath();
    ctx.arc(120, 92, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#3b2a22";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.fillStyle = "#3b2a22";
    for (const side of [-1, 1]) {
      const x = 120 + side * 20;
      ctx.beginPath();
      if (mood === "great") {
        ctx.arc(x, 136, 6, Math.PI, 0);
        ctx.stroke();
      } else {
        ctx.arc(x, 134, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      const tilt = mood === "fail" ? 4 : -1;
      ctx.moveTo(x - 9 * side, 120 + tilt);
      ctx.lineTo(x + 9 * side, 119 - tilt / 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(119, 142);
    ctx.quadraticCurveTo(130, 156, 117, 157);
    ctx.stroke();
    const curve = { great: 16, pass: 9, fail: -8 }[mood] ?? 2;
    ctx.beginPath();
    ctx.moveTo(102, 174);
    ctx.quadraticCurveTo(120, 174 + curve, 138, 174);
    ctx.stroke();
  }

  PasteUp.CANVAS = { w: W, h: H };
  PasteUp.clients = [
    {
      id: "marguerite",
      name: "Marguerite Voss",
      about: "Ferry captain, retired",
      request:
        "Forty years on the harbor ferry, and I kept one photo. The salt air is eating it. " +
        "Make me a new one out of paper: my boat, the sea and that ridiculous sun.",
      reward: "nightGarden",
      drawPortrait: drawMarguerite,
      parts: [
        {
          id: "sky", name: "Sky", weight: 20, color: "#89c2e4",
          outline: polygon([0, 0], [W, 0], [W, 230], [0, 230]),
          missing: "Where did the sky go? I'd have noticed that.",
        },
        {
          id: "sun", name: "Sun", weight: 18, color: "#f39c2e",
          outline: (ctx) => { ctx.beginPath(); ctx.arc(455, 105, 56, 0, Math.PI * 2); },
          missing: "And my sun? Big orange thing, upper right.",
        },
        {
          id: "sea", name: "Sea", weight: 20, color: "#365780",
          outline: polygon([0, 230], [W, 230], [W, 370], [0, 370]),
          missing: "A ferry captain needs some sea, dear.",
        },
        {
          id: "sand", name: "Beach", weight: 14, color: "#d9b27c",
          outline: polygon([0, 368], [150, 352], [330, 362], [W, 340], [W, H], [0, H]),
          missing: "The beach along the bottom has washed away.",
        },
        {
          id: "sail", name: "Sail", weight: 13, color: "#f6f2e8",
          outline: polygon([205, 85], [205, 245], [305, 245]),
          missing: "My boat had a white sail. I washed it myself.",
        },
        {
          id: "hull", name: "Hull", weight: 15, color: "#c13d36",
          outline: polygon([140, 254], [330, 254], [296, 302], [172, 302]),
          missing: "The boat was red. You can't miss it. And yet.",
        },
      ],
      drawDetails(ctx) {
        ctx.strokeStyle = "#5d4433";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(200, 78);
        ctx.lineTo(200, 256);
        ctx.stroke();
        ctx.strokeStyle = "rgb(255 255 255 / 28%)";
        ctx.lineWidth = 3;
        for (const [x, y, w] of [[40, 262, 60], [400, 270, 80], [470, 312, 70], [70, 322, 80], [360, 332, 60]]) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + w / 2, y - 7, x + w, y);
          ctx.stroke();
        }
      },
      verdicts: {
        great: "Oh, that's her. That's my boat. I can practically smell the diesel.",
        pass: "Squint a little and I'm back on deck. I'll take it.",
        fail: "I've seen clearer views in a fog bank. Have another go.",
      },
      payment: "I don't sleep much, so I read. Take this one, I know it by heart.",
    },
  ];
})(globalThis);

"use strict";

// Polygon helpers. Points are [x, y] pairs.
(function (root) {
  const PasteUp = (root.PasteUp = root.PasteUp || {});

  function area(points) {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
  }

  function bounds(points) {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  function contains(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  // A piece is drawn as: translate, rotate, scale, then mirror.
  function toCanvas(piece, [px, py]) {
    const x = px * piece.scale * (piece.flip ? -1 : 1);
    const y = py * piece.scale;
    const cos = Math.cos(piece.rotation);
    const sin = Math.sin(piece.rotation);
    return [piece.x + x * cos - y * sin, piece.y + x * sin + y * cos];
  }

  function toPiece(piece, [cx, cy]) {
    const dx = cx - piece.x;
    const dy = cy - piece.y;
    const cos = Math.cos(piece.rotation);
    const sin = Math.sin(piece.rotation);
    const x = (dx * cos + dy * sin) / piece.scale;
    const y = (-dx * sin + dy * cos) / piece.scale;
    return [piece.flip ? -x : x, y];
  }

  PasteUp.geometry = { area, bounds, contains, toCanvas, toPiece };
})(globalThis);

"use strict";

// Compares a collage with a reference photo, one named part at a time.
// Works on plain RGBA arrays so it can be tested without a browser.
(function (root) {
  const PasteUp = (root.PasteUp = root.PasteUp || {});

  const CELL = 10; // pixels per comparison cell
  const GOOD = 14; // color difference that still counts as a perfect match
  const BAD = 38; // color difference that earns nothing
  const REACH = 1; // how many cells a shape may be out of place

  const PASS = 60;
  const GREAT = 82;

  function toLab(r, g, b) {
    const lin = [r, g, b].map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    const xyz = [
      (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047,
      0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2],
      (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883,
    ].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
    return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
  }

  // Averages the image into cells. A cell under half covered is empty (null).
  function toCells(rgba, width, height) {
    const cols = Math.floor(width / CELL);
    const rows = Math.floor(height / CELL);
    const cells = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let y = row * CELL; y < (row + 1) * CELL; y++) {
          for (let x = col * CELL; x < (col + 1) * CELL; x++) {
            const i = (y * width + x) * 4;
            const alpha = rgba[i + 3];
            r += rgba[i] * alpha;
            g += rgba[i + 1] * alpha;
            b += rgba[i + 2] * alpha;
            a += alpha;
          }
        }
        const covered = a / (CELL * CELL * 255);
        cells.push(covered < 0.5 ? null : toLab(r / a, g / a, b / a));
      }
    }
    return { cells, cols, rows };
  }

  function similarity(a, b) {
    if (!a || !b) return 0;
    const diff = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    return Math.min(1, Math.max(0, (BAD - diff) / (BAD - GOOD)));
  }

  function bestNearby(target, grid, col, row) {
    let best = 0;
    for (let r = Math.max(0, row - REACH); r <= Math.min(grid.rows - 1, row + REACH); r++) {
      for (let c = Math.max(0, col - REACH); c <= Math.min(grid.cols - 1, col + REACH); c++) {
        best = Math.max(best, similarity(target, grid.cells[r * grid.cols + c]));
      }
    }
    return best;
  }

  // partAt(x, y) returns the index of the part at that pixel, or -1.
  function grade({ reference, collage, width, height, parts, partAt }) {
    const want = toCells(reference, width, height);
    const got = toCells(collage, width, height);
    const totals = parts.map(() => ({ sum: 0, count: 0 }));

    for (let row = 0; row < want.rows; row++) {
      for (let col = 0; col < want.cols; col++) {
        const part = partAt(col * CELL + CELL / 2, row * CELL + CELL / 2);
        if (part < 0) continue;
        totals[part].sum += bestNearby(want.cells[row * want.cols + col], got, col, row);
        totals[part].count++;
      }
    }

    const weight = parts.reduce((sum, p) => sum + p.weight, 0);
    const results = parts.map((p, i) => ({
      id: p.id,
      match: totals[i].count ? totals[i].sum / totals[i].count : 0,
    }));
    const score = Math.round(
      (100 * results.reduce((sum, r, i) => sum + r.match * parts[i].weight, 0)) / weight
    );
    const verdict = score >= GREAT ? "great" : score >= PASS ? "pass" : "fail";
    return { score, verdict, parts: results };
  }

  PasteUp.grading = { grade, PASS, GREAT };
})(globalThis);

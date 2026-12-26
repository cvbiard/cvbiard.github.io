// Wahoo rules and computer players. No drawing here, so it can run anywhere.
//
// The track is 56 holes around a cross, numbered clockwise from the hole at the
// tip of seat 0's arm. A marble's position is counted from its own start hole:
//   -1 base · 0 start · 1..54 track (54 is the tip of its own arm)
//   55..58 home row · CENTER the hole in the middle
export const BASE = -1, LAST = 54, GOAL = 58, CENTER = 99;
export const CORNERS = [5, 19, 33, 47]; // inner corners, next to the centre
export const onTrack = p => p >= 0 && p <= LAST;
export const isHome = p => p > LAST && p <= GOAL;
export const trackHole = (seat, p) => (seat * 14 + 2 + p) % 56;

export function newGame(seats, first = seats[0]) {
  return { seats, turn: first, winner: null,
    pos: [0, 1, 2, 3].map(() => [BASE, BASE, BASE, BASE]),
    stats: [0, 1, 2, 3].map(() => ({ rolls: 0, bumps: 0, bumped: 0 })) };
}

const ownAt = (g, seat, p) => g.pos[seat].includes(p);

function rivalAt(g, seat, p) {
  if (p !== CENTER && !onTrack(p)) return null;
  for (const s of g.seats) {
    if (s === seat) continue;
    const m = g.pos[s].findIndex(q => p === CENTER ? q === CENTER
      : onTrack(q) && trackHole(s, q) === trackHole(seat, p));
    if (m >= 0) return { seat: s, marble: m };
  }
  return null;
}

// Every legal move for a roll. Marbles waiting in base are interchangeable, so
// only one of them is offered.
export function legalMoves(g, seat, roll) {
  const out = [];
  const add = (marble, from, path, kind) => {
    if (path.some(p => ownAt(g, seat, p))) return; // can't pass or land on your own
    const to = path[path.length - 1];
    out.push({ seat, marble, from, to, path, kind, bump: rivalAt(g, seat, to) });
  };
  let baseDone = false;
  g.pos[seat].forEach((p, m) => {
    if (p === BASE) {
      if (!baseDone && (roll === 1 || roll === 6)) { baseDone = true; add(m, p, [0], 'out'); }
    } else if (p === CENTER) {
      if (roll === 1) for (const c of CORNERS) add(m, p, [c], 'leave');
    } else {
      const steps = n => Array.from({ length: n }, (_, i) => p + i + 1);
      if (p + roll <= GOAL) add(m, p, steps(roll), p + roll > LAST ? 'home' : 'move');
      const corner = p + roll - 1;
      if (CORNERS.includes(corner)) add(m, p, [...steps(roll - 1), CENTER], 'center');
    }
  });
  return out;
}

export function applyMove(g, mv) {
  if (mv.bump) {
    g.pos[mv.bump.seat][mv.bump.marble] = BASE;
    g.stats[mv.seat].bumps++; g.stats[mv.bump.seat].bumped++;
  }
  g.pos[mv.seat][mv.marble] = mv.to;
  if (g.pos[mv.seat].every(isHome)) g.winner = mv.seat;
}

export const nextSeat = g => g.seats[(g.seats.indexOf(g.turn) + 1) % g.seats.length];

/* ---------- computer players ---------- */
const worth = p => p === BASE ? 0 : p === CENTER ? 46 : isHome(p) ? 85 + 3 * (p - LAST) : 12 + p;

// Chance (roughly) that a rival sends the marble at p back before our next turn.
function danger(g, seat, p) {
  let ways = 0;
  for (const s of g.seats) {
    if (s === seat) continue;
    if (p === CENTER) {
      for (const q of g.pos[s]) if (onTrack(q) && CORNERS.some(c => c - q >= 0 && c - q <= 5)) ways++;
      continue;
    }
    const hole = trackHole(seat, p);
    if (g.pos[s].includes(BASE) && hole === trackHole(s, 0)) ways += 2;
    if (g.pos[s].includes(CENTER) && CORNERS.includes(p)) ways++;
    for (const q of g.pos[s]) if (onTrack(q)) {
      const d = (hole - trackHole(s, q) + 56) % 56;
      if (d >= 1 && d <= 6 && q + d <= LAST) ways++;
    }
  }
  return Math.min(1, ways / 6);
}

function score(g, seat, careful) {
  let v = 0;
  for (const p of g.pos[seat]) {
    v += worth(p);
    if (careful && (onTrack(p) || p === CENTER)) v -= danger(g, seat, p) * worth(p);
  }
  if (g.pos[seat].includes(0) && g.pos[seat].includes(BASE)) v -= 6; // blocking our own door
  for (const s of g.seats) if (s !== seat) {
    const total = g.pos[s].reduce((a, p) => a + worth(p), 0);
    v -= total * (careful ? 0.5 + total / 600 : 0.4); // mind the leader most
  }
  return v;
}

// level: 0 easy (often picks at random), 1 fair (pushes ahead), 2 sharp (weighs risk)
export function chooseMove(g, moves, level, random = Math.random) {
  if (level === 0 && random() < 0.6) return moves[Math.floor(random() * moves.length)];
  let best = null, top = -Infinity;
  for (const mv of moves) {
    const t = { ...g, pos: g.pos.map(r => r.slice()), stats: g.stats.map(s => ({ ...s })) };
    applyMove(t, mv);
    const v = (t.winner === mv.seat ? 1e6 : 0) + score(t, mv.seat, level === 2) + random() * 0.01;
    if (v > top) { top = v; best = mv; }
  }
  return best;
}

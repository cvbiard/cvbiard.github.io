// Wahoo rules and computer players. No drawing here, so it can run anywhere.
//
// The track is 72 holes around a cross, numbered clockwise from the hole at the
// tip of seat 0's arm. Every edge has 7 holes, corners included, so a 6 runs corner to corner. A marble's position is counted from its own start hole:
//   -1 base · 0 start · 1..69 track (69 is the tip of its own arm)
//   70..73 home row · CENTER the hole in the middle
export const BASE = -1, LAST = 69, GOAL = 73, CENTER = 99;
export const CORNERS = [6, 24, 42, 60]; // inner corners: the ways out of the centre
export const ENTRY = CORNERS[0]; // the only way in: the inside corner of your own starting row
export const onTrack = p => p >= 0 && p <= LAST;
export const isHome = p => p > LAST && p <= GOAL;
export const trackHole = (seat, p) => (seat * 18 + 3 + p) % 72;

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
      if (p <= ENTRY && p + roll - 1 === ENTRY) add(m, p, [...steps(roll - 1), CENTER], 'center');
    }
  });
  return out;
}

// A marble is settled when it can't get any further into its home row.
export function settled(g, seat, p) {
  if (!isHome(p)) return false;
  for (let q = p + 1; q <= GOAL; q++) if (!ownAt(g, seat, q)) return false;
  return true;
}

// Reaching the centre earns a roll that must push a marble backwards, whoever owns
// it. That can pull one out of a home row unless it's settled. It can't pass or land
// on its owner's other marbles, or go back past its owner's start hole. Marbles in
// base and the centre stay put.
export function backMoves(g, by, roll) {
  const out = [];
  for (const seat of g.seats) g.pos[seat].forEach((from, marble) => {
    if (!(onTrack(from) || isHome(from)) || settled(g, seat, from) || from - roll < 0) return;
    const path = Array.from({ length: roll }, (_, i) => from - i - 1), to = from - roll;
    if (path.some(p => ownAt(g, seat, p))) return;
    out.push({ seat, marble, by, from, to, path, kind: 'back', bump: rivalAt(g, seat, to) });
  });
  return out;
}

export function applyMove(g, mv) {
  if (mv.bump) {
    const by = mv.by ?? mv.seat;
    g.pos[mv.bump.seat][mv.bump.marble] = BASE;
    if (by !== mv.bump.seat) g.stats[by].bumps++;
    g.stats[mv.bump.seat].bumped++;
  }
  g.pos[mv.seat][mv.marble] = mv.to;
  if (g.pos[mv.seat].every(isHome)) g.winner = mv.seat;
}

export const nextSeat = g => g.seats[(g.seats.indexOf(g.turn) + 1) % g.seats.length];

/* ---------- computer players ---------- */
const worth = p => p === BASE ? 0 : p === CENTER ? 44 : isHome(p) ? 85 + 3 * (p - LAST) : 12 + p;

// Chance (roughly) that a rival sends the marble at p back before our next turn.
function danger(g, seat, p) {
  let ways = 0;
  for (const s of g.seats) {
    if (s === seat) continue;
    if (p === CENTER) {
      for (const q of g.pos[s]) if (onTrack(q) && ENTRY - q >= 0 && ENTRY - q <= 5) ways++;
      continue;
    }
    const hole = trackHole(seat, p);
    if (g.pos[s].includes(BASE) && hole === trackHole(s, 0)) ways += 2;
    if (g.pos[s].includes(CENTER) && CORNERS.includes(p)) ways++;
    for (const q of g.pos[s]) if (onTrack(q)) {
      const d = (hole - trackHole(s, q) + 72) % 72;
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

// Sharp players imagine each option, then play the next round out many times
// with made-up dice and see which option leaves them best off on average. They never
// know what will really be rolled: the real die is rolled the same way for everyone.
const copy = g => ({ ...g, pos: g.pos.map(r => r.slice()), stats: g.stats.map(s => ({ ...s })) });
const total = (g, s) => g.pos[s].reduce((a, p) => a + worth(p), 0);
function quick(g, moves, by) { // a fast, sensible move for everyone in the imagined turns
  let best = moves[0], top = -Infinity;
  for (const m of moves) {
    let v = (worth(m.to) - worth(m.from)) * (m.seat === by ? 1 : -0.4);
    if (m.bump) v += worth(g.pos[m.bump.seat][m.bump.marble]) * (m.bump.seat === by ? -1 : 0.4);
    if (v > top) { top = v; best = m; }
  }
  return best;
}
function imagine(g, by, mv, roll, dice) {
  let seat = by, back = mv.kind === 'center' ? { six: roll === 6 } : null;
  const wasSix = mv.kind === 'back' ? g.back?.six : roll === 6;
  const next = () => { seat = g.seats[(g.seats.indexOf(seat) + 1) % g.seats.length]; };
  applyMove(g, mv);
  if (!back && !wasSix) next();
  for (const n of dice) {
    if (g.winner !== null) break;
    const moves = back ? backMoves(g, seat, n) : legalMoves(g, seat, n), m = moves.length ? quick(g, moves, seat) : null;
    if (m) applyMove(g, m);
    if (m?.kind === 'center') { back = { six: n === 6 }; continue; }
    const again = back ? back.six : n === 6;
    back = null; if (!again) next();
  }
  if (g.winner !== null) return g.winner === by ? 500 : -500;
  return score(g, by, true);
}
export const PLAN = { futures: 60, rolls: 1 }; // rolls: how far ahead, per player. Longer guesses proved less reliable.
function plan(g, moves, by, roll, random) {
  const sums = moves.map(() => 0);
  for (let i = 0; i < PLAN.futures; i++) {
    const dice = Array.from({ length: PLAN.rolls * g.seats.length }, () => 1 + Math.floor(random() * 6)); // same luck for every option
    moves.forEach((m, k) => { sums[k] += imagine(copy(g), by, m, roll, dice); });
  }
  return moves[sums.indexOf(Math.max(...sums))];
}

// Difficulty only changes how well a move is chosen, never the dice.
// level: 0 easy (often picks at random), 1 fair (pushes ahead), 2 sharp (plans ahead)
export function chooseMove(g, moves, level, roll, random = Math.random) {
  if (!moves.length) return null;
  const by = moves[0].by ?? moves[0].seat;
  if (moves.length === 1) return moves[0];
  if (level === 2) return plan(g, moves, by, roll, random);
  if (level === 0 && random() < 0.6) {
    const rivals = moves.filter(m => m.seat !== by), some = rivals.length ? rivals : moves;
    return some[Math.floor(random() * some.length)];
  }
  let best = null, top = -Infinity;
  for (const mv of moves) {
    const t = { ...g, pos: g.pos.map(r => r.slice()), stats: g.stats.map(s => ({ ...s })) };
    applyMove(t, mv);
    const v = (t.winner === by ? 1e6 : 0) + score(t, by, false) + random() * 0.01;
    if (v > top) { top = v; best = mv; }
  }
  return best;
}

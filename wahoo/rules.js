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

/* ---------- Party Mode ----------
   Players earn money each turn. Landing in the centre opens a shop with two random
   modifiers, which stay on that marble for the rest of the game. */
export const START_MONEY = 5, TURN_MONEY = 1, SHOP_SIZE = 2;
export const MODS = {
  double: { name: 'Double Time', price: 15, color: '#e0559a', text: 'This marble moves twice as many spaces, even when someone moves it backward.' },
  money: { name: 'Money Maker', price: 8, color: '#3fae5a', text: 'You earn double money every turn.' },
  both: { name: 'Two-Way', price: 10, color: '#35b5c9', text: 'Your rolls can move this marble forward or backward, but not back past your start hole.' },
  out: { name: 'Easy Out', price: 6, color: '#f28a2e', text: 'This marble can come out of base on any roll.' },
  iron: { name: 'Ironclad', price: 12, color: '#8d96a3', text: 'This marble can’t be bumped, but it moves 2 less than you roll. A 1 moves it backward.' },
  snow: { name: 'Snowball', price: 15, color: '#8a5cd6', text: 'This marble moves 1 more space each time you move it. Moving another of your marbles resets it.' },
};
const CHEAPEST = Math.min(...Object.values(MODS).map(m => m.price));
export const has = (g, seat, marble, mod) => !!g.party && g.mods[seat][marble].includes(mod);
export const income = (g, seat) => TURN_MONEY * 2 ** g.mods[seat].filter(m => m.includes('money')).length;
export function stockShop(g, seat, marble, random = Math.random) {
  const left = Object.keys(MODS).filter(id => !has(g, seat, marble, id)), offers = [];
  while (left.length && offers.length < SHOP_SIZE) offers.push(...left.splice(Math.floor(random() * left.length), 1));
  return offers;
}
export function buy(g, seat, marble, id) { g.money[seat] -= MODS[id].price; g.mods[seat][marble].push(id); }
// How far a roll moves one of your own marbles. Negative means backward.
export const distance = (g, seat, m, roll) => !g.party ? roll
  : (roll + (has(g, seat, m, 'snow') ? g.streak[seat][m] : 0) - (has(g, seat, m, 'iron') ? 2 : 0)) * (has(g, seat, m, 'double') ? 2 : 1);
// Going backward with Two-Way is a choice, so if that's all you can do you may stay put.
export const mayStay = moves => moves.length > 0 && moves.every(m => m.optional);

export function newGame(seats, first = seats[0], party = false) {
  const each = f => [0, 1, 2, 3].map(f);
  return { seats, turn: first, winner: null,
    ...(party && { party: true, money: each(() => START_MONEY), mods: each(() => each(() => [])), streak: each(() => each(() => 0)) }),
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

// A run of spaces for a marble, or null if it can't be done: it can't pass or land on
// its owner's other marbles, land on an Ironclad marble, or leave the board.
function travel(g, seat, marble, path, kind, extra) {
  if (!path.length || path.some(p => ownAt(g, seat, p))) return null;
  const to = path[path.length - 1], bump = rivalAt(g, seat, to);
  if (bump && has(g, bump.seat, bump.marble, 'iron')) return null;
  return { seat, marble, from: g.pos[seat][marble], to, path, kind, bump, ...extra };
}
const count = (p, n, dir = 1) => Array.from({ length: n }, (_, i) => p + dir * (i + 1));
function backward(g, seat, marble, n, kind, extra) {
  const p = g.pos[seat][marble];
  if (!(onTrack(p) || isHome(p)) || settled(g, seat, p) || p - n < 0) return null;
  return travel(g, seat, marble, count(p, n, -1), kind, extra);
}

// Every legal move for a roll. Marbles waiting in base with the same modifiers are
// interchangeable, so only one of each is offered.
export function legalMoves(g, seat, roll) {
  const out = [], waiting = new Set();
  const add = mv => { if (mv && !out.some(o => o.marble === mv.marble && o.to === mv.to)) out.push(mv); };
  g.pos[seat].forEach((p, m) => {
    if (p === BASE) {
      const kind = g.party ? [...g.mods[seat][m]].sort().join() + g.streak[seat][m] : '';
      if ((roll === 1 || roll === 6 || has(g, seat, m, 'out')) && !waiting.has(kind)) { waiting.add(kind); add(travel(g, seat, m, [0], 'out')); }
    } else if (p === CENTER) {
      if (roll === 1) for (const c of CORNERS) add(travel(g, seat, m, [c], 'leave'));
    } else {
      const forward = n => {
        if (p + n <= GOAL) add(travel(g, seat, m, count(p, n), p + n > LAST ? 'home' : 'move'));
        if (p <= ENTRY && p + n - 1 === ENTRY) add(travel(g, seat, m, [...count(p, n - 1), CENTER], 'center'));
      };
      const n = distance(g, seat, m, roll), either = has(g, seat, m, 'both');
      if (n > 0) forward(n); else if (n < 0) add(backward(g, seat, m, -n, 'reverse'));
      if (either && n > 0) add(backward(g, seat, m, n, 'reverse', { optional: true })); else if (either && n < 0) forward(-n);
      // Modifiers could make home impossible to fill, so there the plain roll works too.
      if (n !== roll && p + Math.max(n, roll) > LAST) forward(roll);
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
  for (const seat of g.seats) g.pos[seat].forEach((_, marble) => {
    const mv = backward(g, seat, marble, roll * (has(g, seat, marble, 'double') ? 2 : 1), 'back', { by });
    if (mv) out.push(mv);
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
  if (g.party && (mv.by ?? mv.seat) === mv.seat) // Snowball: only moving your own marbles counts
    g.streak[mv.seat] = g.streak[mv.seat].map((n, m) => m === mv.marble && has(g, mv.seat, m, 'snow') ? n + 1 : 0);
  g.pos[mv.seat][mv.marble] = mv.to;
  if (g.pos[mv.seat].every(isHome)) g.winner = mv.seat;
}

export const nextSeat = g => g.seats[(g.seats.indexOf(g.turn) + 1) % g.seats.length];

/* ---------- computer players ---------- */
const worth = p => p === BASE ? 0 : p === CENTER ? 44 : isHome(p) ? 85 + 3 * (p - LAST) : 12 + p;

// The same for all of a player's marbles at once in Party Mode, where modifiers change
// who can reach what: how many of each rival's six rolls could bump each marble.
function partyDanger(g, seat) {
  const ways = [0, 0, 0, 0];
  for (const s of g.seats) if (s !== seat) for (let n = 1; n <= 6; n++) {
    const hit = new Set(legalMoves(g, s, n).filter(m => m.bump?.seat === seat).map(m => m.bump.marble));
    for (const m of hit) ways[m]++;
  }
  return ways.map(w => Math.min(1, w / 6));
}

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
  const risk = careful && g.party ? partyDanger(g, seat) : null;
  g.pos[seat].forEach((p, m) => {
    v += worth(p);
    if (careful && (onTrack(p) || p === CENTER)) v -= (risk ? risk[m] : danger(g, seat, p)) * worth(p);
  });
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
const copy = g => ({ ...g, pos: g.pos.map(r => r.slice()), stats: g.stats.map(s => ({ ...s })), ...(g.party && { streak: g.streak.map(r => r.slice()) }) });
const total = (g, s) => g.pos[s].reduce((a, p) => a + worth(p), 0);
function quick(g, moves, by) { // a fast, sensible move for everyone in the imagined turns
  let best = moves[0], top = -Infinity;
  for (const m of moves) {
    let v = (worth(m.to) - worth(m.from)) * (m.seat === by ? 1 : -0.4);
    if (m.bump) v += worth(g.pos[m.bump.seat][m.bump.marble]) * (m.bump.seat === by ? -1 : 0.4);
    if (v > top) { top = v; best = m; }
  }
  return top < 0 && mayStay(moves) ? null : best;
}
// In Party Mode the centre is also a chance to shop.
const shopPull = (g, by, mv) => g.party && mv?.kind === 'center' && g.mods[by][mv.marble].length < Object.keys(MODS).length && g.money[by] >= CHEAPEST ? 12 : 0;
function imagine(g, by, mv, roll, dice) {
  let seat = by, back = mv?.kind === 'center' ? { six: roll === 6 } : null;
  const wasSix = mv?.kind === 'back' ? g.back?.six : roll === 6;
  const next = () => { seat = g.seats[(g.seats.indexOf(seat) + 1) % g.seats.length]; };
  if (mv) applyMove(g, mv);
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
  const sums = moves.map(m => shopPull(g, by, m) * PLAN.futures);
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
  if (mayStay(moves)) moves = [...moves, null]; // null: leave everything where it is
  if (moves.length === 1) return moves[0];
  if (level === 2) return plan(g, moves, by, roll, random);
  if (level === 0 && random() < 0.6) {
    const rivals = moves.filter(m => m && m.seat !== by), some = rivals.length ? rivals : moves;
    return some[Math.floor(random() * some.length)];
  }
  let best = null, top = -Infinity;
  for (const mv of moves) {
    const t = copy(g);
    if (mv) applyMove(t, mv);
    const v = (t.winner === by ? 1e6 : 0) + score(t, by, false) + shopPull(g, by, mv) + random() * 0.01;
    if (v > top) { top = v; best = mv; }
  }
  return best;
}

// What a computer buys: easy players grab anything, fair ones the priciest thing they
// can afford, and sharp ones what wins most often in practice games. null buys nothing.
// [with one rival, with more]: roughly how many extra games in 100 each modifier wins.
export const VALUE = { double: [4, 3], money: [1, 1], both: [4, 1.5], out: [3, 3.5], iron: [-13, 4], snow: [5, 9] };
export function chooseBuy(g, seat, offers, level, random = Math.random) {
  const can = offers.filter(id => MODS[id].price <= g.money[seat]);
  if (!can.length) return null;
  if (level === 0) return random() < 0.25 ? null : can[Math.floor(random() * can.length)];
  const rate = id => level === 1 ? MODS[id].price : VALUE[id][g.seats.length > 2 ? 1 : 0];
  const best = can.reduce((a, b) => rate(b) > rate(a) ? b : a);
  return level === 2 && rate(best) <= 0 ? null : best;
}

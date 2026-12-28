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
   Players earn money each turn for their marbles still in base. Landing in the centre opens a shop with two random
   modifiers, which stay on that marble for the rest of the game. A marble holds up to three. They only work while the
   marble is out of base, except the ones marked base. */
export const START_MONEY = 0, BASE_MONEY = 1, SHOP_SIZE = 2, SLOTS = 3;
export const OUT = 5, OUT_STEP = 5; // the price to bring a marble out of base, and how much each use adds for the rest of the game
export const REROLL = 5, REROLL_STEP = 1; // the first reroll's price, and how much each one adds until you leave the shop
export const MODS = {
  double: { name: 'Double Time', price: 15, color: '#e0559a', text: 'This marble moves twice as many spaces forward. Moving backward is the normal amount.' },
  both: { name: 'Two-Way', price: 10, color: '#35b5c9', text: 'Your rolls can move this marble forward or backward, but not back past your start hole.' },
  out: { name: 'Easy Out', price: 10, color: '#f28a2e', text: 'While this marble is out of base, your others can come out on any roll.' },
  iron: { name: 'Ironclad', price: 12, color: '#8d96a3', text: 'This marble can’t be bumped, but it moves 2 less than you roll. A 1 moves it backward. It needs a 3 to leave the center instead of a 1.' },
  snow: { name: 'Snowball', price: 15, color: '#8a5cd6', text: 'This marble moves 1 more space each time you move it. Moving another of your marbles resets it, and so does being sent to base.' },
  jump: { name: 'Leapfrog', price: 10, color: '#f5d327', text: 'All your marbles can jump over each other.' },
  flex: { name: 'Free Stride', price: 18, color: '#d62b2b', text: 'This marble can move the number you roll or any smaller number, even zero.' },
  start: { name: 'Jump Start', price: 9, color: '#3a62d8', base: true, text: 'When a roll brings this marble out of base, it also moves the number you rolled.' },
  invest: { name: 'Wise Investment', price: 10, color: '#3fae5a', base: true, text: 'This marble earns you $1 every turn, even when it isn’t in base.' },
  spirit: { name: 'Free Spirit', price: 14, color: '#f7f3ea', text: 'All your marbles can enter the center from any inside corner.' },
  deal: { name: 'Deal Hunter', price: 5, color: '#8a5a34', text: 'Shop rerolls cost you 25% less, rounded up.' },
  trick: { name: 'Trickster', price: 16, color: '#a4dc32', text: 'When you roll a 6, this marble can swap places with another marble on the board instead of moving. You don’t roll again after a swap. If it puts a rival’s marble in the center, the shop opens for them at the start of their next turn.' },
  versatile: { name: 'Versatile', price: 10, color: '#ffc2a1', text: 'Your backward rolls from the center can move a marble forward instead.' },
};
export const has = (g, seat, marble, mod) => !!g.party && g.mods[seat][marble].includes(mod);
// Is it working right now? The ones used through team() help all of the player's marbles.
const on = (g, seat, marble, mod) => has(g, seat, marble, mod) && (MODS[mod].base || g.pos[seat][marble] !== BASE);
const team = (g, seat, mod) => !!g.party && g.mods[seat].filter((_, m) => on(g, seat, m, mod)).length;
export const full = (g, seat, marble) => g.mods[seat][marble].length >= SLOTS;
// Everyone also earns more as the race heats up: one share for each marble the leader has home.
export const income = (g, seat) => BASE_MONEY * (g.pos[seat].filter((p, m) => p === BASE || on(g, seat, m, 'invest')).length
  + Math.max(...g.seats.map(s => g.pos[s].filter(isHome).length)));
const missing = (g, seat, marble) => Object.keys(MODS).filter(id => !has(g, seat, marble, id));
// Two random modifiers this marble doesn't have. A reroll avoids repeating the old ones while it can.
export function stockShop(g, seat, marble, random = Math.random, old = []) {
  const left = missing(g, seat, marble), offers = [];
  while (left.length && offers.length < SHOP_SIZE) {
    const fresh = left.filter(id => !old.includes(id)), from = fresh.length ? fresh : left;
    const id = from[Math.floor(random() * from.length)];
    left.splice(left.indexOf(id), 1); offers.push(id);
  }
  return offers;
}
export const rerollCost = (g, seat, rerolls) => Math.ceil((REROLL + REROLL_STEP * rerolls) * 0.75 ** team(g, seat, 'deal'));
export const canReroll = (g, seat, { marble, offers, rerolls }) => g.money[seat] >= rerollCost(g, seat, rerolls) && missing(g, seat, marble).some(id => !offers.includes(id));
export function buy(g, seat, marble, id) {
  const cost = MODS[id].price;
  g.money[seat] -= cost; g.cost[seat][marble][id] = cost; g.mods[seat][marble].push(id);
}
// Modifiers can be sold for half of what you paid at any point in your turn.
export const resale = (g, seat, marble, id) => Math.floor(g.cost[seat][marble][id] / 2);
export function sell(g, seat, marble, id) {
  g.money[seat] += resale(g, seat, marble, id); delete g.cost[seat][marble][id];
  g.mods[seat][marble] = g.mods[seat][marble].filter(m => m !== id);
  if (id === 'snow') g.streak[seat][marble] = 0;
}
// A number after Snowball and Ironclad. Negative means backward. Double Time comes after, and only forward.
const adjust = (g, seat, m, n) => n + (on(g, seat, m, 'snow') ? g.streak[seat][m] : 0) - (on(g, seat, m, 'iron') ? 2 : 0);

// Brings a Party Mode game saved by an older version up to date.
export function upgrade(g) {
  if (!g.party) return;
  g.outs ??= [0, 0, 0, 0];
  g.cost ??= g.mods.map(r => r.map(ids => Object.fromEntries(ids.map(id => [id, MODS[id]?.price ?? 8]))));
  g.mods.forEach((r, s) => r.forEach((ids, m) => { // modifiers that no longer exist are refunded
    for (const id of ids.filter(id => !MODS[id])) { g.money[s] += g.cost[s][m][id]; delete g.cost[s][m][id]; }
    r[m] = ids.filter(id => MODS[id]);
  }));
}

export function newGame(seats, first = seats[0], party = false) {
  const each = f => [0, 1, 2, 3].map(f);
  return { seats, turn: first, winner: null,
    ...(party && { party: true, money: each(() => START_MONEY), outs: each(() => 0), mods: each(() => each(() => [])), cost: each(() => each(() => ({}))), streak: each(() => each(() => 0)) }),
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

// A run of spaces for a marble, or null if it can't be done: it can't land on its owner's
// other marbles or pass them (unless one of them has Leapfrog), land on an Ironclad marble, or leave the board.
function travel(g, seat, marble, path, kind, extra) {
  if (!path.length) return null;
  const to = path[path.length - 1];
  if (team(g, seat, 'jump') ? ownAt(g, seat, to) : path.some(p => ownAt(g, seat, p))) return null;
  const bump = rivalAt(g, seat, to);
  if (bump && on(g, bump.seat, bump.marble, 'iron')) return null;
  return { seat, marble, from: g.pos[seat][marble], to, path, kind, bump, ...extra };
}
const count = (p, n, dir = 1) => Array.from({ length: n }, (_, i) => p + dir * (i + 1));
function backward(g, seat, marble, n, kind, extra) {
  const p = g.pos[seat][marble];
  if (!(onTrack(p) || isHome(p)) || settled(g, seat, p) || p - n < 0) return null;
  return travel(g, seat, marble, count(p, n, -1), kind, extra);
}

// Where a marble on the track or in its home row can go with a roll.
function steps(g, seat, m, roll, add) {
  const p = g.pos[seat][m];
  const forward = n => {
    if (p + n <= GOAL) add(travel(g, seat, m, count(p, n), p + n > LAST ? 'home' : 'move'));
    const corner = p + n - 1; // Free Spirit opens every inside corner
    if (p <= corner && (corner === ENTRY || (CORNERS.includes(corner) && team(g, seat, 'spirit')))) add(travel(g, seat, m, [...count(p, n - 1), CENTER], 'center'));
  };
  const twice = on(g, seat, m, 'double') ? 2 : 1, either = on(g, seat, m, 'both'), flex = on(g, seat, m, 'flex');
  for (let k = flex ? 1 : roll; k <= roll; k++) { // Free Stride: pick a number, then the other modifiers apply
    const n = adjust(g, seat, m, k), far = Math.abs(n);
    if (n > 0 || (n && either)) forward(far * twice);
    if (n < 0 || (n && either)) add(backward(g, seat, m, far, 'reverse'));
  }
}
// Coming out of base. Jump Start then moves the roll from the start hole, or stays there if it can't.
// "door" is a rival bumped off the start hole on the way through.
function comeOut(g, seat, m, roll, add) {
  const out = travel(g, seat, m, [0], 'out');
  if (!out || !has(g, seat, m, 'start')) return add(out);
  const t = copy(g), moves = []; t.pos[seat][m] = 0;
  if (out.bump) t.pos[out.bump.seat][out.bump.marble] = BASE;
  steps(t, seat, m, roll, mv => { if (mv) moves.push({ ...mv, from: BASE, path: [0, ...mv.path], kind: mv.kind === 'move' ? 'out' : mv.kind, door: out.bump }); });
  moves.forEach(add);
  if (!moves.length || on(t, seat, m, 'flex')) add(out);
}
// Paying brings a marble out without a roll, before you roll. One choice per different kind of marble.
export const outCost = (g, seat) => OUT + OUT_STEP * g.outs[seat];
export function paidOuts(g, seat) {
  if (!g.party || g.back || g.money[seat] < outCost(g, seat)) return [];
  const kinds = new Set();
  return g.pos[seat].flatMap((p, m) => {
    const kind = kindOf(g, seat, m);
    if (p !== BASE || kinds.has(kind)) return [];
    kinds.add(kind);
    return travel(g, seat, m, [0], 'out', { paid: outCost(g, seat) }) ?? [];
  });
}
const kindOf = (g, seat, m) => g.party ? [...g.mods[seat][m]].sort().join() + g.streak[seat][m] : '';

// Trickster: every marble this one could trade places with. Both have to end up somewhere they could stand:
// home rows are only for their owner, and nobody stands on the two holes between their home row and start hole.
function swaps(g, seat, marble, add) {
  const from = g.pos[seat][marble], open = p => onTrack(p) || p === CENTER;
  const seenBy = (s, by, p) => p === CENTER || s === by ? p : (trackHole(s, p) - trackHole(by, 0) + 72) % 72;
  for (const s of g.seats) g.pos[s].forEach((q, m) => {
    if (q === BASE || (s === seat && m === marble) || (s !== seat && !(open(from) && open(q)))) return;
    const to = seenBy(s, seat, q), back = seenBy(seat, s, from);
    if (s === seat || (open(to) && open(back))) add({ seat, marble, from, to, path: [], kind: 'swap', bump: null, other: { seat: s, marble: m, from: q, to: back } });
  });
}

// Every legal move for a roll. Marbles waiting in base with the same modifiers are
// interchangeable, so only one of each is offered.
export const sameMove = (a, b) => a.seat === b.seat && a.marble === b.marble && a.to === b.to && (a.kind === 'swap') === (b.kind === 'swap');
export function legalMoves(g, seat, roll) {
  const out = [], waiting = new Set();
  const add = mv => { if (mv && !out.some(o => sameMove(o, mv))) out.push(mv); };
  g.pos[seat].forEach((p, m) => {
    if (roll === 6 && p !== BASE && on(g, seat, m, 'trick')) swaps(g, seat, m, add);
    if (p === BASE) {
      const kind = kindOf(g, seat, m);
      if ((roll === 1 || roll === 6 || team(g, seat, 'out')) && !waiting.has(kind)) { waiting.add(kind); comeOut(g, seat, m, roll, add); }
    } else if (p === CENTER) {
      if (roll === (on(g, seat, m, 'iron') ? 3 : 1)) for (const c of CORNERS) add(travel(g, seat, m, [c], 'leave'));
    } else {
      steps(g, seat, m, roll, add);
      // Moving zero is the same whichever marble does it, so it's offered once.
      if (on(g, seat, m, 'flex') && !out.some(o => o.kind === 'stay')) out.push(stay(g, seat, m));
    }
  });
  if (out.length && out.every(o => o.kind === 'swap')) out.push(stay(g, seat, out[0].marble)); // a swap is never forced
  return out;
}

// A marble is settled when it can't get any further into its home row. Then nothing moves it back.
export function settled(g, seat, p) {
  if (!isHome(p)) return false;
  for (let q = p + 1; q <= GOAL; q++) if (!ownAt(g, seat, q)) return false;
  return true;
}

// Reaching the centre earns a roll that must push a marble backwards, whoever owns
// it. That can pull one out of a home row unless it's settled. It can't pass or land
// on its owner's other marbles, or go back past its owner's start hole. Marbles in
// base and the centre stay put. A 6 earns another one. Versatile lets it push forward too,
// by the plain roll, but not into the centre.
export const versatile = (g, seat) => team(g, seat, 'versatile') > 0;
export function backMoves(g, by, roll) {
  const out = [];
  for (const seat of g.seats) g.pos[seat].forEach((_, marble) => {
    const mv = backward(g, seat, marble, roll, 'back', { by });
    if (mv) out.push(mv);
    const p = g.pos[seat][marble];
    if (!versatile(g, by) || p === BASE || p === CENTER || p + roll > GOAL) return;
    const ahead = travel(g, seat, marble, count(p, roll), 'back', { by, ahead: true });
    if (ahead) out.push(ahead);
  });
  return out;
}

const stay = (g, seat, marble) => ({ seat, marble, from: g.pos[seat][marble], to: g.pos[seat][marble], path: [], kind: 'stay', bump: null });
export const bumps = mv => [mv.door, mv.bump].filter(Boolean);
// A swap that puts a rival's marble in the centre. It opens the shop for them before their next roll:
// g.invited lists those visits as { seat, marble } until they happen.
const sendsIn = mv => mv.kind === 'swap' && mv.other.seat !== mv.seat && mv.other.to === CENTER;
export function applyMove(g, mv) {
  if (mv.kind === 'stay') return;
  if (mv.kind === 'swap') {
    g.pos[mv.seat][mv.marble] = mv.to; g.pos[mv.other.seat][mv.other.marble] = mv.other.to; // doesn't count as moving
    if (sendsIn(mv)) g.invited = [...(g.invited ?? []).filter(v => v.seat !== mv.other.seat || v.marble !== mv.other.marble), { seat: mv.other.seat, marble: mv.other.marble }];
    return;
  }
  if (mv.paid) { g.money[mv.seat] -= mv.paid; g.outs[mv.seat]++; }
  for (const hit of bumps(mv)) {
    const by = mv.by ?? mv.seat;
    g.pos[hit.seat][hit.marble] = BASE;
    if (g.party) g.streak[hit.seat][hit.marble] = 0;
    if (by !== hit.seat) g.stats[by].bumps++;
    g.stats[hit.seat].bumped++;
  }
  if (g.party && !mv.paid && (mv.by ?? mv.seat) === mv.seat) // Snowball: only moving your own marbles counts, not paying
    g.streak[mv.seat] = g.streak[mv.seat].map((n, m) => m === mv.marble && on(g, mv.seat, m, 'snow') ? n + 1 : 0);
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
    const hit = new Set(legalMoves(g, s, n).flatMap(bumps).filter(b => b.seat === seat).map(b => b.marble));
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
const AGAIN = 8; // roughly what the extra roll given up by a swap is worth
function quick(g, moves, by) { // a fast, sensible move for everyone in the imagined turns
  let best = moves[0], top = -Infinity;
  for (const m of moves) {
    let v = (worth(m.to) - worth(m.from)) * (m.seat === by ? 1 : -0.4);
    if (m.kind === 'swap') v += (worth(m.other.to) - worth(m.other.from)) * (m.other.seat === by ? 1 : -0.4) - AGAIN;
    for (const b of bumps(m)) v += worth(g.pos[b.seat][b.marble]) * (b.seat === by ? -1 : 0.4);
    if (v > top) { top = v; best = m; }
  }
  return best;
}
const CHEAPEST = Math.min(...Object.values(MODS).map(m => m.price));
// In Party Mode the centre is also a chance to shop, for a rival too if they're swapped into it.
const canShop = (g, seat, marble) => g.party && !full(g, seat, marble) && g.money[seat] >= CHEAPEST;
const shopPull = (g, by, mv) => mv.kind === 'center' && canShop(g, by, mv.marble) ? 12 : sendsIn(mv) && canShop(g, mv.other.seat, mv.other.marble) ? -5 : 0;
function imagine(g, by, mv, roll, dice) {
  let seat = by, back = mv.kind === 'back' ? g.back ?? {} : null;
  const step = (m, n) => {
    if (m) applyMove(g, m);
    if (m?.kind === 'center') { back = { six: n === 6 }; return; }
    if (back && n === 6) return; // a 6 going backward earns another backward roll
    const again = back ? back.six : n === 6 && m?.kind !== 'swap';
    back = null; if (!again) seat = g.seats[(g.seats.indexOf(seat) + 1) % g.seats.length];
  };
  step(mv, roll);
  for (const n of dice) {
    if (g.winner !== null) break;
    const moves = back ? backMoves(g, seat, n) : legalMoves(g, seat, n);
    step(moves.length ? quick(g, moves, seat) : null, n);
  }
  if (g.winner !== null) return g.winner === by ? 500 : -500;
  return score(g, by, true);
}
export const PLAN = { futures: 60, rolls: 1 }; // rolls: how far ahead, per player. Longer guesses proved less reliable.
function plan(g, moves, by, roll, random) {
  // Modifiers can give dozens of options, so share the thinking between them.
  const futures = Math.max(15, Math.min(PLAN.futures, Math.round(PLAN.futures * 6 / moves.length)));
  const sums = moves.map(m => shopPull(g, by, m) * futures);
  for (let i = 0; i < futures; i++) {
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
    const t = copy(g);
    applyMove(t, mv);
    const v = (t.winner === by ? 1e6 : 0) + score(t, by, false) + shopPull(g, by, mv) - (mv.kind === 'swap' ? AGAIN : 0) + random() * 0.01;
    if (v > top) { top = v; best = mv; }
  }
  return best;
}

// What a computer buys: easy players grab anything, fair ones the priciest thing they
// can afford, and sharp ones what wins most often in practice games. null buys nothing.
// [with one rival, with more]: roughly how many extra games in 100 each modifier wins.
export const VALUE = { double: [-7, -2], both: [2, 0.5], out: [3, 5], iron: [-24, 3], snow: [4, 5.5], jump: [10, 3], flex: [12, 11], start: [2, 4], invest: [2, 0.5], spirit: [12, 7], deal: [0, 0], trick: [2, 15], versatile: [2, 4] };
// A second one of these on the same team adds nothing.
const spare = (g, seat, id) => ['jump', 'spirit', 'out', 'versatile'].includes(id) && g.mods[seat].some(m => m.includes(id));
const value = (g, id) => VALUE[id][g.seats.length > 2 ? 1 : 0];
// Sharp players pay for a reroll when the average new pair beats what's on offer by enough
// to be worth the money (a dollar spent well wins them roughly 0.4 extra games in 100).
export function chooseReroll(g, seat, shop, level) {
  if (level < 2 || !canReroll(g, seat, shop)) return false;
  const floor = full(g, seat, shop.marble) ? Math.max(0, Math.min(...g.mods[seat][shop.marble].map(id => value(g, id)))) : 0; // it would replace something
  const best = (ids, cash) => Math.max(floor, ...ids.filter(id => MODS[id].price <= cash && !spare(g, seat, id)).map(id => value(g, id)));
  const left = missing(g, seat, shop.marble), fresh = left.filter(id => !shop.offers.includes(id)), cash = g.money[seat] - rerollCost(g, seat, shop.rerolls);
  const pairs = fresh.length > 1 ? fresh.flatMap((a, i) => fresh.slice(i + 1).map(b => [a, b])) : left.filter(id => id !== fresh[0]).map(b => [fresh[0], b]);
  return pairs.reduce((sum, p) => sum + best(p, cash), 0) / pairs.length > best(shop.offers, g.money[seat]) + 0.4 * rerollCost(g, seat, shop.rerolls);
}
const rating = (g, level) => id => level === 1 ? MODS[id].price : value(g, id);
// With all three slots full, a computer sells its worst modifier if the shop has a better one it can then afford.
export function chooseSwap(g, seat, { marble, offers }, level) {
  if (!level || g.mods[seat][marble].length !== SLOTS) return null; // (older saved games can hold more)
  const rate = rating(g, level), worst = g.mods[seat][marble].reduce((a, b) => rate(b) < rate(a) ? b : a);
  const t = without(g, seat, marble, [worst]), back = resale(g, seat, marble, worst);
  t.money = g.money.map((n, s) => s === seat ? n + back : n);
  const id = chooseBuy(t, seat, offers, level);
  return id && rate(id) - rate(worst) > (level === 2 ? 0.4 * Math.max(0, MODS[id].price - back) : 0) ? worst : null;
}
// Which marble a computer pays to bring out before it rolls, or null. In practice games, paying
// wins more against one rival. Against several, the shop is a better use of the money unless nothing is on the board.
export function chooseOut(g, seat, level, random = Math.random) {
  const options = paidOuts(g, seat);
  if (!options.length || (level === 0 && random() < 0.6)) return null;
  if (level === 2 && g.seats.length > 2 && g.pos[seat].some(p => onTrack(p) || p === CENTER)) return null;
  const rate = rating(g, level), sum = mv => g.mods[seat][mv.marble].reduce((a, id) => a + rate(id), 0);
  return options.reduce((a, b) => sum(b) > sum(a) ? b : a);
}
export function chooseBuy(g, seat, offers, level, random = Math.random) {
  const can = offers.filter(id => MODS[id].price <= g.money[seat] && !(level && spare(g, seat, id)));
  if (!can.length) return null;
  if (level === 0) return random() < 0.25 ? null : can[Math.floor(random() * can.length)];
  const rate = rating(g, level), best = can.reduce((a, b) => rate(b) > rate(a) ? b : a);
  return level === 2 && rate(best) <= 0 ? null : best;
}

// Would selling something of yours give you a move you don't have with this roll?
const without = (g, seat, marble, ids) => {
  const t = copy(g);
  t.mods = g.mods.map((r, s) => s === seat ? r.map((l, m) => m === marble ? l.filter(id => !ids.includes(id)) : l) : r);
  if (ids.includes('snow')) t.streak[seat][marble] = 0;
  return t;
};
export function saleHelps(g, seat, roll) {
  if (!g.party || g.back) return false;
  const now = legalMoves(g, seat, roll);
  return g.mods[seat].some((ids, m) => ids.length && [...ids.map(id => [id]), ids].some(some =>
    legalMoves(without(g, seat, m, some), seat, roll).some(mv => !now.some(o => sameMove(o, mv)))));
}

// What a computer sells, or null. All of them sell when no roll could move them forward any more
// (Double Time can only cover even distances, for example). Sharp players also sell to win on
// the spot, and cash in modifiers that are no use to a marble that's home for good.
export function chooseSale(g, seat, level, roll = null) {
  const owned = g.mods[seat].flatMap((ids, marble) => ids.map(id => ({ marble, id })));
  if (!owned.length) return null;
  const rolls = [1, 2, 3, 4, 5, 6];
  if (level === 2) {
    if (roll) {
      const wins = t => legalMoves(t, seat, roll).some(m => { const u = copy(t); applyMove(u, m); return u.winner === seat; });
      return wins(g) ? null : owned.find(o => wins(without(g, seat, o.marble, [o.id]))) ?? null;
    }
    const idle = owned.find(o => !['flex', 'jump', 'spirit', 'deal', 'invest', 'out', 'versatile'].includes(o.id) && settled(g, seat, g.pos[seat][o.marble]));
    if (idle) return idle;
  }
  if (roll) return null;
  const ways = t => rolls.filter(n => legalMoves(t, seat, n).some(m => !['stay', 'reverse', 'swap'].includes(m.kind))).length;
  if (ways(g)) return null;
  const best = owned.map(o => ({ ...o, ways: ways(without(g, seat, o.marble, [o.id])) })).sort((a, b) => b.ways - a.ways)[0];
  if (best.ways) return { marble: best.marble, id: best.id };
  // One sale isn't enough: start with a marble that would be free without any of them.
  return owned.find(o => ways(without(g, seat, o.marble, g.mods[seat][o.marble]))) ?? null;
}

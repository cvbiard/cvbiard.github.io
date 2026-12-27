// Browser-to-browser connections for online games. PeerJS's free public service
// introduces the players; after that messages go straight between browsers.
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const HASH = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const PREFIX = 'clarkbiard-wahoo-party7-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const random = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => LETTERS[v % LETTERS.length]).join('');

let loading;
function load() {
  return loading ??= new Promise((ok, no) => {
    const s = document.createElement('script');
    Object.assign(s, { src: LIB, integrity: HASH, crossOrigin: 'anonymous', onload: () => ok(window.Peer) });
    s.onerror = () => { loading = null; s.remove(); no(new Error('library')); };
    document.head.append(s);
  });
}

// One connection, with a heartbeat because browsers can be slow to notice a lost one.
function link(conn, on) {
  let seen = Date.now(), dead = false;
  const me = {
    send(m) { if (!dead && conn.open) conn.send(m); },
    close() { dead = true; clearInterval(beat); setTimeout(() => conn.close(), 200); }, // let the last message out
  };
  const lost = () => { if (dead) return; dead = true; clearInterval(beat); conn.close(); on.lost(me); };
  const beat = setInterval(() => { if (Date.now() - seen > 20000) lost(); else me.send({ t: 'ping' }); }, 4000);
  conn.on('data', m => { seen = Date.now(); if (!dead && m && typeof m === 'object' && m.t !== 'ping') on.message(me, m); });
  conn.on('close', lost); conn.on('error', lost);
  return me;
}

// The free service sometimes refuses a connection for no lasting reason, so try a
// few times before giving up. Other errors (like a wrong code) are final.
const TRIES = 5, PAUSE = 1500;
const HICCUPS = ['network', 'server-error', 'socket-error', 'socket-closed'];
const pause = () => new Promise(r => setTimeout(r, PAUSE));
async function library() {
  for (let n = 1; ; n++) try { return await load(); } catch (e) { if (n === TRIES) throw e; await pause(); }
}

// on: ready(), message(link, msg), lost(link), failed(kind)
export async function openRoom(code, on) {
  const Peer = await library();
  let peer, shut = false, ready = false, tries = 0;
  const start = () => {
    if (shut) return;
    const p = peer = new Peer(PREFIX + code);
    let done = false;
    const again = ms => { done = true; p.destroy(); setTimeout(start, ms); };
    p.on('open', () => { if (!shut && !ready) { ready = true; on.ready(); } });
    p.on('connection', c => { const l = link(c, on); if (shut) l.close(); });
    p.on('disconnected', () => setTimeout(() => { if (!shut && ready && !p.destroyed && p.disconnected) p.reconnect(); }, 2000));
    p.on('error', e => {
      if (shut || done) return;
      // After a refresh the old room can linger for a few seconds, so keep trying.
      if (e.type === 'unavailable-id') again(2500);
      else if (ready) return;
      else if (HICCUPS.includes(e.type) && ++tries < TRIES) again(PAUSE);
      else { done = true; on.failed(e.type); }
    });
  };
  start();
  const close = () => { shut = true; peer.destroy(); };
  addEventListener('pagehide', close);
  return { close };
}

// on: open(link), message(link, msg), lost(), failed(kind)
export async function joinRoom(code, on) {
  const Peer = await library();
  let peer, limit, shut = false, opened = false, tries = 0;
  const stop = () => { shut = true; clearTimeout(limit); const p = peer; setTimeout(() => p.destroy(), 300); };
  const fail = kind => { if (shut) return; stop(); on.failed(kind); };
  const start = () => {
    if (shut) return;
    const p = peer = new Peer();
    let done = false;
    clearTimeout(limit); limit = setTimeout(() => fail('timeout'), 15000);
    p.on('open', () => {
      if (shut || done) return;
      const conn = p.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      const l = link(conn, { message: (_, m) => { if (!shut) on.message(l, m); },
        lost: () => { if (shut || done) return; if (!opened) return fail('timeout'); stop(); on.lost(); } });
      conn.on('open', () => { opened = true; clearTimeout(limit); if (!shut) on.open(l); });
    });
    p.on('error', e => {
      if (opened || shut || done) return;
      if (HICCUPS.includes(e.type) && ++tries < TRIES) { done = true; p.destroy(); setTimeout(start, PAUSE); }
      else fail(e.type);
    });
  };
  start();
  addEventListener('pagehide', () => peer.destroy());
  return { close: stop };
}

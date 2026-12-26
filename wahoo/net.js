// Browser-to-browser connections for online games. PeerJS's free public service
// introduces the players; after that messages go straight between browsers.
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const HASH = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const PREFIX = 'clarkbiard-wahoo-';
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

// on: ready(), message(link, msg), lost(link), failed(kind)
export async function openRoom(code, on) {
  const Peer = await load();
  let peer, shut = false, ready = false;
  const start = () => {
    peer = new Peer(PREFIX + code);
    peer.on('open', () => { if (!shut && !ready) { ready = true; on.ready(); } });
    peer.on('connection', c => { const l = link(c, on); if (shut) l.close(); });
    peer.on('disconnected', () => setTimeout(() => { if (!shut && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000));
    peer.on('error', e => {
      if (shut) return;
      // After a refresh the old room can linger for a few seconds, so keep trying.
      if (e.type === 'unavailable-id') { peer.destroy(); setTimeout(() => { if (!shut) start(); }, 2500); }
      else if (!ready) on.failed(e.type);
    });
  };
  start();
  const close = () => { shut = true; peer.destroy(); };
  addEventListener('pagehide', close);
  return { close };
}

// on: open(link), message(link, msg), lost(), failed(kind)
export async function joinRoom(code, on) {
  const Peer = await load();
  let shut = false, opened = false;
  const peer = new Peer();
  const fail = kind => { if (shut) return; stop(); on.failed(kind); };
  const stop = () => { shut = true; clearTimeout(limit); setTimeout(() => peer.destroy(), 300); };
  const limit = setTimeout(() => fail('timeout'), 15000);
  peer.on('open', () => {
    if (shut) return;
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    const l = link(conn, { message: (_, m) => { if (!shut) on.message(l, m); },
      lost: () => { if (shut) return; if (!opened) return fail('timeout'); stop(); on.lost(); } });
    conn.on('open', () => { opened = true; clearTimeout(limit); if (!shut) on.open(l); });
  });
  peer.on('error', e => { if (!opened) fail(e.type); });
  addEventListener('pagehide', () => peer.destroy());
  return { close: stop };
}

// Takımlar Yarışıyor — TikTok hediye köprüsü
// TikTok canlı yayınındaki hediyeleri okur, oyun sayfasına WebSocket ile gönderir.
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const lib = require('tiktok-live-connector');
const { parse, createCounter } = require('./gifts');

const Conn = lib.TikTokLiveConnection || lib.WebcastPushConnection;
const EV = lib.WebcastEvent || {};

const app = express();
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '7d',
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); }
}));
app.get('/health', (req, res) => res.send('ok'));
// Yüklü sesler: music/takım.mp3 ve voice/anons.mp3
function audioList(dir) {
  return (req, res) => fs.readdir(path.join(__dirname, 'public', dir), (err, files) => {
    const out = {};
    (files || []).forEach(f => {
      const m = /^([a-z0-9_]+)\.(mp3|m4a|wav|ogg)$/i.exec(f);
      if (m) out[m[1].toLowerCase()] = dir + '/' + f;
    });
    res.json(out);
  });
}
app.get('/music-list', audioList('music'));
app.get('/voice-list', audioList('voice'));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let user = (process.env.TIKTOK_USERNAME || 'fireandice.live').replace(/^@/, '').trim();
let conn = null;
let state = 'idle';
let info = '';
let retryT = null;
let giftList = [];
let catalog = {};
const count = createCounter(); // yeniden bağlanınca sıfırlanmaz, aynı hediye iki kez sayılmaz

function send(o) {
  const m = JSON.stringify(o);
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(m); });
}
function setState(s, i) {
  state = s; info = i || '';
  console.log('[durum]', s, user, info);
  send({ t: 'state', state, user, info });
}
function retry() {
  clearTimeout(retryT);
  retryT = setTimeout(connect, 20000); // yayın kapalıysa 20 sn'de bir tekrar dener
}

// TikTok'un güncel hediye listesi: ad, jeton ve gerçek resim
function loadGifts(c) {
  const f = c.fetchAvailableGifts || c.getAvailableGifts;
  if (!f) return;
  Promise.resolve().then(() => f.call(c)).then(res => {
    const list = Array.isArray(res) ? res : ((res && (res.gifts || (res.data && res.data.gifts))) || []);
    if (!list.length) return;
    list.forEach(x => { catalog[String(x.id)] = x; });
    const pic = o => { const l = o && (o.url_list || o.urlList); return Array.isArray(l) ? (l[0] || '') : ''; };
    giftList = list.map(x => ({ id: String(x.id), name: x.name, dia: x.diamond_count || x.diamondCount || 0, img: pic(x.image) || pic(x.icon) }));
    console.log('[hediye listesi]', giftList.length);
    send({ t: 'gifts', list: giftList });
  }).catch(e => console.log('[hediye listesi alınamadı]', String((e && e.message) || e).slice(0, 120)));
}

function connect() {
  clearTimeout(retryT);
  if (conn) { const old = conn; conn = null; try { Promise.resolve(old.disconnect()).catch(() => {}); } catch (e) {} }
  if (!user) { setState('idle'); return; }

  const opts = { processInitialData: false, enableExtendedGiftInfo: true };
  if (process.env.SIGN_API_KEY) opts.signApiKey = process.env.SIGN_API_KEY;
  const c = new Conn(user, opts);
  conn = c;
  setState('connecting');

  c.on(EV.GIFT || 'gift', d => {
    if (c !== conn) return;
    const p = parse(d, catalog);
    const add = count(p);
    if (add > 0) {
      console.log('[hediye]', p.nick, p.name, 'x' + add, p.dia + ' jeton');
      send({ t: 'gift', id: p.id, name: p.name, count: add, dia: p.dia, nick: p.nick, uid: p.uid, img: p.img, av: p.av });
    }
  });
  // Yayına giren ve takip edenler: yalnızca ekranda selam, puan yok
  const hello = (kind, d) => {
    if (c !== conn) return;
    const u = d.user || {};
    const uid = String(d.userId || u.id || u.userId || d.uniqueId || u.displayId || u.uniqueId || '');
    const nick = String(d.uniqueId || u.displayId || u.uniqueId || d.nickname || u.nickname || '').slice(0, 40);
    if (uid && nick) send({ t: 'hello', kind, uid, nick });
  };
  c.on(EV.MEMBER || 'member', d => hello('join', d));
  c.on(EV.FOLLOW || 'follow', d => hello('follow', d));
  // Kelime yarışması: cevaplar yorumdan okunur
  c.on(EV.CHAT || 'chat', d => {
    if (c !== conn) return;
    const p = parse(d), text = String(d.comment || d.content || '').slice(0, 120);
    if (text && p.nick) send({ t: 'chat', uid: p.uid, nick: String(p.nick).slice(0, 40), av: p.av, text });
  });
  c.on('error', e => console.log('[hata]', String((e && (e.info || e.message)) || e).slice(0, 200)));
  c.on(EV.STREAM_END || 'streamEnd', () => { if (c === conn) { setState('ended'); retry(); } });
  c.on(EV.DISCONNECTED || 'disconnected', () => { if (c === conn) { setState('disconnected'); retry(); } });

  c.connect()
    .then(() => {
      if (c !== conn) return;
      setState('live');
      loadGifts(c);
    })
    .catch(e => {
      if (c !== conn) return;
      if (!giftList.length) loadGifts(c); // yayın kapalıyken de hediye resimlerini almayı dener
      setState('offline', String((e && e.message) || e).slice(0, 160));
      retry();
    });
}

wss.on('connection', ws => {
  ws.send(JSON.stringify({ t: 'state', state, user, info }));
  if (giftList.length) ws.send(JSON.stringify({ t: 'gifts', list: giftList }));
  ws.on('message', m => {
    let o; try { o = JSON.parse(m); } catch (e) { return; }
    if (o.t === 'connect' && typeof o.user === 'string') {
      const next = o.user.replace(/^@/, '').trim().slice(0, 40);
      // Sayfa yenilenince çalışan bağlantıyı koparma: o arada gelen hediyeler kaybolur
      if (!o.force && next === user && (state === 'live' || state === 'connecting')) return;
      user = next;
      connect();
    }
    if (o.t === 'ping') ws.send('{"t":"pong"}');
  });
});

server.listen(process.env.PORT || 3000, () => {
  console.log('Kelime Yarışması çalışıyor, port', process.env.PORT || 3000);
  connect();
});

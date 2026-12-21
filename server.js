// Ülkeler Yarışıyor — TikTok hediye köprüsü
// TikTok canlı yayınındaki hediyeleri okur, oyun sayfasına WebSocket ile gönderir.
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const lib = require('tiktok-live-connector');

const Conn = lib.TikTokLiveConnection || lib.WebcastPushConnection;
const EV = lib.WebcastEvent || {};
const MUSIC = path.join(__dirname, 'public', 'music');

const app = express();
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '7d',
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); }
}));
app.get('/health', (req, res) => res.send('ok'));
// Hangi ülkenin marşı yüklü: music klasöründeki xx.mp3 dosyaları
app.get('/music-list', (req, res) => {
  fs.readdir(MUSIC, (err, files) => {
    const out = {};
    (files || []).forEach(f => {
      const m = /^([a-z]{2})\.(mp3|m4a|wav|ogg)$/i.exec(f);
      if (m) out[m[1].toLowerCase()] = 'music/' + f;
    });
    res.json(out);
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let user = (process.env.TIKTOK_USERNAME || 'fireandice.live').replace(/^@/, '').trim();
let conn = null;
let state = 'idle';
let info = '';
let retryT = null;
let giftList = [];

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

function connect() {
  clearTimeout(retryT);
  if (conn) { try { conn.disconnect(); } catch (e) {} conn = null; }
  if (!user) { setState('idle'); return; }

  const opts = { processInitialData: false, enableExtendedGiftInfo: true };
  if (process.env.SIGN_API_KEY) opts.signApiKey = process.env.SIGN_API_KEY;
  const c = new Conn(user, opts);
  conn = c;
  setState('connecting');

  const streak = {};
  c.on(EV.GIFT || 'gift', d => {
    if (c !== conn) return;
    const g = d.giftDetails || {};
    const ext = d.extendedGiftInfo || {};
    const u = d.user || {};
    const name = d.giftName || g.giftName || ext.name || ('Hediye ' + d.giftId);
    const type = d.giftType != null ? d.giftType : g.giftType;
    const dia = d.diamondCount || g.diamondCount || ext.diamond_count || 1;
    const uid = d.userId || u.userId || d.uniqueId || u.uniqueId || '?';
    const nick = d.nickname || u.nickname || d.uniqueId || u.uniqueId || '';
    const rc = d.repeatCount || 1;
    const img = d.giftPictureUrl || (g.giftImage && g.giftImage.giftPictureUrl) || (ext.image && ext.image.url_list && ext.image.url_list[0]) || '';
    let add;
    if (type === 1) {
      // Seri (combo) hediye: her olayda sadece yeni gelen kısmı say
      const k = uid + ':' + d.giftId;
      const prev = streak[k] || 0;
      add = Math.max(0, rc - prev);
      streak[k] = Math.max(prev, rc);
      if (d.repeatEnd) delete streak[k];
    } else {
      add = rc;
    }
    if (add > 0) {
      console.log('[hediye]', nick, name, 'x' + add);
      send({ t: 'gift', id: d.giftId, name, count: add, dia, nick, uid: String(uid), img });
    }
  });
  c.on(EV.LIKE || 'like', d => {
    if (c !== conn) return;
    const u = d.user || {};
    send({ t: 'like', n: d.likeCount || 1, uid: String(d.userId || u.userId || d.uniqueId || u.uniqueId || ''), nick: d.nickname || u.nickname || d.uniqueId || u.uniqueId || '' });
  });
  c.on(EV.CHAT || 'chat', d => {
    if (c !== conn) return;
    const u = d.user || {};
    send({ t: 'chat', text: String(d.comment || '').slice(0, 120), uid: String(d.userId || u.userId || d.uniqueId || u.uniqueId || ''), nick: d.nickname || u.nickname || d.uniqueId || u.uniqueId || '' });
  });
  c.on(EV.STREAM_END || 'streamEnd', () => { if (c === conn) { setState('ended'); retry(); } });
  c.on(EV.DISCONNECTED || 'disconnected', () => { if (c === conn) { setState('disconnected'); retry(); } });

  c.connect()
    .then(() => {
      if (c !== conn) return;
      setState('live');
      const f = c.fetchAvailableGifts || c.getAvailableGifts;
      if (f) Promise.resolve(f.call(c)).then(list => {
        giftList = (list || []).map(x => ({ id: x.id, name: x.name, dia: x.diamond_count,
          img: (x.image && x.image.url_list && x.image.url_list[0]) || (x.icon && x.icon.url_list && x.icon.url_list[0]) || '' }));
        send({ t: 'gifts', list: giftList });
      }).catch(() => {});
    })
    .catch(e => {
      if (c !== conn) return;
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
      user = o.user.replace(/^@/, '').trim().slice(0, 40);
      connect();
    }
    if (o.t === 'ping') ws.send('{"t":"pong"}');
  });
});

server.listen(process.env.PORT || 3000, () => {
  console.log('Ülkeler Yarışıyor çalışıyor, port', process.env.PORT || 3000);
  connect();
});

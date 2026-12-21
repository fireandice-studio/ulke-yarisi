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

// Marşlar: music klasöründe yoksa Wikimedia Commons'taki serbest kayıtlardan indirilir
const ANTHEMS = {
  tr: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/6/64/Ceddin_Deden.ogg/Ceddin_Deden.ogg.mp3', // Ceddin Deden (CC BY-SA 4.0, Mahmoud Gul)
  ku: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/8/86/Kurdistan_%28Instrumental%29.ogg/Kurdistan_%28Instrumental%29.ogg.mp3',
  in: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/9/94/Jana_Gana_Mana_instrumental.ogg/Jana_Gana_Mana_instrumental.ogg.mp3',
  tm: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f0/National_anthem_of_Turkmenistan%2C_performed_by_the_United_States_Navy_Band.oga/National_anthem_of_Turkmenistan%2C_performed_by_the_United_States_Navy_Band.oga.mp3',
  az: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/9/91/National_Anthem_of_the_Republic_of_Azerbaijan_instrumental.ogg/National_Anthem_of_the_Republic_of_Azerbaijan_instrumental.ogg.mp3',
  ps: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/e/eb/National_Anthem_of_Palestine_-_Fida%27i_-_Instrumental_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A.ogg/National_Anthem_of_Palestine_-_Fida%27i_-_Instrumental_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A_%D9%81%D9%90%D8%AF%D9%8E%D8%A7%D8%A6%D9%90%D9%8A.ogg.mp3'
};
let ffmpegPath = null;
try { ffmpegPath = require('ffmpeg-static'); } catch (e) {}
const { execFile } = require('child_process');
// Baştaki/sondaki sessizliği keser, ses seviyesini eşitler
function cleanAudio(src, dest) {
  return new Promise(res => {
    if (!ffmpegPath) { fs.renameSync(src, dest); return res(); }
    const af = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05,areverse,' +
               'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.2,areverse,' +
               'loudnorm=I=-16:TP=-1.5:LRA=11';
    execFile(ffmpegPath, ['-y', '-i', src, '-af', af, '-ar', '44100', '-b:a', '160k', dest], err => {
      if (err) { console.log('[marş] işlenemedi, ham dosya kullanılıyor', err.message); try { fs.renameSync(src, dest); } catch (e) {} }
      else { try { fs.unlinkSync(src); } catch (e) {} }
      res();
    });
  });
}
async function fetchAnthems() {
  if (typeof fetch !== 'function') return;
  for (const [id, url] of Object.entries(ANTHEMS)) {
    const dest = path.join(MUSIC, id + '.mp3');
    if (fs.existsSync(dest)) continue;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'UlkeYarisi/1.0 (TikTok live game; contact via GitHub fireandice-studio)' } });
      if (!r.ok) { console.log('[marş] indirilemedi', id, r.status); continue; }
      const tmp = path.join(MUSIC, id + '.src.mp3');
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      await cleanAudio(tmp, dest);
      console.log('[marş] hazır', id);
    } catch (e) { console.log('[marş] hata', id, e.message); }
  }
}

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
  fetchAnthems();
});

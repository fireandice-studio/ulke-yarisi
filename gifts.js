// Hediye sayacı: TikTok bir hediye için birden çok bildirim yollar. Her jetonu yalnızca bir kez sayar.
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pic = o => { const l = o && (o.url_list || o.urlList || o.url || o.mUrls); return Array.isArray(l) ? (l[0] || '') : (o && typeof o.giftPictureUrl === 'string' ? o.giftPictureUrl : ''); };

// Profil fotoğrafı: alan adı sürüme göre değişiyor, küçük resimden büyüğe doğru aranır
function avatar(d) {
  const u = d.user || {};
  if (typeof d.profilePictureUrl === 'string' && d.profilePictureUrl) return d.profilePictureUrl;
  const keys = Object.keys(u).filter(k => /avatar|profile_?pic/i.test(k));
  const rank = k => /medium/i.test(k) ? 0 : /thumb/i.test(k) ? 1 : /larg/i.test(k) ? 2 : 3;
  for (const k of keys.sort((a, b) => rank(a) - rank(b))) {
    const v = u[k];
    if (typeof v === 'string' && /^https:/.test(v)) return v;
    const l = pic(v);
    if (typeof l === 'string' && /^https:/.test(l)) return l;
  }
  return '';
}

// Kütüphanenin yeni (d.gift, d.user.id) ve eski (d.giftDetails, d.userId) alan adlarının ikisini de okur.
function parse(d, catalog) {
  const g = d.gift || {}, old = d.giftDetails || {}, u = d.user || {};
  const id = String(d.giftId || g.id || g.gift_id || '');
  const ext = d.extendedGiftInfo || (catalog && catalog[id]) || {};
  const uid = String(d.userId || u.id || u.userId || d.uniqueId || u.displayId || u.uniqueId || '?');
  return {
    id, uid,
    msgId: String((d.common && d.common.msgId) || d.msgId || ''),
    group: String(d.groupId || ''),
    name: g.name || d.giftName || old.giftName || ext.name || ('Hediye ' + id),
    type: num(g.type || g.gift_type || d.giftType || old.giftType || ext.type),
    dia: num(g.diamondCount || d.diamondCount || old.diamondCount || ext.diamond_count || ext.dia) || 1,
    count: Math.max(1, num(d.repeatCount)),
    end: !!num(d.repeatEnd),
    nick: d.nickname || u.nickname || d.uniqueId || u.displayId || u.uniqueId || '',
    av: avatar(d),
    img: d.giftPictureUrl || pic(g.image) || pic(g.icon) || pic(old.giftImage) || pic(ext.image) || pic(ext.icon) || ''
  };
}

function createCounter() {
  const seen = new Set(), streak = new Map();
  // Bu bildirimle gelen YENİ hediye adedini döndürür (tekrar bildirimse 0)
  return function add(p, now) {
    now = now || Date.now();
    if (p.msgId && p.msgId !== '0') {
      if (seen.has(p.msgId)) return 0;
      seen.add(p.msgId);
      if (seen.size > 5000) seen.delete(seen.values().next().value);
    }
    // 1 = seri hediye. Türü bilinmiyorsa (0) fazla saymamak için seri kabul edilir.
    if (p.type > 1) return p.count;
    const grouped = p.group && p.group !== '0';
    const k = p.uid + ':' + p.id + ':' + (grouped ? p.group : '');
    let s = streak.get(k);
    if (s && !grouped) {
      const gap = now - s.t;
      if ((s.end && !p.end) || (s.end && gap > 3000) || gap > 15000) s = null; // yeni seri
    }
    const prev = s ? s.n : 0;
    streak.set(k, { n: Math.max(prev, p.count), t: now, end: p.end || !!(s && s.end) });
    if (streak.size > 500) for (const [kk, v] of streak) if (now - v.t > 600000) streak.delete(kk);
    return Math.max(0, p.count - prev);
  };
}
module.exports = { parse, createCounter };

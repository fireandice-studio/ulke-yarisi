const test = require('node:test');
const assert = require('node:assert');
const { parse, createCounter } = require('../gifts');
let mid = 1;
const ev = (o, u) => ({ common: { msgId: String(mid++) }, giftId: '5655', groupId: 'g1', repeatCount: 1, repeatEnd: 0,
  gift: { name: 'Rose', type: 1, diamondCount: 1 }, user: { id: u || '7', displayId: 'a', nickname: 'Ali' }, ...o });
const run = list => { const c = createCounter(); return list.reduce((s, e) => { const p = parse(e); return s + c(p) * p.dia * 3; }, 0); };

test('1 jeton: ara + bitiş bildirimi = 3 puan', () => assert.equal(run([ev(), ev({ repeatEnd: 1 })]), 3));
test('1 jeton: üç bildirim = 3 puan', () => assert.equal(run([ev(), ev(), ev({ repeatEnd: 1 })]), 3));
test('bitişten sonra tekrar gelen bildirim sayılmaz', () => assert.equal(run([ev(), ev({ repeatEnd: 1 }), ev({ repeatEnd: 1 })]), 3));
test('aynı mesaj iki kez gelirse sayılmaz', () => { const e = ev({ repeatEnd: 1 }); assert.equal(run([e, e]), 3); });
test("5'li seri = 15 puan", () => assert.equal(run([1, 2, 3, 4, 5].map(n => ev({ repeatCount: n })).concat(ev({ repeatCount: 5, repeatEnd: 1 }))), 15));
test('ara bildirim kaybolsa da toplam doğru', () => assert.equal(run([ev(), ev({ repeatCount: 7, repeatEnd: 1 })]), 21));
test('iki ayrı seri = 6 puan', () => assert.equal(run([ev(), ev({ repeatEnd: 1 }), ev({ groupId: 'g2' }), ev({ groupId: 'g2', repeatEnd: 1 })]), 6));
test('iki kişi aynı anda = 6 puan', () => assert.equal(run([ev(), ev({}, '8'), ev({ repeatEnd: 1 }), ev({ repeatEnd: 1 }, '8')]), 6));
test('grup numarası yoksa da doğru', () => assert.equal(run([ev({ groupId: '0' }), ev({ groupId: '0', repeatEnd: 1 }), ev({ groupId: '0' }), ev({ groupId: '0', repeatEnd: 1 })]), 6));
test('tür bilgisi yoksa fazla saymaz', () => { const g = { name: 'Rose', diamondCount: 1 }; assert.equal(run([ev({ gift: g }), ev({ gift: g, repeatEnd: 1 })]), 3); });
test('büyük hediye jeton değeriyle sayılır', () => assert.equal(run([ev({ gift: { name: 'X', type: 2, diamondCount: 99 }, repeatEnd: 1 })]), 297));
test('eski kütüphane alanları da okunur', () => {
  const p = parse({ giftId: 1, userId: '9', nickname: 'V', repeatCount: 2, giftDetails: { giftName: 'GG', giftType: 1, diamondCount: 1 } });
  assert.deepEqual([p.uid, p.nick, p.name, p.type, p.dia, p.count], ['9', 'V', 'GG', 1, 1, 2]);
});

test('profil fotoğrafı bulunur', () => {
  assert.equal(parse(ev({ user: { id: '7', avatarThumb: { urlList: ['https://a/t.jpg'] } } })).av, 'https://a/t.jpg');
  assert.equal(parse(ev({ user: { id: '7', profilePicture: { url: ['https://a/p.jpg'] } } })).av, 'https://a/p.jpg');
  assert.equal(parse(ev()).av, '');
});

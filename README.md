# Takımlar Yarışı — TikTok canlı yayın oyunu

5 takımın atları yarışır: Fenerbahçe, Galatasaray, Beşiktaş, Trabzonspor, Amedspor.

## Kurallar
- 1 jeton = 3 puan, son 30 saniyede x2 (6 puan)
- Hediyeler: Fenerbahçe TikTok, Galatasaray Gül, Beşiktaş Seni seviyorum, Trabzonspor GG, Amedspor LIVE FEST
- Takımın hediyesini atan o takıma girer; listede olmayan bir hediye atarsa puan kendi takımına gider
- Süre bitince 4 saniye daha yoldaki hediyeler sayılır; kazanan ekranında gelen hediye yeni tura yazılır
- Yorum ve beğeni puan vermez (TikTok kuralları)
- Tur 3 dakika (Ayarlar'dan değişir)

## Kurulum
Render: Build `npm install`, Start `npm start`, ortam değişkeni `TIKTOK_USERNAME`.

## Test
`npm test` hediye sayımını dener. Oyunda Ayarlar > Test ile jetonsuz denenir.

## Spiker
Ayarlar > Spiker'den kendi sesinle kaydet ya da `public/voice/<anahtar>.mp3` koy.
Anahtarlar: welcome1, welcome2, start, close, big, x2, lead_<takım>, win_<takım>

# Ülkeler Yarışı — TikTok canlı yayın oyunu

6 ülke yarışır: Kürdistan (aslan), Türkiye (kurt), Hindistan, Türkmenistan, Filistin,
Azerbaycan (atlar). Gerçekçi koşu animasyonları public/sprites içinde.

## Kurallar (ekranda yazar)
- 1 jeton = ülkene 3 puan (son 30 saniyede x2)
- Bir ülkenin hediyesini atan o ülkenin takımına girer; sonra listede olmayan bir hediye atarsa puan takımına gider
- TikTok kuralları nedeniyle yorumla takıma katılma ve beğeni puanı yoktur
- Tur 10 dakika (Ayarlar'dan 5/3/15). Tur sonunda kazanan, turun kralı ve galibiyet sayısı gösterilir,
  12 saniye sonra yeni tur başlar.

## Kurulum
1. Bu klasördeki her şeyi GitHub reposuna yükle (eski dosyaların üzerine yaz).
2. Marşları public/music klasörüne ülke koduyla koy (music/BENI-OKU.txt).
3. Render: Build `npm install`, Start `npm start`, ortam değişkeni `TIKTOK_USERNAME`.
4. Render adresini Safari'de aç → "Dokun ve başla" → TikTok'ta ekran paylaşımlı yayın.

## Notlar
- Ayarlar'da her ülkeye bir hediye adı yaz. Bilinmeyen hediye "Eşleşmeyen hediyeler"e düşer.
- Render ücretsiz plan 15 dk boşta uyur; yayından önce sayfayı aç.

## Marş kayıtları (Wikimedia Commons)
- Türkiye: "Ceddin Deden" kaydı, Mahmoud Gul, CC BY-SA 4.0
- Azerbaycan, Hindistan, Türkmenistan: ABD Donanma Bandosu kayıtları (kamu malı)
- Kürdistan: "Kurdistan (Instrumental).ogg", Filistin: "National Anthem of Palestine - Fida'i - Instrumental" (Commons lisanslarına göre)

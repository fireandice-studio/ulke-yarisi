// Kurulum sırasında (npm install) marşları indirir, baştaki/sondaki sessizliği keser, sesleri eşitler.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const MUSIC = path.join(__dirname, '..', 'public', 'music');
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
(async () => {
  if (typeof fetch !== 'function') { console.log('[marş] fetch yok, atlandı'); return; }
  for (const [id, url] of Object.entries(ANTHEMS)) {
    const dest = path.join(MUSIC, id + '.mp3');
    if (fs.existsSync(dest)) continue;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'UlkeYarisi/1.0 (TikTok live game; github.com/fireandice-studio/ulke-yarisi)' } });
      if (!r.ok) { console.log('[marş] indirilemedi', id, r.status); continue; }
      const tmp = path.join(MUSIC, id + '.src.mp3');
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      if (ffmpegPath) {
        try {
          execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', '-i', tmp, '-af',
            'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05,areverse,' +
            'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.2,areverse,' +
            'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-b:a', '160k', dest]);
          fs.unlinkSync(tmp);
        } catch (e) { console.log('[marş] işlenemedi', id, e.message); fs.renameSync(tmp, dest); }
      } else fs.renameSync(tmp, dest);
      console.log('[marş] hazır', id);
    } catch (e) { console.log('[marş] hata', id, e.message); }
  }
})();

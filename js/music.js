/* 背景音樂（Walzer 作曲）：平靜／中段／蓄力／全開 四首，依這回合的事件換曲。預設關閉，玩家自己開。
   曲子放在 Cloudinary；探索兩首（calm、mid）長度與節奏相同，互換時接續播放位置。 */
(function () {
  var BASE = 'https://res.cloudinary.com/zerzrnhd/video/upload/v1797208408/';
  var TRACKS = {
    calm: { f: 'xx_calm.mp3', name: '平靜', grp: 'v2' },
    mid: { f: 'xx_mid.mp3', name: '中段', grp: 'v2' },
    battle1: { f: 'xx_battle1.mp3', name: '蓄力', grp: 'b' },
    battle2: { f: 'xx_battle2.mp3', name: '全開', grp: 'b' }
  };
  var KEY = 'xx-music';
  var cfg = { on: false, vol: 0.5 };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') { cfg.on = !!o.on; if (typeof o.vol === 'number') cfg.vol = Math.max(0, Math.min(1, o.vol)); } } catch (e) {}
  var au = null, cur = '', want = 'calm', fadeT = 0, pend = false, btn = null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function el() {
    if (au) return au;
    au = new Audio(); au.loop = true; au.preload = 'none'; au.volume = 0;
    return au;
  }
  function paint() {
    if (!btn) btn = document.querySelector('[data-a="music"]');
    if (btn) { btn.textContent = cfg.on ? '🎵' : '🔇'; btn.title = cfg.on ? '背景音樂：開（現在：' + TRACKS[cur || want].name + '）' : '背景音樂：關（點一下開啟）'; }
  }
  function fade(to, ms, done) {
    var a = el(), from = a.volume, t0 = Date.now(); clearInterval(fadeT);
    fadeT = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { clearInterval(fadeT); if (done) done(); }
    }, 40);
  }
  function start(name) {
    var a = el(), t = TRACKS[name], keep = cur && TRACKS[cur].grp === t.grp ? a.currentTime : 0;
    a.src = BASE + t.f; cur = name;
    var go = function () { try { a.currentTime = keep; } catch (e) {} };
    a.addEventListener('loadedmetadata', function h() { a.removeEventListener('loadedmetadata', h); go(); });
    var p = a.play();
    if (p && p.then) p.then(function () { pend = false; fade(cfg.vol, 700); }).catch(function () { pend = true; });
    else fade(cfg.vol, 700);
    paint();
  }
  function apply() {
    if (!cfg.on) { if (au && !au.paused) fade(0, 400, function () { au.pause(); }); cur = ''; paint(); return; }
    if (cur === want && au && !au.paused) { fade(cfg.vol, 200); return; }
    if (au && !au.paused && cur) { fade(0, 450, function () { start(want); }); } else start(want);
  }
  /* 瀏覽器擋住自動播放時（重新整理後），第一次點擊再補播 */
  document.addEventListener('click', function () { if (cfg.on && (pend || !au || au.paused)) { pend = false; apply(); } }, true);

  window.XXMusic = {
    cfg: cfg, tracks: TRACKS,
    mood: function (m) { if (!TRACKS[m]) return; want = m; if (cfg.on) apply(); else paint(); },
    /* AI 這回合的事件 → 曲子：重傷／瀕死／死亡＝全開；輕傷＝蓄力；換地點或新人物＝中段；其他＝平靜 */
    fromEvents: function (evs) {
      var m = 'calm'; (evs || []).forEach(function (e) {
        if (!e) return;
        if (e.type === 'hurt') { var lv = String(e.lv || ''); if (lv === '重傷' || lv === '瀕死' || lv === '死亡') m = 'battle2'; else if (lv === '輕傷' && m !== 'battle2') m = 'battle1'; }
        else if ((e.type === 'go' || e.type === 'npc') && m === 'calm') m = 'mid';
      });
      this.mood(m);
    },
    toggle: function () { cfg.on = !cfg.on; save(); apply(); return cfg.on; },
    setOn: function (v) { cfg.on = !!v; save(); apply(); },
    setVol: function (v) { cfg.vol = Math.max(0, Math.min(1, +v || 0)); save(); if (au && !au.paused && cfg.on) { clearInterval(fadeT); au.volume = cfg.vol; } },
    paint: paint
  };
  paint();
})();

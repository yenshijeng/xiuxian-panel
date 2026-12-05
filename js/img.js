/* 自動配圖：Pollinations 匿名端點＋排隊，失敗退回通用頭像／名字首字 */
window.XX = window.XX || {};
XX.ART = {
  base: 'xianxia fantasy, chinese ink wash painting blended with refined anime illustration, soft lighting, high detail, safe for work, fully clothed, no text, no watermark',
  portrait: 'single person, upper body portrait, facing viewer, misty mountain background',
  item: 'single magical object, game item icon, centered, dark plain background',
  aura: ['ordinary mortal', 'faint spiritual qi around the body', 'calm spiritual aura', 'radiant golden core aura',
    'majestic nascent soul aura', 'divine transcendent aura', 'heaven-shaking aura', 'aura of tribulation lightning', 'ascending immortal light']
};
XX.img = (function () {
  var GAP = 16000, TIMEOUT = 90000, MAXTRY = 3;
  var q = [], busy = false, last = 0, onDone = null;
  function hash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h % 1000000; }
  function url(prompt, w, h, seed) {
    return 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
      '?width=' + w + '&height=' + h + '&seed=' + seed + '&nologo=true&model=flux';
  }
  /* 依存檔找出需要配圖的對象，加入排隊 */
  function sync(S) {
    if (!S || !S.opt || S.opt.art === false) return;
    var p = S.player;
    if (p.look_en) {
      var seedP = hash(p.name) + S.cult.realm;
      var pr = [XX.ART.base, XX.ART.portrait, (p.gender === '女' ? 'young woman' : 'young man') + ', ' + p.look_en,
        p.race === '妖' ? p.form + ' yokai features' : '', XX.ART.aura[S.cult.realm] || ''].filter(Boolean).join(', ');
      need(p, 'img', url(pr, 512, 768, seedP), 'player');
    }
    Object.keys(S.npcs).forEach(function (n) {
      var v = S.npcs[n]; if (!v.look) return;
      var pr = [XX.ART.base, XX.ART.portrait, v.look].join(', ');
      need(v, 'img', url(pr, 512, 768, hash(n)), 'npc:' + n);
    });
    S.items.forEach(function (it) {
      if (it.cat !== '法器' || !it.look) return;
      var pr = [XX.ART.base, XX.ART.item, it.look].join(', ');
      need(it, 'img', url(pr, 384, 384, hash(it.name)), 'item:' + it.name);
    });
    pump();
  }
  /* obj[key] = { url, st: pend|ok|fail, tries, at } ；網址變了（例如突破換造型）就重畫 */
  function need(obj, key, u, tag) {
    var c = obj[key];
    if (c && c.url === u && (c.st === 'ok' || c.st === 'pend' || (c.st === 'fail' && c.tries >= MAXTRY))) return;
    if (!c || c.url !== u) obj[key] = c = { url: u, st: 'pend', tries: 0, at: 0, prev: c && c.st === 'ok' ? c.url : (c && c.prev) || '' };
    else c.st = 'pend';
    if (!q.some(function (j) { return j.c === c; })) q.push({ c: c, tag: tag });
  }
  function pump() {
    if (busy || !q.length) return;
    var now = Date.now(), k = -1;
    for (var i = 0; i < q.length; i++) if (!q[i].c.at || now >= q[i].c.at) { k = i; break; }
    if (k < 0) { setTimeout(pump, 15000); return; }
    if (k > 0) q.unshift(q.splice(k, 1)[0]);
    var wait = Math.max(0, last + GAP - now);
    busy = true;
    setTimeout(function () {
      var job = q.shift(); if (!job) { busy = false; return; }
      last = Date.now();
      var im = new Image(), done = false;
      var t = setTimeout(function () { fin(false); }, TIMEOUT);
      function fin(ok) {
        if (done) return; done = true; clearTimeout(t);
        var c = job.c;
        if (ok) c.st = 'ok';
        else { c.tries++; c.st = 'fail'; if (c.tries < MAXTRY) { c.at = Date.now() + 60000 * c.tries; c.st = 'pend'; q.push(job); } }
        busy = false;
        if (onDone) onDone(job.tag, ok);
        pump();
      }
      im.onload = function () { fin(im.naturalWidth > 64); };
      im.onerror = function () { fin(false); };
      im.src = job.c.url;
    }, wait);
  }
  /* 顯示用：成功的網址；還沒好就回傳上一張（換造型時不閃成空白） */
  function src(c) { return c && c.st === 'ok' ? c.url : (c && c.prev) || ''; }
  function pending() { return q.length + (busy ? 1 : 0); }
  return { sync: sync, src: src, pending: pending, onDone: function (f) { onDone = f; }, hash: hash };
})();

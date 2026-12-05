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
  var GAP = 50000, TIMEOUT = 120000, MAXTRY = 3, MAXLIMIT = 12, VER = 2;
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
      need(p, 'img', url(pr, 512, 768, seedP), 'player', 256);
    }
    Object.keys(S.npcs).forEach(function (n) {
      var v = S.npcs[n]; if (!v.look) return;
      var pr = [XX.ART.base, XX.ART.portrait, v.look].join(', ');
      need(v, 'img', url(pr, 512, 768, hash(n)), 'npc:' + n, 256);
    });
    S.items.forEach(function (it) {
      if (it.cat !== '法器' || !it.look) return;
      var pr = [XX.ART.base, XX.ART.item, it.look].join(', ');
      need(it, 'img', url(pr, 384, 384, hash(it.name)), 'item:' + it.name, 192);
    });
    pump();
  }
  /* obj[key] = { url, st: pend|ok|fail, tries, at } ；網址變了（例如突破換造型）就重畫 */
  function need(obj, key, u, tag, w) {
    var c = obj[key];
    if (c && c.st === 'ok' && (c.v !== VER || (!c.data && !c.src))) { c.st = 'pend'; c.tries = 0; c.lim = 0; }
    if (c && c.url === u && (c.st === 'ok' || c.st === 'pend' || (c.st === 'fail' && c.tries >= MAXTRY))) return;
    if (!c || c.url !== u) obj[key] = c = { url: u, st: 'pend', tries: 0, at: 0, prev: c && c.st === 'ok' && c.v === VER ? (c.data || c.src || '') : (c && c.prev && c.prev.indexOf('data:') === 0 ? c.prev : '') };
    else c.st = 'pend';
    c.w = w || 256;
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
      var c = job.c, done = false, shrink = '', att = c.url + '&_a=' + ((c.tries || 0) * 100 + (c.lim || 0));
      var t = setTimeout(function () { fin('fail'); }, TIMEOUT);
      function fin(r) {
        if (done) return; done = true; clearTimeout(t);
        if (r === 'ok') { c.st = 'ok'; c.v = VER; c.src = att; if (shrink) { c.data = shrink; c.src = ''; } }
        else if (r === 'limit') {          /* 額度用完的佔位圖：不算失敗，晚點再排 */
          c.lim = (c.lim || 0) + 1;
          if (c.lim <= MAXLIMIT) { c.st = 'pend'; c.at = Date.now() + GAP; q.push(job); } else c.st = 'fail';
        } else { c.tries++; c.st = 'fail'; if (c.tries < MAXTRY) { c.at = Date.now() + 60000 * c.tries; c.st = 'pend'; q.push(job); } }
        busy = false;
        if (onDone) onDone(job.tag, r === 'ok');
        pump();
      }
      fetch(att, { mode: 'cors' }).then(function (res) {
        if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) throw 'limit'; /* 額度滿或伺服器忙 */
        if (!res.ok) throw 'fail';
        return res.blob();
      }).then(function (b) {
        if (!/^image\//.test(b.type)) throw 'fail';
        return createImageBitmap(b);
      }).then(function (bmp) {
        if (isLimitPic(bmp)) { fin('limit'); return; }
        /* 縮小存成 JPEG 放進存檔：之後不用再向 Pollinations 要圖，重新整理也還在 */
        try {
          var w = c.w || 256, h = Math.round(w * bmp.height / bmp.width), cv = document.createElement('canvas');
          cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
          shrink = cv.toDataURL('image/jpeg', 0.85);
        } catch (e) {}
        fin('ok');
      })
        .catch(function (e) {
          if (e === 'limit' || e === 'fail') { fin(e); return; }
          /* 跨網域讀不到（CORS）時退回 img 載入，無法檢查佔位圖 */
          var im = new Image();
          im.onload = function () { fin(im.naturalWidth > 64 ? 'ok' : 'fail'); };
          im.onerror = function () { fin('fail'); };
          im.src = att;
        });
    }, wait);
  }
  /* Pollinations 額度用完時回傳一張米白底的「Free limit reached」圖：四個角落都是米白色 */
  function isLimitPic(bmp) {
    try {
      var cv = document.createElement('canvas'); cv.width = 32; cv.height = 48;
      var g = cv.getContext('2d'); g.drawImage(bmp, 0, 0, 32, 48);
      var pts = [[1, 1], [30, 1], [1, 46], [30, 46], [16, 2], [16, 45]], cream = 0;
      pts.forEach(function (p) { var d = g.getImageData(p[0], p[1], 1, 1).data; if (d[0] > 238 && d[1] > 232 && d[2] > 205 && d[0] - d[2] > 6) cream++; });
      return cream >= 5;
    } catch (e) { return false; }
  }
  /* 顯示用：成功的網址；還沒好就回傳上一張（換造型時不閃成空白） */
  function src(c) { return c && c.st === 'ok' && c.v === VER ? (c.data || c.src || '') : (c && c.prev) || ''; }
  /* 重新整理頁面時，把先前放棄的圖重新排進去 */
  function retryFailed(S) {
    function r(c) { if (c && c.st === 'fail') { c.st = 'pend'; c.tries = 0; c.lim = 0; c.at = 0; } }
    if (!S) return; r(S.player.img);
    Object.keys(S.npcs).forEach(function (n) { r(S.npcs[n].img); });
    S.items.forEach(function (i) { r(i.img); });
  }
  function pending() { return q.length + (busy ? 1 : 0); }
  return { sync: sync, retryFailed: retryFailed, src: src, pending: pending, onDone: function (f) { onDone = f; }, hash: hash };
})();

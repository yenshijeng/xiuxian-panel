/* 畫面流程：三欄、劇情串流、創角、與載入器通訊（M2） */
(function () {
  var E = XX.engine, ST = XX.store;
  var DEMO = window.parent === window || /[?&]demo=1/.test(location.search);
  var TAIL = '\n（以上是面板狀態，以此為準；時空列照抄時間與地點。正文每段包在 hc-p、對白包在 hc-d 並寫成【名字】「台詞」，不寫沒有標籤的純文字，正文不可只寫在思考裡，結尾輸出 3 到 4 顆 hc-btn。這回合只要有花用或得到靈石物品、換地點、新人物登場、時間經過，就要在正文後輸出 xxs 區塊；同一回合有幾件事就依序列幾個事件，不要只記一件；有人物死亡，npc 事件一定要加 gone；已登記的人物有了新名字，npc 事件用新名字並加 was 寫舊名；殺人、劫掠、行善、救人這類會傳出去的事送 rep，人物態度明顯改變送 favor；人物突破、晉升或跌境，用 npc 事件更新 realm；玩家得到特殊體質送 body；玩家換裝或外貌改變送 me，附英文 look 與中文 zh。）';
  var S = null, conv = '', userCnt = 0, busy = false, hist = [], itemTab = '丹藥', turn = 0, recent = {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 通訊 ---------- */
  function post(m) { if (DEMO) return demoHandle(m); try { parent.postMessage(Object.assign({ lt: 1 }, m), '*'); } catch (e) {} }
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.lt !== 1) return;
    if (d.t === 'hist') { hist = d.items || []; renderStream(); setBusy(!!d.busy); if (!d.busy) fmtCheck(); }
    else if (d.t === 'busy') setBusy(!!d.on);
    else if (d.t === 'conv') { curRv = d.rv | 0; onConv(d.id || '', d.u | 0, d.run || '', d.bak || '', d.role || '', d.cloud || ''); }
    else if (d.t === 'events') onEvents(d);
    else if (d.t === 'tl') { if (S && d.conv === conv) RW.timeline(d); }
    else if (d.t === 'consumed') onConsumed(d.lore || []);
    else if (d.t === 'fillres') { if (d.s && d.s.indexOf('已送出') < 0) toast(d.s); }
    else if (typeof d.t === 'string' && d.t.indexOf('model:') === 0 && window.LTModelUI) { LTModelUI.handle(d); ccModelTxt(); }
  });
  /* 頂欄的 AI 模型按鈕（共用模組 js/lt-model-ui.js，宿主端 loader/lt-model.js） */
  if (window.LTModelUI && !DEMO) LTModelUI.init({ post: post, mount: document.querySelector('.t-tools'), before: document.querySelector('.t-tools [data-a="menu"]'), toast: function (t) { toast(t); }, busy: function () { return busy; }, recommend: [
    { family: 'Claude Opus 5.5', line: '凌波', note: '最聰明，劇情與記帳最穩，點數最高' },
    { family: 'Claude Sonnet 4.5', line: '凌波', note: '平台預設，品質與點數平衡' },
    { family: 'Gemini 3.8 Flash', line: '曙光', note: '點數低、記帳準，實測多件事與錢不夠都處理正確' },
    { family: 'DeepSeek V4 Flash', line: '凌波', note: '最省點數，長時間遊玩首選，無限卡可用' }
  ] });

  /* ---------- 存檔 ---------- */
  function key() { return 'conv:' + (conv || 'none'); }
  /* 回溯／重說／改寫（共用模組 LTRewind）：最近 10 回合的快照，平台刪掉或換掉訊息時把數值退回去 */
  var RW = window.LTRewind;
  RW.init({ get: function () { return S; }, set: function (s) { S = E.migrate(s); save(); render(); checkEnd(); }, store: ST,
    key: function () { return 'rw:' + (conv || 'none'); }, keep: ['ver', 'conv', 'created', 'runSig', 'runV', 'uSeen', 'opt', 'seq'], toast: function (m) { toast(m); }, max: 10 });
  function save() {
    if (!S) return;
    if (curRv && S.runSig === curRun) S.runV = curRv;
    S.savedAt = Date.now();   /* 最後存檔時間：雲端衝突時比較新舊用 */
    ST.set(key(), S); ST.set('last', { conv: conv, name: S.player.name, at: Date.now() });
    arm();
    bak();
    if (XX.img) XX.img.sync(S);
    cloudSoon();
  }
  /* 備份到 LunaTalk 頁面（載入器那邊的 localStorage）：瀏覽器封鎖第三方儲存時，重新整理後還能讀回。圖片不備份 */
  var bakT = 0;
  function bak() {
    clearTimeout(bakT);
    bakT = setTimeout(function () { if (!S || !conv) return; try { post({ t: 'bak', conv: conv, code: ST.exportCode(S) }); } catch (e) {} }, 800);
  }
  ST.probe().then(function (ok) {
    if (ok) return;
    setTimeout(function () { toast('瀏覽器封鎖了面板儲存，存檔改備份在 LunaTalk 頁面；重要進度請另外匯出存檔碼'); }, 1500);
  });
  /* 配圖完成 → 存檔、重畫 */
  XX.img.onDone(function (tag, ok) { if (!S) return; ST.set(key(), S); render(); renderStream(); updArt(); });
  function updArt() { var n = XX.img.pending(); $('tArt').hidden = !n; $('tArt').textContent = '🎨 畫圖中 ' + n; }
  setInterval(updArt, 3000);
  /* 通用頭像：img/gen/{h|y|m}_{m|f}.webp（還沒放圖時自動退回名字首字） */
  function generic(race, sex) { return 'img/gen/' + ({ '妖': 'y', '魔': 'm' }[race] || 'h') + '_' + (sex === '女' ? 'f' : 'm') + '.webp'; }
  function pic(src, alt, cls) {
    return '<span class="' + cls + '">' + esc(String(alt || '？').slice(0, 1)) +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  function arm() {
    if (!S) { post({ t: 'arm', off: true }); return; }
    var pool = E.pool(S).filter(function (p) { return !(recent[p.k] && turn - recent[p.k] < 3); });
    post({ t: 'arm', obj: E.compact(S), tail: TAIL, pool: pool, lk: [], mx: 6, fm: faceMap() });
  }
  function onConsumed(keys) { turn++; keys.forEach(function (k) { recent[k] = turn; }); if (S && (S.world.news.length || S.fix || (S.world.rumor && S.world.rumor.length))) { S.world.news = []; S.world.rumor = []; delete S.fix; save(); } else arm(); }
  function faceMap() { return {}; } /* M6 通用頭像上線後填 */

  /* run：同一個對話裡「重新開始」後，開場白前一則訊息的雜湊（第一輪是空字串）。
   * 存檔的 runSig 跟它不同 → 這是新的一輪，舊角色備份後重新創角 */
  var curRun = ''; var curRv = 0;
  function onConv(id, u, run, bakCode, role, hostCode) {
    var same = !!S && id === conv, mine = S;
    cloudHost(hostCode);
    if (id !== conv || (role || '') !== curRole) cloudSwitch();
    curRole = role || '';
    conv = id; userCnt = u; curRun = run || '';
    RW.load();
    ST.get(key()).then(function (s) {
      /* 儲存空間讀不到，但面板手上就是這個對話的角色：照用 */
      if (!s && same && S === mine) { s = JSON.parse(JSON.stringify(S)); ST.set(key(), s); }
      /* 再不行就用 LunaTalk 頁面裡的備份 */
      if (!s && bakCode) { try { var b = ST.importCode(bakCode); if (b && b.player) { s = b; ST.set(key(), s); toast('已從備份讀回：' + b.player.name); } } catch (e) {} }
      /* run 的算法在載入器改過（手機版原本讀不到開場白、電腦與手機算出來不同）。兩邊算法版本不同時不能拿來比，
         否則更新後會把玩家目前的角色當成舊的收走：只把編號換成新的。真的重新開始時 u 是 0，由下面的檢查處理 */
      if (s && curRun && s.runSig !== undefined && (s.runV | 0) !== curRv) { if (curRv > (s.runV | 0)) { s.runSig = curRun; s.runV = curRv; ST.set(key(), s); } }
      else if (s && curRun && s.runSig !== undefined && s.runSig !== curRun) {
        ST.set(key() + '~old~' + (s.runSig || '0'), s);
        s = null; ST.del(key()); RW.clear();
        toast('偵測到這個對話重新開始，舊角色已備份');
      }
      /* 平台的「刪除」是清空整段對話、對話編號不變：畫面只剩開場白，存檔卻已經玩過（或是 10 分鐘前建立的舊存檔）→ 當成重新開始，舊角色備份起來 */
      /* 不立刻清掉：平台重新開啟時可能先只顯示開場白、歷史還沒載完。10 秒後畫面還是只有開場白，才問玩家要不要重新開始 */
      clearTimeout(wipeT); if (u > 0 && $('modal').dataset.wipe) { delete $('modal').dataset.wipe; closeModal(); }
      if (s && u === 0 && (s.uSeen === undefined ? Date.now() - (s.created || 0) > 600000 : s.uSeen > 0)) {
        var wid = id; wipeT = setTimeout(function () { if (conv === wid && userCnt === 0 && S) askWipe(); }, 10000);
      }
      if (s && u > (s.uSeen | 0)) { s.uSeen = u; ST.set(key(), s); }
      if (s && s.runSig === undefined) { s.runSig = curRun; ST.set(key(), s); }   /* 舊存檔：認定是目前這一輪 */
      if (s) { S = E.migrate(s); XX.img.retryFailed(S); render(); arm(); XX.img.sync(S); checkEnd(); cloudCheck(); feedSoon(); return; }
      S = null; render(); arm();
      if (u === 0) openCreate(); else openNoSave();
    });
  }

  var wipeT = 0;
  function askWipe() {
    var nm = S.player.name;
    $('modal').dataset.wipe = '1';
    modal('<h3>這個對話好像清空重來了</h3><p>畫面上只剩開場白，但面板裡還有「' + esc(nm) + '」的存檔。</p>' +
      '<p class="small">如果你剛刪除了對話、想重新開始，選「重新創角」，舊角色會另外備份。如果只是畫面還沒載完，選「繼續用原本的角色」。</p>' +
      '<div class="nav"><button class="btn" id="wpKeep">繼續用原本的角色</button><button class="btn pri" id="wpNew">重新創角</button></div>');
    $('wpKeep').onclick = function () { delete $('modal').dataset.wipe; S.uSeen = 0; save(); closeModal(); };
    $('wpNew').onclick = function () {
      delete $('modal').dataset.wipe;
      ST.set(key() + '~old~' + Date.now(), S); ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' });
      S = null; RW.clear(); render(); arm(); closeModal(); toast('舊角色已備份：' + nm); openCreate();
    };
  }
  /* 找回這個對話被備份起來的舊角色（~old~），挑最新的一份 */
  function findOld() {
    var pre = key() + '~old~';
    return ST.keys(pre).then(function (ks) {
      if (!ks.length) return null;
      ks.sort(function (a, b) { return (+b.slice(pre.length) || 0) - (+a.slice(pre.length) || 0); });
      return ST.get(ks[0]).then(function (s) { return s && s.player ? { key: ks[0], s: s } : null; });
    }).catch(function () { return null; });
  }

  function onEvents(d) {
    if (!S) { post({ t: 'ingested', id: d.id, status: 'later' }); return; }
    var txt = String(d.text || '').replace(/^\s*```\w*\s*/, '').replace(/```\s*$/, '');
    var j = null;
    try { j = JSON.parse(txt); } catch (e) {
      var m = txt.match(/\{[\s\S]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch (e2) {} }
    }
    if (!j || !Array.isArray(j.events)) { post({ t: 'ingested', id: d.id, status: 'ok', msg: '事件格式無法解析，已略過' }); return; }
    /* 已經套用過的回覆不重套（換裝置、雲端載入、重新整理後載入器沒記到時） */
    if ((S.evd || []).indexOf(d.id) >= 0 || (d.alt && (S.evd || []).indexOf(d.alt) >= 0)) { post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    /* 更早回合的回覆換了指紋又被送來（換模板、重畫），後面的回合都已套用過：只記下、不重套 */
    if (RW.beforeEvents({ id: d.id, pu: d.pu }) === 'stale') { S.evd = (S.evd || []).concat(d.id).slice(-40); save(); post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    var r = E.apply(S, j.events);
    if (window.XXMusic) XXMusic.fromEvents(j.events);
    S.evd = (S.evd || []).concat(d.id).slice(-40);
    save(); render();
    post({ t: 'ingested', id: d.id, status: 'ok', msg: r.msg });
    if (r.msg) toast(r.msg);
    checkEnd();
  }

  /* ---------- 送出 ---------- */
  function sendText(t) {
    t = String(t || '').trim(); if (!t || busy) return;
    if (!S) { toast('請先建立角色'); return; }
    if (S.dead || S.ascended) { checkEnd(); return; }
    post({ t: 'fill', text: t, send: true, keep: true });
    $('input').value = '';
  }
  $('sendBtn').onclick = function () { sendText($('input').value); };
  $('input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(this.value); }
  });
  function draft(t) { var i = $('input'); i.value = t; i.focus(); i.setSelectionRange(t.length, t.length); }
  document.querySelector('.quick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-q]'); if (!b) return;
    if (!S) { toast('請先建立角色'); return; }
    var q = b.dataset.q, place = S.place || '這裡';
    if (q === 'explore') draft('我在' + place + '四處探查。');
    else if (q === 'trade') draft('我去' + place + '的店鋪看看有什麼可以買賣。');
    else if (q === 'look') draft('我停下腳步，仔細觀察四周。');
    else if (q === 'train') openTrain();
    else if (q === 'seclude') openSeclude();
    else if (q === 'break') openBreak();
  });

  function setBusy(v) {
    busy = v; $('busy').hidden = !v; $('sendBtn').disabled = v;
    if (v && !setBusy.t0) setBusy.t0 = Date.now();
    if (!v) setBusy.t0 = 0;
  }
  setInterval(function () {
    if (!busy || !setBusy.t0) return;
    var s = Math.floor((Date.now() - setBusy.t0) / 1000);
    $('busyT').textContent = (s < 20 ? 'AI 回覆中… ' : s < 60 ? '回應較慢，仍在等待… ' : '等很久了，可能卡住（可重新整理確認）… ') + s + ' 秒';
  }, 1000);

  /* ---------- 劇情串流 ---------- */
  /* 格式飄掉：最新一則 AI 回覆完全沒有 hc- 標籤（純文字），下回合在「上回合更正」提醒 AI 恢復卡片格式；同一則只提醒一次 */
  function fmtCheck() {
    if (!S || !hist.length) return;
    var last = hist[hist.length - 1];
    if (!last || last.r !== 'a' || !hist.some(function (h) { return h.r === 'u'; })) return;   /* 只有開場白時不檢查 */
    /* 缺什麼就提醒什麼：沒有正文、正文沒包標籤、沒有按鈕、沒有時空列（舊版載入器沒有 tg，只看 nf） */
    var bl = last.b || [], tg = last.tg, miss = [];
    if (!bl.some(function (b) { return b.k === 'p' || b.k === 'd'; })) miss.push('正文是空的（故事只寫在思考裡，或沒有寫）');
    else if (tg ? !tg.p : last.nf) miss.push('正文與對白沒有包在標籤裡');
    if (tg ? !tg.b : last.nf) miss.push('沒有輸出 hc-btn 行動按鈕');
    if (tg ? !tg.s : last.nf) miss.push('沒有 hc-st 時空列');
    if (!miss.length) return;
    var sig = String((last.b || []).map(function (b) { return b.t || ''; }).join('|').length) + ':' + ((last.b && last.b[0] && last.b[0].t) || '').slice(0, 30);
    if (S.fmtSig === sig) return;
    S.fmtSig = sig;
    S.fix = (S.fix ? S.fix + '；' : '') + '上回合的回覆沒有照卡片的輸出格式寫：' + miss.join('、') + '。這回合起恢復：正文一定要寫出來，不可只寫在思考裡；時空列寫成 <p class="hc-st">…</p>，旁白寫成 <p class="hc-p">…</p>，對白寫成 <p class="hc-d">【名字】「台詞」</p>，最後輸出 3 到 4 顆 <hc-btn send="…">…</hc-btn>';
    save();
  }
  function face(name) {
    var n = S && S.npcs[name];
    var src = XX.npcImg(name) || (n ? (XX.img.src(n.img) || generic(n.race, n.sex)) : '');
    return pic(src, name, 'fa');
  }
  function npcPic(name, v) { return XX.npcImg(name) || XX.img.src(v.img); }
  /* DS 常混用半形標點：中文句子裡的 , ? ! : ; 轉成全形（只轉前後有中文的） */
  var CJK = '[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]';
  var FW = { ',': '，', '?': '？', '!': '！', ':': '：', ';': '；' };
  function fw(s) {
    return String(s).replace(new RegExp('(' + CJK + ')\\s*([,?!:;])|([,?!:;])\\s*(?=' + CJK + ')', 'g'), function (m, a, p1, p2) {
      return a ? a + FW[p1] : FW[p2];
    });
  }
  function renderBlocks(bl) {
    var h = '', btns = '';
    bl = bl.map(function (b) { var c = {}; for (var k in b) c[k] = (k === 't' || k === 'h') ? fw(b[k]) : b[k]; return c; });
    bl.forEach(function (b) {
      if (b.k === 'st') h += '<div class="st">' + esc(b.t) + '</div>';
      else if (b.k === 'd') {
        var m = /^[【〔［\[〖]\s*([^】〕］\]〗\s]{1,12})\s*[】〕］\]〗]\s*([\s\S]*)$/.exec(b.t);   /* 名字括號 AI 常寫成〔〕［］[]〖〗，一律當【】 */
        if (m) h += '<p class="d">' + face(m[1]) + '<span><span class="nm">' + esc(m[1]) + '</span>' + esc(m[2]) + '</span></p>';
        else h += '<p>' + esc(b.t) + '</p>';
      }
      else if (b.k === 'btn') btns += '<button data-send="' + esc(b.s) + '" title="' + esc(b.s) + '">' + esc(b.t) + '</button>';
      else if (b.k === 'col') h += '<details><summary>' + esc(b.h || '展開') + '</summary><div style="white-space:pre-wrap">' + esc(b.t) + '</div></details>';
      else if (b.k === 'hr') h += '<hr>';
      else h += '<p>' + esc(b.t).replace(/\n/g, '<br>') + '</p>';
    });
    if (btns) h += '<div class="btns">' + btns + '</div>';
    return h;
  }
  /* 面板代送的【修煉】【閉關】【突破】【開局】訊息後半是給 AI 的指示，劇情串流裡只顯示玩家看得懂的部分（舊訊息也適用） */
  function showU(t) {
    t = String(t || '');
    if (!/^【(修煉|閉關|突破|開局)】/.test(t)) return t;
    return t.replace(/\n?（隨身物品已在面板上[\s\S]*?）/g, '').replace(/\n?請從這個開局寫起：/, '\n').replace(/面板已結算：/g, '')
      .replace(/\s*請描寫[\s\S]*$/, '').trim();
  }
  function renderStream() {
    var box = $('stream'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = hist.map(function (it, i) {
      if (it.r === 'u') return '<div class="msg u"><div class="ub">' + esc(showU(it.t)) + '</div></div>';
      var last = i === hist.length - 1;
      var bl = last ? it.b : (it.b || []).filter(function (b) { return b.k !== 'btn'; });
      return '<div class="msg a">' + renderBlocks(bl || []) + '</div>';
    }).join('') || '<p class="small" style="text-align:center;margin-top:40px">劇情會顯示在這裡。</p>';
    if (atBottom || renderStream.first !== false) { box.scrollTop = box.scrollHeight; renderStream.first = false; }
  }
  $('stream').addEventListener('click', function (e) {
    var b = e.target.closest('[data-send]'); if (!b) return;
    if (btnSend()) sendText(b.dataset.send); else draft(b.dataset.send);   /* 預設直接送出；關掉後改成先填進輸入框 */
  });

  /* ---------- 三欄 ---------- */
  function render() {
    if (!S) {
      ['tTime', 'tPlace', 'tStones', 'tLife'].forEach(function (id) { $(id).textContent = '—'; });
      $('tHint').textContent = '尚未建立角色'; $('meName').textContent = '—'; $('meSub').textContent = '';
      $('meAvatar').innerHTML = '<span class="av-in">？</span>'; $('meRealm').textContent = '—'; $('meXp').textContent = ''; $('meBar').style.width = '0';
      $('meKv').innerHTML = ''; $('meArts').innerHTML = ''; $('meGear').innerHTML = ''; $('meLook').textContent = '';
      $('pendBox').hidden = true; $('npcs').innerHTML = ''; $('items').innerHTML = ''; $('quests').innerHTML = ''; $('itemTabs').innerHTML = '';
      midBg();
      return;
    }
    var p = S.player, left = E.lifeLeft(S), nx = E.nextEvent(S);
    $('tTime').textContent = E.timeLabel(S);
    $('tPlace').textContent = '📍 ' + (S.place || '未定');
    midBg();
    $('tStones').textContent = '💎 靈石 ' + S.stones;
    $('tLife').textContent = '⏳ 壽元 ' + left + '/' + S.life.max;
    $('tLife').classList.toggle('warn', left <= 10);
    $('tHint').textContent = nx ? '天下大勢｜' + nx.ev.name + '：還有 ' + nx.label : '';
    $('tHint').title = nx ? nx.ev.where + '：' + nx.ev.text : '';

    var psrc = XX.img.src(p.img) || generic(p.race, p.gender);
    $('meAvatar').outerHTML = '<div class="avatar" id="meAvatar" data-zoom="' + esc(XX.img.src(p.img)) + '">' + pic(psrc, p.name, 'av-in') + '</div>';
    $('meName').textContent = p.name;
    var o = XX.ORIGINS.filter(function (x) { return x.id === p.origin; })[0];
    $('meSub').textContent = p.gender + '・' + S.life.age + '歲・' + (p.ident || (o ? o.name : ''));
    $('meRealm').textContent = E.realmLabel(S);
    var need = E.xpNeed(S);
    var bn = E.atBottleneck(S);
    $('meXp').textContent = bn ? '瓶頸・可突破' : need ? (Math.floor(S.cult.xp * 10) / 10).toFixed(1) + ' / ' + need : '';
    $('meXp').classList.toggle('bn', bn);
    document.querySelector('[data-q="break"]').classList.toggle('glow', bn);
    $('meBar').style.width = E.xpPct(S) + '%';
    var kv = [
      ['靈根', p.root.type + '（' + p.root.grade + '）', 'root'],
      ['修種', p.race === '妖' ? '妖族・' + p.form : p.race + '族', ''],
      ['體質', p.body + (p.bodyDesc ? '：' + p.bodyDesc : '') + (E.bodyFx(S).txt ? '（' + E.bodyFx(S).txt + '）' : ''), ''],
      ['傷勢', S.hurt, 'hurt'],
      ['聲望', '正 ' + S.rep.zheng + '／魔 ' + S.rep.mo, '']
    ];
    $('meKv').innerHTML = kv.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd' + (r[2] ? ' data-codex="' + r[2] + '"' : '') + (r[0] === '傷勢' && S.hurt !== '無' ? ' class="red"' : '') + '>' + esc(r[1]) + '</dd>';
    }).join('');
    var KO = { '主修': 0, '輔修': 1, '術法': 2 }, GO = { '天': 0, '地': 1, '玄': 2, '黃': 3 };
    var arts = S.arts.map(function (a, i) { return { a: a, i: i }; }).sort(function (x, y) {
      return ((KO[x.a.kind] == null ? 3 : KO[x.a.kind]) - (KO[y.a.kind] == null ? 3 : KO[y.a.kind])) || ((GO[x.a.grade] == null ? 4 : GO[x.a.grade]) - (GO[y.a.grade] == null ? 4 : GO[y.a.grade]));
    });
    $('meArts').innerHTML = arts.length ? arts.map(function (o) {
      var a = o.a;
      return '<li class="art" data-art="' + o.i + '" data-tip="' + esc(a.desc) + '">' + esc(a.name) + ' <small>' + esc(a.grade) + '階・' + esc(a.kind) + '</small></li>';
    }).join('') : '<li class="empty">尚無</li>';
    var gear = S.items.filter(function (i) { return i.cat === '法器'; });
    $('meGear').innerHTML = gear.length ? gear.map(function (i) {
      return '<li data-tip="' + esc(i.desc) + '">' + esc(i.name) + '</li>';
    }).join('') : '<li class="empty">尚無</li>';
    $('meLook').textContent = [p.look, p.outfit].filter(Boolean).join('；') || '（未描述）';

    $('pendBox').hidden = !S.pending.length;
    $('pending').innerHTML = S.pending.map(function (p, i) {
      var e = p.e;
      return '<li><b>' + esc(e.name) + '</b> <small>' + (p.kind === 'art' ? esc((e.grade || '黃') + '階' + (e.kind || '')) : '法器') + '</small><br><small>' + esc(e.desc || '') + (e.from ? '（' + esc(e.from) + '）' : '') + '</small>' +
        '<div class="pb"><button data-pend="' + i + '" data-ok="1">收下</button><button data-pend="' + i + '" data-ok="0">不收</button></div></li>';
    }).join('');
    /* 人物欄：活著的依最近互動排前面，已故的收進底部摺疊區 */
    var all = Object.keys(S.npcs), byUpd = function (a, b) { return (S.npcs[b].upd || 0) - (S.npcs[a].upd || 0); };
    var live = all.filter(function (n) { return !S.npcs[n].gone && !E.isExtra(S, n); }).sort(byUpd);
    var extra = all.filter(function (n) { return E.isExtra(S, n); }).sort(byUpd);
    var dead = all.filter(function (n) { return S.npcs[n].gone; }).sort(byUpd);
    function npcRow(n) {
      var v = S.npcs[n], c = XX.REL[v.rel] || '#8a8f98';
      return '<details class="npc' + (v.gone ? ' gone' : '') + '" style="border-left-color:' + c + '"><summary>' + face(n) +
        '<span class="nm"><b>' + esc(n) + '</b><small>' + esc([v.tie, v.who, v.realm].filter(Boolean).join('・')) + '</small></span>' +
        '<span class="fv" style="color:' + c + '">' + (v.gone ? '✝' : esc(v.rel || '陌生') + ' ' + (v.favor | 0)) + '</span></summary>' +
        '<div class="bd">' + (npcPic(n, v) ? '<img class="npc-pic" src="' + esc(npcPic(n, v)) + '" data-zoom="' + esc(npcPic(n, v)) + '" alt="">' : '') +
        (v.aka && v.aka.length ? '<small>曾用名：' + esc(v.aka.join('、')) + '</small><br>' : '') +
        esc(v.desc || '') + (v.gone ? '<br>✝ ' + esc(v.gone) : '') +
        '<div class="npc-acts">' + (v.gone ? '<button data-nact="alive" data-n="' + esc(n) + '">其實還活著</button>' :
          '<button data-nact="dead" data-n="' + esc(n) + '">標記已故</button>' + (E.isExtra(S, n) ? '<button data-nact="back" data-n="' + esc(n) + '">移回清單</button>' : '<button data-nact="extra" data-n="' + esc(n) + '">移到路人</button>')) +
          '<button data-nact="ren" data-n="' + esc(n) + '">改名／合併</button><button data-nact="realm" data-n="' + esc(n) + '">修改境界</button></div></div></details>';
    }
    $('npcCount').textContent = all.length ? '（' + live.length + (extra.length ? '・路人' + extra.length : '') + (dead.length ? '・已故' + dead.length : '') + '）' : '';
    var openDead = $('npcDead') && $('npcDead').open, openExtra = $('npcExtra') && $('npcExtra').open;
    $('npcs').innerHTML = all.length ? live.map(npcRow).join('') +
      (extra.length ? '<details id="npcExtra" class="npc-dead"' + (openExtra ? ' open' : '') + '><summary>路人（' + extra.length + '）</summary>' + extra.map(npcRow).join('') + '</details>' : '') +
      (dead.length ? '<details id="npcDead" class="npc-dead"' + (openDead ? ' open' : '') + '><summary>已故（' + dead.length + '）</summary>' + dead.map(npcRow).join('') + '</details>' : '')
      : '<p class="small">還沒有認識的人。</p>';

    $('itemTabs').innerHTML = XX.ITEM_CATS.map(function (c) {
      var n = S.items.filter(function (i) { return i.cat === c; }).length;
      return '<button data-tab="' + c + '"' + (c === itemTab ? ' class="on"' : '') + '>' + c + (n ? ' ' + n : '') + '</button>';
    }).join('');
    var its = S.items.filter(function (i) { return i.cat === itemTab; });
    $('items').innerHTML = its.length ? its.map(function (i) {
      var isrc = XX.img.src(i.img);
      return '<div class="cell' + (isrc ? ' has-img' : '') + '" data-item="' + esc(i.name) + '"' + (isrc ? ' style="background-image:url(' + esc(isrc) + ')"' : '') + ' data-tip="' + esc((i.uq ? '✦天地唯一　' : '') + i.name + '：' + (i.desc || '') + (i.from ? '（' + i.from + '）' : '') + '（點一下可以扣除或丟棄）') + '"><b>' + (i.uq ? '✦' : '') + esc(i.name) + '</b>' + (i.n > 1 ? '<i>×' + i.n + '</i>' : '') + '</div>';
    }).join('') : '<div class="none">空</div>';

    var qs = S.quests.filter(function (q) { return !q.done; });
    $('quests').innerHTML = qs.length ? qs.map(function (q) {
      return '<li data-quest="' + esc(q.name) + '" data-tip="' + esc((q.note ? q.note + '　' : '') + '（點一下可以標為完成或放棄）') + '">' + esc(q.name) + ' <small>' + esc(q.stage || '') + '</small></li>';
    }).join('') : '<li class="empty">目前沒有</li>';
    renderFeed();
  }
  /* 任務手動結案：AI 漏送完成事件時，玩家自己收掉；下回合告訴 AI */
  $('quests').addEventListener('click', function (e) {
    var li = e.target.closest('[data-quest]'); if (!li || !S) return;
    var q = S.quests.filter(function (x) { return x.name === li.dataset.quest && !x.done; })[0]; if (!q) return;
    modal('<h3>📜 ' + esc(q.name) + '</h3>' + (q.note ? '<p>' + esc(q.note) + '</p>' : '') +
      '<p class="small">劇情裡已經結束、面板卻沒收掉時，可以在這裡手動結案。下一回合會告訴 AI。</p>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn" id="qGiveUp">放棄</button><button class="btn pri" id="qDone">完成</button></div>');
    function end(how) {
      q.done = true; q.end = how;
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家把任務「' + q.name + '」標為' + how + '，不必再送這個任務的事件';
      E.log(S, how + '任務：' + q.name + '（手動）');
      save(); render(); closeModal(); toast(how + '：' + q.name);
    }
    $('qDone').onclick = function () { end('完成'); };
    $('qGiveUp').onclick = function () { end('放棄'); };
  });
  /* 補登人物：AI 沒送 npc 事件時，玩家輸入名字，面板先建一筆，並請 AI 下回合補齊資料（放在上回合更正，跟下一則訊息一起送） */
  $('npcAdd').onclick = function () {
    if (!S) return;
    modal('<h3>＋補登人物</h3><p class="small">劇情裡已經出場、但人物欄沒有的人。面板會先建檔，下回合請 AI 補上身分、境界、外貌與行程。</p>' +
      '<div class="fld"><label>名字（照劇情裡的寫法）</label><input id="naName" maxlength="12" placeholder="例如：林書瑤"></div>' +
      '<div class="fld"><label>跟你的關係（選填）</label><select id="naTie"><option value="">不指定</option>' + Object.keys(XX.TIES).map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
      '<p class="small">選了關係，好感會請 AI 依劇情給一個初始值。</p></div>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="naGo">補登</button></div>');
    $('naName').focus();
    $('naGo').onclick = function () {
      var n = ($('naName').value || '').replace(/[\s【】「」]/g, '').slice(0, 12);
      if (!n) { toast('請輸入名字'); return; }
      var had = !!S.npcs[n], tie = $('naTie').value, T = XX.TIES[tie];
      if (!had) S.npcs[n] = { who: '待補', realm: '', where: S.place || '', favor: 0, rel: '陌生', avatar: '', desc: '', met: E.timeLabel(S), seen: S.tn || 0 };
      else { delete S.npcs[n].gone; delete S.npcs[n].extra; S.npcs[n].seen = S.tn || 0; }
      var q = S.npcs[n];
      if (T) { q.tie = tie; if (!q.rel || q.rel === '陌生') q.rel = T[1]; q.favorAsk = 1; }
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家補登人物：「' + n + '」' + (T ? '是玩家的' + tie + '，' : '') + '已經在劇情中出場，但面板沒有完整資料；這回合請在 xxs 區塊送一筆 npc 事件補齊（name、who、realm、where、plan、desc、sex、race、look）' +
        (T ? '，並依劇情送一筆 {"type":"favor","name":"' + n + '","init":初始好感} 設定初始好感（-60～60，例如感情好的父母約 40，關係冷淡約 0）' : '') + '，之後這個人物有變化也要照常回報';
      E.log(S, '補登人物：' + n + '（手動）'); save(); render(); closeModal();
      toast(had ? n + ' 已在清單上，下回合請 AI 補資料' : '已補登 ' + n + '，下回合 AI 會補上資料');
    };
  };
  /* 人物手動處理：AI 漏送死亡事件時玩家自己標記已故；一次性的路人收進路人區。死活的更正下回合告訴 AI */
  $('npcs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-nact]'); if (!b || !S) return;
    var n = b.dataset.n, v = S.npcs[n], act = b.dataset.nact; if (!v) return;
    function fix(t) { S.fix = (S.fix ? S.fix + '；' : '') + t; }
    if (act === 'dead') {
      modal('<h3>✝ ' + esc(n) + '</h3><div class="fld"><label>怎麼死的（下回合會告訴 AI）</label><input id="ngWhy" maxlength="20" value="已身亡"></div>' +
        '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="ngGo">標記已故</button></div>');
      $('ngGo').onclick = function () {
        var why = ($('ngWhy').value || '已身亡').trim().slice(0, 20) || '已身亡';
        v.gone = why; delete v.extra;
        fix('玩家更正：「' + n + '」已經死亡（' + why + '），之後不要再讓他出場或行動');
        E.log(S, n + '已故：' + why + '（手動）'); save(); render(); closeModal(); toast(n + ' 已標記為已故');
      };
    } else if (act === 'alive') {
      delete v.gone; v.seen = S.tn || 0;
      fix('玩家更正：「' + n + '」其實還活著');
      E.log(S, n + '其實還活著（手動）'); save(); render(); toast(n + ' 移回清單');
    } else if (act === 'extra') {
      v.extra = 1; save(); render(); toast(n + ' 已移到路人');
    } else if (act === 'back') {
      delete v.extra; v.seen = S.tn || 0; save(); render(); toast(n + ' 移回清單');
    } else if (act === 'realm') {
      /* 劇情寫了突破但 AI 沒送 realm 時，玩家自己補；只開放境界 */
      var opts = [];
      XX.REALMS.forEach(function (r, i) { if (!i) opts.push(r.name); else for (var k = 0; k < r.stages; k++) opts.push(E.realmName(i, k)); });
      modal('<h3>修改境界：' + esc(n) + '</h3><p class="small">劇情裡這個人已經突破或跌境、人物欄卻沒更新時用。改完會通知 AI 以此為準。</p>' +
        '<div class="fld"><label>境界</label><input id="nrIn" maxlength="20" list="nrList" value="' + esc(v.realm || '') + '" placeholder="例如：金丹初期"><datalist id="nrList">' + opts.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
        '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="nrGo">確定</button></div>');
      $('nrIn').focus();
      $('nrGo').onclick = function () {
        var to = ($('nrIn').value || '').trim().slice(0, 20);
        if (!to || to === v.realm) { closeModal(); return; }
        var was = v.realm || '不明'; v.realm = to; S.seq = (S.seq || 0) + 1; v.upd = S.seq;
        E.log(S, '（手動修正）' + n + '的境界：' + was + '→' + to + '。');
        fix('玩家更正：' + n + '的境界現在是' + to + '，之後以此為準');
        save(); render(); closeModal(); toast(n + ' 境界改為 ' + to);
      };
    } else if (act === 'ren') {
      /* 改名／合併：劇情裡取了名字、或 AI 用新名字另建了一筆時用 */
      var others = Object.keys(S.npcs).filter(function (x) { return x !== n; });
      modal('<h3>改名／合併：' + esc(n) + '</h3><p class="small">劇情裡這個人有了新名字時用。新名字如果已經在人物欄（AI 另外建了一筆），兩筆會合併成一筆：好感取比較高的，關係、外貌、描述以新名字那筆為準，缺的用舊的補。</p>' +
        '<div class="fld"><label>新名字</label><input id="rnTo" maxlength="12" list="rnList" placeholder="例如：青篁"><datalist id="rnList">' + others.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
        '<p class="small" id="rnHint"></p><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="rnGo">確定</button></div>');
      var hint = function () { var t = ($('rnTo').value || '').replace(/[\s【】「」]/g, ''); $('rnHint').textContent = t && t !== n && S.npcs[t] ? '「' + t + '」已經在人物欄，會把兩筆合併。' : ''; };
      $('rnTo').oninput = hint; $('rnTo').focus();
      $('rnGo').onclick = function () {
        var to = ($('rnTo').value || '').replace(/[\s【】「」]/g, '').slice(0, 12);
        if (!to || to === n) { toast('請輸入新名字'); return; }
        if (to === S.player.name) { toast('不能用主角的名字'); return; }
        var how = E.renameNpc(S, n, to); if (!how) return;
        fix('玩家更正：「' + n + '」現在叫「' + to + '」' + (how === 'merge' ? '，兩者是同一人' : '') + '，之後一律用「' + to + '」稱呼並送事件');
        save(); render(); closeModal(); toast(how === 'merge' ? '已把「' + n + '」併入 ' + to : n + ' 改名為 ' + to);
      };
    }
  });
  /* 功法：點開看說明，可以廢棄；下回合告訴 AI 不要再使用 */
  /* 外表：玩家自己改中文描述，下回合請 AI 送 me 事件補英文外貌（立繪跟著重畫） */
  $('meLook').addEventListener('click', function () {
    if (!S) return;
    var p = S.player, cur = [p.look, p.outfit].filter(Boolean).join('；');
    modal('<h3>修改外表</h3><p class="small">換了衣服、化形或外貌改變時用。改完下回合會請 AI 照這段描述更新立繪。</p>' +
      '<div class="fld"><label>外表與穿著（一句話）</label><input id="lkIn" maxlength="80" value="' + esc(cur) + '"></div>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="lkGo">確定</button></div>');
    $('lkIn').focus();
    $('lkGo').onclick = function () {
      var t = ($('lkIn').value || '').trim().slice(0, 80);
      if (!t || t === cur) { closeModal(); return; }
      p.look = t; p.outfit = '';
      E.log(S, '（手動修正）外表改為：' + t + '。');
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家更新了外表：' + t + '；這回合送一個 me 事件，look 寫英文一句外貌與穿著，zh 照抄這段中文';
      save(); render(); closeModal(); toast('外表已更新，下回合會請 AI 重畫立繪');
    };
  });
  $('meArts').addEventListener('click', function (e) {
    var li = e.target.closest('[data-art]'); if (!li || !S) return;
    var i = +li.dataset.art, a = S.arts[i]; if (!a) return;
    var mainWarn = a.kind === '主修' ? '<p class="small" style="color:var(--red)">這是主修功法，廢棄後突破成功率的功法加成會跟著消失。</p>' : '';
    modal('<h3>📜 ' + esc(a.name) + '</h3><p>' + esc(a.grade) + '階・' + esc(a.kind) + '</p><p>' + esc(a.desc || '（沒有說明）') + '</p>' + mainWarn +
      '<div class="nav"><button class="btn" data-a="close">關閉</button><button class="btn" id="artDel" style="border-color:var(--red);color:var(--red)">廢棄這門功法</button></div>');
    $('artDel').onclick = function () {
      if (!confirm('確定廢棄「' + a.name + '」？')) return;
      S.arts.splice(i, 1);
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家更正：已廢棄功法「' + a.name + '」，之後不要再讓玩家使用或提起它';
      E.log(S, '廢棄功法：' + a.name + '（手動）'); save(); render(); closeModal(); toast('已廢棄：' + a.name);
    };
  });
  /* 物品手動處理：AI 漏扣時玩家自己扣掉或丟棄；下回合告訴 AI */
  $('items').addEventListener('click', function (e) {
    var c = e.target.closest('[data-item]'); if (!c || !S) return;
    var it = S.items.filter(function (x) { return x.name === c.dataset.item; })[0]; if (!it) return;
    var isrc = XX.img.src(it.img);
    modal('<h3>🎒 ' + esc(it.name) + (it.n > 1 ? ' ×' + it.n : '') + '</h3>' +
      (isrc ? '<img class="npc-pic" src="' + esc(isrc) + '" data-zoom="' + esc(isrc) + '" alt="">' : '') +
      (it.desc ? '<p>' + esc(it.desc) + '</p>' : '') + (it.from ? '<p class="small">來源：' + esc(it.from) + '</p>' : '') +
      '<p class="small">劇情裡已經用掉、面板卻沒扣，可以在這裡手動扣除。下一回合會告訴 AI。</p>' +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn" id="iDrop">全部丟棄</button><button class="btn pri" id="iUse">扣除 1 個</button></div>');
    function done(n, how) {
      it.n -= n; if (it.n <= 0) { S.items.splice(S.items.indexOf(it), 1); E.uniqMove(S, it, how === '扣除' ? 'used' : 'lost'); }
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家在面板上' + how + '「' + it.name + '」' + (how === '扣除' ? '×' + n + '（劇情中已用掉）' : '') + '，不必再送這件物品的 use 事件';
      E.log(S, how + it.name + (n > 1 ? '×' + n : '') + '（手動）');
      save(); render(); closeModal(); toast(how + '：' + it.name);
    }
    $('iUse').onclick = function () { done(1, '扣除'); };
    $('iDrop').onclick = function () { done(it.n, '丟棄'); };
  });
  $('itemTabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (b) { itemTab = b.dataset.tab; render(); }
  });

  /* ---------- 提示、浮層、紀事卷 ---------- */
  var tip = $('tip');
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest('[data-tip],[data-codex]');
    if (!t) { tip.hidden = true; return; }
    var txt = t.dataset.tip;
    if (!txt && t.dataset.codex) { var c = XX.CODEX[t.dataset.codex]; if (c) txt = c.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120) + '…（點擊看全文）'; }
    if (!txt) { tip.hidden = true; return; }
    tip.textContent = txt; tip.hidden = false;
    var r = t.getBoundingClientRect(), x = Math.min(r.left, innerWidth - 300), y = r.bottom + 6;
    if (y + 120 > innerHeight) y = r.top - tip.offsetHeight - 6;
    tip.style.left = Math.max(6, x) + 'px'; tip.style.top = Math.max(6, y) + 'px';
  });
  function modal(html) { $('mBody').innerHTML = html; $('modal').hidden = false; }
  function closeModal() { $('modal').hidden = true; }
  var toastT = 0;
  function toast(s) { var t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }

  document.addEventListener('click', function (e) {
    var z = e.target.closest('[data-zoom]');
    if (z && z.dataset.zoom) { modal('<img src="' + esc(z.dataset.zoom) + '" alt="" style="width:100%;border-radius:8px">'); return; }
    var c = e.target.closest('[data-codex]');
    if (c && XX.CODEX[c.dataset.codex]) { var x = XX.CODEX[c.dataset.codex]; modal('<h3>' + x.title + '</h3>' + x.html); return; }
    var a = e.target.closest('[data-a]'); if (!a) return;
    var act = a.dataset.a;
    if (act === 'close') { if (!$('modal').dataset.lock) closeModal(); }
    else if (act === 'min') post({ t: 'min' });
    else if (act === 'model') { if (window.LTModelUI) LTModelUI.open(); }
    else if (act === 'menu') openMenu();
    else if (act === 'music') { if (window.XXMusic) toast(XXMusic.toggle() ? '背景音樂已開啟' : '背景音樂已關閉'); }
    else if (act === 'cloud') { if (cs.st === 'conflict') openConflict(); else openMenu(); }
    else if (act === 'lore') {   /* 新的（或剛更新的）排最上面，沒看過的標「新」 */
      var ls = S ? S.lore.map(function (l, i) { return { l: l, u: l.upd || i }; }).sort(function (x, y) { return y.u - x.u; }).map(function (x) { return x.l; }) : [];
      modal('<h3>見聞' + (ls.length ? '（' + ls.length + '）' : '') + '</h3>' + (ls.length ? '<ul>' + ls.map(function (l) { return '<li>' + (l.seen === false ? '<span style="color:var(--gold)">【新】</span>' : '') + '<b>' + esc(l.name) + '</b>：' + esc(l.text) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
      if (S && ls.some(function (l) { return l.seen === false; })) { S.lore.forEach(function (l) { l.seen = true; }); save(); }
    }
    else if (act === 'log') modal('<h3>紀事</h3>' + (S ? '<ul>' + S.log.slice().reverse().map(function (l) { return '<li><small>' + esc(l.t) + '</small> ' + esc(l.s) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
  });
  $('modal').addEventListener('click', function (e) { if (e.target === this && !this.dataset.lock) closeModal(); });

  /* 窄螢幕分頁 */
  $('mtabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b) return;
    $('app').dataset.m = b.dataset.m;
    [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
  });

  /* ---------- 選單：匯出、匯入、重建 ---------- */
  /* 匯出：存檔碼不帶圖片（太長），但玩家立繪縮成小圖一起帶走，匯入後不必重畫 */
  /* z：壓縮格式（雲端用）；withPic＝false 不附立繪；src：指定存檔（預設目前角色） */
  function expCode(cb, z, withPic, src) {
    var S0 = src || S, c = S0.player && S0.player.img, d = c && c.data;
    var done = function (pd) {
      var o = JSON.parse(JSON.stringify(S0));
      if (pd && o.player.img) o.player.img.pd = pd;
      if (z) ST.exportCodeZ(o).then(cb); else cb(ST.exportCode(o));
    };
    if (!d || withPic === false) return done('');
    var im = new Image();
    im.onload = function () {
      try {
        var w = 192, h = Math.round(w * im.height / im.width), cv = document.createElement('canvas');
        cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
        done(cv.toDataURL('image/jpeg', 0.75));
      } catch (e) { done(''); }
    };
    im.onerror = function () { done(''); };
    im.src = d;
  }
  function zCode(cb, withPic, src) { expCode(cb, true, withPic, src); }
  /* 複製到剪貼簿：先用 Clipboard API，不行就選取文字框後 execCommand（手機也可用） */
  function copyBox(ta) {
    var v = ta.value; if (!v) return toast('還沒有存檔碼');
    var ok = function () { toast('已複製存檔碼'); };
    var old = function () {
      try {
        ta.removeAttribute('readonly'); ta.focus(); ta.select(); ta.setSelectionRange(0, v.length);
        if (document.execCommand('copy')) ok(); else toast('無法自動複製，請長按文字框手動複製');
      } catch (e) { toast('無法自動複製，請長按文字框手動複製'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  function impFix(s) {
    var c = s.player && s.player.img;
    if (c && c.pd) { c.data = c.pd; delete c.pd; c.st = 'ok'; }
    if (XX.img) XX.img.retryFailed(s);
    return s;
  }
  function btnSend() { try { return localStorage.getItem('xx-btnsend') !== '0'; } catch (e) { return true; } }
  /* ---------- 劇情區底圖：跟著地點換（2026-12-13）----------
     地點名稱依序比關鍵字（前面的優先，例如「炎陽城坊市」算赤瘴域）；比不到（客棧、山路、鬼市…）就沿用上一張，記在存檔 S.bgReg。
     localStorage xx-bg：'0' 關閉、'fix' 固定原底圖、'pick:<代碼>' 固定某一張、其他（含舊版的 '1'）＝跟隨地點 */
  var BGS = [
    /* 室內（不分域）：人在屋裡就用室內圖 */
    ['kezhan', /客棧|酒樓|酒肆|茶館|茶樓/],
    ['dongfu', /洞府|閉關室|靜室/],
    /* 具體地點（2026-12-13 第二批），要排在地域前面 */
    ['guishi', /鬼市/],
    ['fangshi', /青嵐坊市|上古殘陣|^坊市/],
    ['qingming', /青冥/],
    ['qingshi', /青石村|山神廟/],
    ['tianyancheng', /天衍城|仙盟總部/],
    ['wanhun', /萬魂谷/],
    ['chensha', /沉沙|沙下遺跡|上古王城/],
    ['yuequan', /月泉|綠洲/],
    ['yanyang', /炎陽城|火精市/],
    /* 地域 */
    ['jinsha', /金沙|西域|沙海|月泉|綠洲|沉沙|伽藍寺|流沙|天機閣|沙漠|荒漠|沙丘/],
    ['wujinhai', /無盡海|仙島|海妖|滄浪|近海|海島|島嶼|漁村|海上|海邊|海岸|港口|法船/],
    ['hanyuan', /寒淵|北域|極夜|萬魂谷|邊境三鎮|黑石鎮|寒鴉鎮|望谷鎮|赤冰原|血河殿|幽冥宗|冰魄宮|陰屍門|極光|冰原|雪原|黑森林/],
    ['chizhang', /赤瘴|南域|瘴林|瘴氣|萬妖林|妖庭|天魅閣|火山|炎陽城|鐵羽寨|五毒教|南離火宗/],
    ['tianyan', /天衍|中州|京畿|皇城|皇宮|仙盟總部|上官家|聞人家|司徒家|欽天監/],
    ['qinglan', /青嵐|東域|坊市|青冥|青石村|山神廟|百草谷|靈犀書院|紫霞|落霞城|御獸山莊|靈礦/]
  ];
  var BG_NAME = { qinglan: '青嵐域', chizhang: '赤瘴域', jinsha: '金沙域', hanyuan: '寒淵域', tianyan: '天衍州', wujinhai: '無盡海',
    fangshi: '青嵐坊市', guishi: '鬼市', qingming: '青冥秘境', qingshi: '青石村', tianyancheng: '天衍城', wanhun: '萬魂谷',
    chensha: '沉沙古城', yuequan: '月泉城', yanyang: '炎陽城', dongfu: '洞府', kezhan: '客棧' };
  var BG_GROUPS = [['地域', ['qinglan', 'chizhang', 'jinsha', 'hanyuan', 'tianyan', 'wujinhai']],
    ['地點', ['fangshi', 'guishi', 'qingming', 'qingshi', 'tianyancheng', 'wanhun', 'chensha', 'yuequan', 'yanyang']], ['室內', ['dongfu', 'kezhan']]];
  function bgFor(place) { for (var i = 0; i < BGS.length; i++) if (BGS[i][1].test(place || '')) return BGS[i][0]; return ''; }
  function bgMode() {
    var v = null; try { v = localStorage.getItem('xx-bg'); } catch (e) {}
    if (v === '0') return 'off';
    if (v === 'fix') return 'fix';
    if (v && v.indexOf('pick:') === 0 && BG_NAME[v.slice(5)]) return v.slice(5);
    return 'auto';
  }
  var bgCur = '', bgKey = '', bgLayer = 0;
  (function () {
    var mb = document.createElement('div'); mb.className = 'midbg'; mb.id = 'midBg'; mb.innerHTML = '<i></i><i></i>';
    var mid = $('mid'); if (mid) mid.insertBefore(mb, mid.firstChild);
  })();
  function midBg() {
    var m = bgMode();
    document.body.classList.toggle('nobg', m === 'off');
    if (m === 'off') return;
    var k = '';
    if (m === 'auto') {
      if (S) { k = bgFor(S.place) || S.bgReg || ''; if (k && S.bgReg !== k) S.bgReg = k; }
    } else if (m !== 'fix') k = m;
    var url = k ? 'img/bg/bg_' + k + '.webp' : 'img/bg.webp';
    bgKey = k;
    if (url === bgCur) return;
    bgCur = url;
    var im = new Image();
    im.onload = function () {
      if (bgCur !== url) return;   /* 載入途中又換了地點 */
      var box = $('midBg'); if (!box) return;
      var ls = box.children; bgLayer = 1 - bgLayer;
      ls[bgLayer].style.backgroundImage = 'url("' + url + '")';
      ls[bgLayer].classList.add('on'); ls[1 - bgLayer].classList.remove('on');
    };
    im.onerror = function () { if (bgCur === url && k) { bgKey = ''; midBgDefault(); } };   /* 圖載不到就退回原底圖 */
    im.src = url;
  }
  function midBgDefault() { var u = 'img/bg.webp', box = $('midBg'); if (!box) return; bgCur = u; bgLayer = 1 - bgLayer; box.children[bgLayer].style.backgroundImage = 'url("' + u + '")'; box.children[bgLayer].classList.add('on'); box.children[1 - bgLayer].classList.remove('on'); }
  function bgLabel() { return bgKey ? BG_NAME[bgKey] : '原底圖'; }
  midBg();
  /* 找回先前的角色：列出被備份起來的舊角色（誤判清空、重新開始、刪除角色時都會備份），這個對話的排前面 */
  function openOld() {
    ST.keys('conv:').then(function (ks) {
      ks = ks.filter(function (k) { return k.indexOf('~old~') > 0; });
      return Promise.all(ks.map(function (k) { return ST.get(k).then(function (s) { return s && s.player ? { k: k, s: s } : null; }); }));
    }).then(function (list) {
      list = (list || []).filter(Boolean).map(function (o) {
        var suf = o.k.split('~old~')[1], t = +suf > 1e12 ? +suf : (o.s.created || 0);
        return { k: o.k, s: o.s, t: t, mine: o.k.indexOf(key() + '~old~') === 0 };
      }).sort(function (a, b) { return (b.mine - a.mine) || (b.t - a.t); }).slice(0, 20);
      if (!list.length) { modal('<h3>找回先前的角色</h3><p>沒有找到備份的角色。</p><p class="small">只有在瀏覽器能正常存檔時才會留下備份；瀏覽器關掉會清資料的話，請改用存檔碼保存。</p><div class="nav"><button class="btn" data-a="close">關閉</button></div>'); return; }
      function when(t) { if (!t) return '時間不明'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
      modal('<h3>找回先前的角色</h3><p class="small">選一個換回來；目前的角色會先備份，不會不見。</p>' +
        list.map(function (o, i) {
          var s2 = E.migrate(JSON.parse(JSON.stringify(o.s)));
          return '<p><button class="btn" data-old="' + i + '">' + esc(s2.player.name) + '・' + esc(E.realmLabel(s2)) + '・' + esc(E.timeLabel(s2)) + '</button><br><small>' + (o.mine ? '這個對話' : '其他對話') + '・備份於 ' + when(o.t) + '</small></p>';
        }).join('') + '<div class="nav"><button class="btn" data-a="close">關閉</button></div>');
      $('mBody').onclick = function (e) {
        var b = e.target.closest('[data-old]'); if (!b) return;
        var o = list[+b.dataset.old]; if (!o) return;
        if (S) ST.set(key() + '~old~' + Date.now(), S);
        var s = E.migrate(JSON.parse(JSON.stringify(o.s))); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt;
        if (o.mine) ST.del(o.k);
        S = s; RW.clear(); save(); render(); arm(); closeModal(); $('mBody').onclick = null; toast('已換回：' + s.player.name);
      };
    }).catch(function () { toast('讀取備份失敗'); });
  }
  function openMenu() {
    modal('<h3>存檔與設定</h3>' +
      '<p><button class="btn" id="mExp">匯出存檔碼</button> <button class="btn" id="mCopy">複製</button> <button class="btn" id="mImp">匯入存檔碼</button></p>' +
      '<textarea id="mCode" rows="5" style="width:100%;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:6px" placeholder="存檔碼"></textarea>' +
      '<p class="small">存檔跟著這個對話。換新對話時可以用匯入接續。</p>' +
      '<div id="mCloud" class="cloud"></div>' +
      '<h4>☄ 突破廣播</h4>' +
      '<p><label class="ck"><input type="checkbox" id="mFeedS"' + (fd.share ? ' checked' : '') + '> 我突破築基以上的大境界時，把角色名字、境界與出身廣播給其他道友</label><br>' +
      '<label class="ck"><input type="checkbox" id="mFeedR"' + (fd.recv ? ' checked' : '') + '> 接收其他道友的突破消息（也會成為劇情裡的坊間傳聞）</label></p>' +
      '<p><label class="ck"><input type="checkbox" id="mArt"' + (S && S.opt && S.opt.art === false ? '' : ' checked') + '> 自動畫人物立繪與法器圖（免費生圖服務，忙線時會慢慢補）</label></p>' +
      '<p><label class="ck"><input type="checkbox" id="mBtn"' + (btnSend() ? ' checked' : '') + '> 劇情選項按了直接送出（不勾：先填進輸入框，可以改了再送）</label></p>' +
      '<p>劇情區底圖：<select id="mBg">' + (function () {
        var cur = bgMode(), v = cur === 'off' ? '0' : cur === 'auto' || cur === 'fix' ? cur : 'pick:' + cur;
        var op = function (val, t) { return '<option value="' + val + '"' + (val === v ? ' selected' : '') + '>' + t + '</option>'; };
        return op('auto', '跟隨地點') + op('fix', '固定原底圖') +
          BG_GROUPS.map(function (g) { return '<optgroup label="固定：' + g[0] + '">' + g[1].map(function (k) { return op('pick:' + k, BG_NAME[k]); }).join('') + '</optgroup>'; }).join('') +
          op('0', '關閉');
      })() + '</select> <span class="small" id="mBgNow">' + (bgMode() === 'off' ? '' : '目前：' + esc(bgLabel())) + '</span><br><span class="small">覺得太花或手機太慢可以關掉。</span></p>' +
      '<p>背景音樂：<label class="ck"><input type="checkbox" id="mMus"' + (window.XXMusic && XXMusic.cfg.on ? ' checked' : '') + '> 開啟</label> 音量 <input type="range" id="mMusV" min="0" max="100" value="' + Math.round((window.XXMusic ? XXMusic.cfg.vol : 0.5) * 100) + '" style="vertical-align:middle"><br><span class="small">平時播平靜或中段，受傷或突破時換成較緊張的曲子。預設關閉。</span></p>' +
      '<p><button class="btn" id="mOld">找回先前的角色</button></p>' +
      '<p><button class="btn" id="mReset" style="border-color:var(--red);color:var(--red)">刪除這個對話的角色，重新創角</button></p>');
    $('mOld').onclick = openOld;
    if (window.XXMusic) { $('mMus').onchange = function () { XXMusic.setOn(this.checked); }; $('mMusV').oninput = function () { XXMusic.setVol(this.value / 100); }; }
    renderCloud();
    $('mFeedS').onchange = function () { fd.share = this.checked; feedCfg(); toast(this.checked ? '突破時會廣播給其他道友' : '不再廣播你的突破'); };
    $('mFeedR').onchange = function () { fd.recv = this.checked; feedCfg(); render(); toast(this.checked ? '會接收其他道友的突破消息' : '不再接收突破消息'); if (this.checked) feedSoon(); };
    $('mArt').onchange = function () { if (!S) return; S.opt.art = this.checked; save(); toast(this.checked ? '已開啟自動配圖' : '已關閉自動配圖'); };
    $('mBtn').onchange = function () { try { localStorage.setItem('xx-btnsend', this.checked ? '1' : '0'); } catch (e) {} toast(this.checked ? '選項按了直接送出' : '選項會先填進輸入框，可以改了再送'); };
    $('mBg').onchange = function () {
      try { localStorage.setItem('xx-bg', this.value === 'auto' ? '1' : this.value); } catch (e) {}
      midBg();
      var t = bgMode() === 'off' ? '' : '目前：' + bgLabel(); if ($('mBgNow')) $('mBgNow').textContent = t;
      toast(bgMode() === 'off' ? '已關閉底圖' : bgMode() === 'auto' ? '底圖會跟著地點換' : '底圖已固定');
    };
    $('mExp').onclick = function () { if (!S) return toast('沒有角色'); expCode(function (code) { $('mCode').value = code; $('mCode').select(); toast('存檔碼已產生，按「複製」帶走'); }); };
    $('mCopy').onclick = function () { copyBox($('mCode')); };
    $('mImp').onclick = function () {
      ST.importCodeZ($('mCode').value).then(function (s) { if (!s || !s.player) throw 0; applySave(s, '已匯入：'); }).catch(function () { toast('存檔碼無法讀取'); });
    };
    $('mReset').onclick = function () {
      if (!confirm('確定刪除這個對話的角色？（會先備份，之後可以從「找回先前的角色」換回來）')) return;
      if (S) ST.set(key() + '~old~' + Date.now(), S);
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); render(); arm(); closeModal(); openCreate();
    };
  }

  /* ---------- 雲端存檔（共用模組 js/lt-cloud.js，正本在 sim-panel）---------- */
  /* 同步碼一組通用所有卡（和萬界共用）；雲端紀錄依卡片 roleId 分開，伺服器只給同一張卡的。
     這個對話在雲端的鍵＝conv:<平台對話編號>。存檔後約 10 秒自動上傳，離開頁面時立刻送；別台玩過會跳出並排比較 */
  var CL = window.LTCloud ? LTCloud.create({ game: 'xiuxian', store: ST, role: function () { return curRole; } }) : null;
  var curRole = '';
  function ck() { return 'conv:' + conv; }
  function cloudLabel(s) { return s.player.name + '・' + E.realmLabel(s) + '・' + E.timeLabel(s); }
  function when(t) { try { return new Date(t).toLocaleString('zh-TW', { hour12: false }); } catch (e) { return ''; } }
  function copyText(v, okMsg) {
    var ok = function () { toast(okMsg); };
    var old = function () {
      try { var ta = document.createElement('textarea'); ta.value = v; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var r = document.execCommand('copy'); ta.remove(); if (r) ok(); else toast('無法自動複製，請手動抄下'); }
      catch (e) { toast('無法自動複製，請手動抄下'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  /* 把讀到的存檔（存檔碼、沿用、找回、雲端）套用到這個對話 */
  function applySave(s, msg) {
    s = impFix(E.migrate(s)); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear();
    delete $('modal').dataset.lock; save(); render(); closeModal(); toast(msg + s.player.name); checkEnd();
    return true;
  }
  /* 選單裡的雲端區塊 */
  function renderCloud() {
    var box = $('mCloud'); if (!box) return;
    if (!CL || DEMO) { box.innerHTML = ''; return; }
    CL.load().then(function (c) {
      if (!$('mCloud')) return;
      if (!c) {
        box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
          '<p class="small">開啟後會得到一組同步碼。換電腦或手機時，輸入同一組同步碼，就能讀回這張卡的進度。萬界面板已經有同步碼的話，貼同一組就好。</p>' +
          '<p><button class="btn" id="cOn">開啟雲端存檔</button></p>' + codeInput();
        $('cOn').onclick = function () {
          setCloud(LTCloud.genCode()).then(function () { renderCloud(); toast('已開啟。請把同步碼複製或抄下來，換裝置時要用'); cloudCheck(); });
        };
        bindCodeInput(function () { renderCloud(); cloudList(); });
        return;
      }
      box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
        '<p>同步碼：<b style="letter-spacing:1px">' + esc(LTCloud.fmt(c)) + '</b> <button class="btn sm" id="cCopy">複製</button><br><span class="small">同步碼像鑰匙，不要給別人。只能讀到這張卡的雲端存檔。</span></p>' +
        '<p><label class="ck"><input type="checkbox" id="cAuto"' + (cloudAutoOn ? ' checked' : '') + '> 自動上傳（存檔後約 10 秒、離開頁面時）</label> <span class="small" id="cSt">' + esc(cloudStText()) + '</span></p>' +
        '<p><button class="btn" id="cUp">上傳這個對話</button> <button class="btn" id="cDown">從雲端載入這個對話</button> <button class="btn sm" id="cList">雲端清單</button></p>' +
        '<div id="cListBox"></div>' +
        '<p><button class="btn sm" id="cOff">在這台裝置移除同步碼</button></p>';
      $('cCopy').onclick = function () { copyText(LTCloud.fmt(c), '已複製同步碼'); };
      $('cAuto').onchange = function () { cloudAutoOn = this.checked; ST.set('cloud.auto', cloudAutoOn ? 1 : 0); updCloud(); if (cloudAutoOn) cloudSoon(true); else { clearTimeout(cs.t); cs.t = 0; if (cs.st === 'wait') cloudMark(''); } };
      $('cUp').onclick = function () { cloudUp(); };
      $('cDown').onclick = function () { cloudLoad(ck()); };
      $('cList').onclick = function () { cloudList(); };
      $('cOff').onclick = function () {
        if (!confirm('只會移除這台裝置記住的同步碼，雲端上的存檔還在。之後要用，再輸入同一組同步碼就好。確定移除？')) return;
        setCloud('').then(function () { renderCloud(); toast('已移除這台裝置的同步碼'); });
      };
    });
  }
  function codeInput() { return '<p><input id="cIn" maxlength="24" placeholder="已經有同步碼？貼在這裡" style="width:14em"> <button class="btn sm" id="cSet">使用這組同步碼</button></p>'; }
  function bindCodeInput(after) {
    $('cSet').onclick = function () {
      var nc = LTCloud.norm($('cIn').value);
      if (!nc) return toast('同步碼格式不對（16 個英數字）');
      setCloud(nc).then(function () {
        CL.list().then(function (r) { toast(r.ok ? '已設定同步碼，這張卡在雲端有 ' + (r.body.items || []).length + ' 份存檔' : LTCloud.msg(r.err)); after(); cloudCheck(); });
      });
    };
  }
  var cloudBusy = false;
  function cloudUp() {
    if (!S) return toast('這個對話還沒有角色');
    if (!conv) return toast('讀不到對話編號，不能上傳');
    if (cloudBusy) return; cloudBusy = true;
    var k = ck(), label = cloudLabel(S), sa = S.savedAt;
    var put = function (code, base) {
      return CL.put(k, { base: base, label: label, uSeen: userCnt, data: code }).then(function (r) {
        if (r.ok) { CL.setVer(k, r.body.ver); syncAt(k, curRole, sa); cs.sig = code; cs.sigKey = k; cs.remote = null; clearTimeout(cs.t); cs.t = 0; cloudMark('ok'); toast('已上傳到雲端：' + label); return; }
        if (r.err === 'conflict') {
          var rm = r.body && r.body.remote;
          if (!rm) return put(code, 0);   /* 雲端那份已被刪掉：當新存檔 */
          if (confirm('雲端已經有這個對話比較新的進度：\n' + (rm.label || '') + '（' + when(rm.updated) + '）\n\n要用這台裝置的進度覆蓋它嗎？')) return put(code, rm.ver);
          toast('沒有上傳。可以先「從雲端載入這個對話」');
          return;
        }
        toast(LTCloud.msg(r.err));
      });
    };
    CL.ver(k).then(function (base) {
      zCode(function (code) { put(code, base).then(function () { cloudBusy = false; }, function () { cloudBusy = false; }); }, true);
    }, function () { cloudBusy = false; });
  }
  /* 讀一份雲端存檔接到這個對話。k 可以是別的對話的（新對話接續進度） */
  function cloudLoad(k, noAsk) {
    if (cloudBusy) return; cloudBusy = true;
    var done = function () { cloudBusy = false; };
    CL.get(k).then(function (r) {
      if (!r.ok) { toast(r.err === 'not_found' ? (k === ck() ? '雲端沒有這個對話的存檔' : '雲端沒有這份存檔') : LTCloud.msg(r.err)); return done(); }
      var b = r.body;
      ST.importCodeZ(b.data).then(function (s) {
        if (!s || !s.player) throw 0;
        if (S && !noAsk && !confirm('要用雲端的進度取代目前面板裡的角色嗎？\n雲端：' + (b.label || s.player.name) + '（' + when(b.updated) + '）')) return done();
        if (S && S.player.name) ST.set(key() + '~old~' + Date.now(), S);   /* 被取代的角色先備份，可以從「找回先前的角色」換回來 */
        clearTimeout(cs.t); cs.t = 0;
        if (k === ck()) CL.setVer(k, b.ver);
        applySave(s, '已從雲端載入：');
        if (k === ck()) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; syncAt(k, curRole, S.savedAt); cs.remote = null; cloudMark('ok'); }   /* 剛載入的就是雲端那份，不用再傳回去 */
        else if (userCnt === 0) toast('已從雲端載入：' + s.player.name + '。新對話的 AI 不記得先前劇情，可以先在聊天簡述一下近況再繼續');
        done();
      }).catch(function () { toast('雲端存檔無法讀取'); done(); });
    });
  }
  /* 雲端清單：載入／刪除。box 預設是選單裡的 cListBox */
  function cloudList(boxId, pick) {
    var box = $(boxId || 'cListBox'); if (!box) return;
    box.innerHTML = '<p class="small">讀取中…</p>';
    CL.list().then(function (r) {
      if (!$(boxId || 'cListBox')) return;
      if (!r.ok) { box.innerHTML = '<p class="small">' + esc(LTCloud.msg(r.err)) + '</p>'; return; }
      var it = r.body.items || [];
      if (!it.length) { box.innerHTML = '<p class="small">這張卡在雲端還沒有存檔。</p>'; return; }
      box.innerHTML = '<table class="cloudList">' + it.map(function (x, i) {
        return '<tr><td>' + esc(x.label || x.key) + (x.key === ck() ? ' <small>（這個對話）</small>' : '') + '<br><small>' + esc(when(x.updated)) + '・' + Math.max(1, Math.round(x.size / 1024)) + ' KB</small></td>' +
          '<td style="white-space:nowrap"><button class="btn sm' + (pick ? ' pri' : '') + '" data-cl="' + i + '">載入</button>' + (pick ? '' : ' <button class="btn sm" data-cd="' + i + '">刪除</button>') + '</td></tr>';
      }).join('') + '</table><p class="small">「載入」會把那份進度接到這個對話。</p>';
      box.onclick = function (e) {
        var t = e.target, i;
        if (t.dataset.cl !== undefined) cloudLoad(it[+t.dataset.cl].key, !!pick);
        else if (t.dataset.cd !== undefined) {
          i = +t.dataset.cd;
          if (!confirm('刪除雲端存檔「' + (it[i].label || it[i].key) + '」？刪除後不能復原。')) return;
          CL.del(it[i].key).then(function (d) { if (!d.ok) return toast(LTCloud.msg(d.err)); if (it[i].key === ck()) CL.setVer(ck(), 0); toast('已刪除雲端存檔'); cloudList(boxId, pick); });
        }
      };
    });
  }
  /* 創角畫面、「這個對話還沒有角色」用：列出這張卡所有雲端存檔，挑一份接到這個對話（換裝置開新對話時用）。back＝返回原本的畫面 */
  function openCloudPick(back) {
    var lock = $('modal').dataset.lock;
    modal('<h3>從雲端載入</h3><div id="cPickBox" class="cloud"></div><div class="nav"><button class="btn" id="cpBack">返回</button></div>');
    $('cpBack').onclick = back;
    CL.load().then(function (c) {
      var box = $('cPickBox'); if (!box) return;
      if (!c) {
        box.innerHTML = '<p class="small">這台裝置還沒有同步碼。在原本的裝置打開 ☰ →「雲端存檔」複製同步碼，貼在這裡。</p>' + codeInput();
        bindCodeInput(function () { openCloudPick(back); });
        return;
      }
      box.innerHTML = '<div id="cPickList"></div>';
      cloudList('cPickList', true);
    });
    if (lock) $('modal').dataset.lock = lock;
  }
  /* ---------- 雲端：自動上傳、衝突、同步碼備份到 LunaTalk 頁面 ---------- */
  var cs = { st: '', t: 0, sig: '', sigKey: '', remote: null, busy: false, msg: '', pre: null }, cloudAutoOn = true;
  if (CL) ST.get('cloud.auto').then(function (v) { if (v === 0) cloudAutoOn = false; });
  /* 同步碼寫進面板儲存，並請載入器另存一份在 LunaTalk 頁面（瀏覽器封鎖面板儲存時，重新整理還找得回來） */
  function setCloud(c) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; return CL.setCode(c).then(function () { post({ t: 'cloud', code: CL.code() }); updCloud(); }); }
  /* 載入器每次通報對話時帶來頁面那份（沒有就是萬界的）：面板沒有就用它；面板有、頁面沒有或不同，就把面板的寫過去 */
  function cloudHost(h) {
    if (!CL || DEMO) return;
    CL.load().then(function (c) {
      var hc = LTCloud.norm(h);
      if (!c && hc) { CL.setCode(hc).then(function () { updCloud(); post({ t: 'cloud', code: hc }); }); return; }
      if (c && hc !== c) post({ t: 'cloud', code: c });
      updCloud();
    });
  }
  function cloudReady() { return !!(CL && CL.code() && conv && curRole && !DEMO && S); }
  function cloudStText() {
    if (!CL || !CL.code()) return '';
    return { '': cloudAutoOn ? '' : '（自動上傳已關閉）', wait: '有新進度，稍後上傳', up: '上傳中…', ok: '已同步', err: '上次上傳失敗：' + cs.msg + '（下次存檔會再試）', conflict: '雲端和這台的進度不一樣，自動上傳暫停（按頂欄雲朵選擇）' }[cs.st] || '';
  }
  function updCloud() {
    var b = $('tCloud'); if (!b) return;
    if (!CL || DEMO || !CL.code()) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = { wait: '☁ …', up: '☁ ↑', ok: '☁ ✓', err: '☁ ✕', conflict: '☁ ⚠' }[cs.st] || '☁';
    b.title = '雲端存檔：' + (cloudStText() || (cloudAutoOn ? '自動上傳已開啟' : '自動上傳已關閉'));
    b.classList.toggle('warn', cs.st === 'conflict' || cs.st === 'err');
    var t = $('cSt'); if (t) t.textContent = cloudStText();
  }
  function cloudMark(st, msg) { cs.st = st; cs.msg = msg || ''; updCloud(); }
  /* 存檔後排一次上傳（10 秒內的多次存檔合併成一次）。now＝馬上 */
  function cloudSoon(now) {
    if (!cloudAutoOn || !cloudReady() || cs.st === 'conflict') return;
    clearTimeout(cs.t);
    if (cs.st !== 'up') cloudMark('wait');
    cs.t = setTimeout(function () { cloudAuto(); }, now ? 50 : (window.LT_CLOUD_DELAY || 10000));   /* LT_CLOUD_DELAY：測試用 */
    if (!now) cloudPrep();
  }
  /* 這台上次和雲端同步時的存檔時間（依卡片、對話記）：重新整理後用來判斷有沒有還沒上傳的進度 */
  function atKey(k, role) { return 'cloud.at.' + (role || curRole || '') + '.' + k; }
  function syncAt(k, role, sa) { if (sa) ST.set(atKey(k, role), sa); }
  /* 先把要上傳的內容準備好（壓縮、版本號）：離開頁面時來不及做，只能直接送。keepalive 有 64KB 上限，太大就準備不附立繪的版本 */
  function cloudPrep() {
    if (!cloudReady()) return;
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    var keep = function (code) {
      CL.ver(k, role).then(function (base) {
        if (S === snap && S.savedAt === sa && k === ck()) cs.pre = { k: k, role: role, label: label, uc: uc, sa: sa, code: code, base: base };
      });
    };
    cs.pre = null;
    zCode(function (code) { if (code.length < 58000) keep(code); else zCode(keep, false, snap); }, true, snap);
  }
  function cloudDone(r, k, role, code, sa) {
    if (r.ok) { CL.setVer(k, r.body.ver, role); syncAt(k, role, sa); if (k === ck()) { cs.sig = code; cs.sigKey = k; cloudMark('ok'); } return; }
    if (k !== ck()) return;
    if (r.err === 'conflict') { cs.remote = r.body.remote; cloudMark('conflict'); return; }
    cloudMark('err', LTCloud.msg(r.err));
  }
  /* 實際上傳。抓住當下的存檔、對話與卡片，換對話途中送出也不會寫錯位置 */
  function cloudAuto(keep) {
    clearTimeout(cs.t); cs.t = 0;
    if (!cloudReady()) return;
    if (cs.busy) { cs.t = setTimeout(function () { cloudAuto(); }, 3000); return; }
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    cs.busy = true; cs.pre = null; cloudMark('up');
    var fin = function () { cs.busy = false; };
    zCode(function (code) {
      if (code === cs.sig && k === cs.sigKey) { fin(); if (k === ck()) cloudMark('ok'); return; }
      CL.ver(k, role).then(function (base) {
        var go = function (b0) { return CL.put(k, { base: b0, label: label, uSeen: uc, data: code }, { role: role, keep: keep }); };
        return go(base).then(function (r) {
          if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);   /* 雲端那份被刪了：當新存檔 */
          return r;
        });
      }).then(function (r) { fin(); cloudDone(r, k, role, code, sa); },
        function () { fin(); if (k === ck()) cloudMark('err', LTCloud.msg('net')); });
    }, true, snap);
  }
  /* 換對話：上一個對話還有沒送的進度就先送，再清狀態 */
  function cloudSwitch() {
    if (cs.t && cs.st === 'wait' && cloudReady()) cloudAuto();
    else clearTimeout(cs.t);
    cs.t = 0; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; cs.pre = null; updCloud();
  }
  /* 讀到本機存檔後：雲端那份的版本和這台上次同步的不同（別的裝置玩過）→ 問要用哪一份 */
  function cloudCheck() {
    if (!CL || DEMO || !conv || !curRole) return;
    CL.load().then(function (c) {
      if (!c || !S) return;
      var k = ck();
      CL.list().then(function (r) {
        if (!r.ok || k !== ck() || !S) return;
        var x = (r.body.items || []).filter(function (i) { return i.key === k; })[0];
        if (!x) { cloudMark(''); if (cloudAutoOn) cloudSoon(true); return; }
        CL.ver(k).then(function (base) {
          if (k !== ck()) return;
          if (x.ver === base) {
            ST.get(atKey(k)).then(function (a) {
              if (k !== ck() || !S) return;
              if (cloudAutoOn && S.savedAt && (a || 0) < S.savedAt) cloudSoon(true); else cloudMark('ok');
            });
            return;
          }
          cs.remote = x; cloudMark('conflict');
          if ($('modal').hidden || !$('modal').dataset.lock) openConflict();   /* 鎖住的視窗（創角等）不打斷 */
        });
      });
    });
  }
  /* 雲端與這台不同時的選擇視窗：抓回雲端那份並排比較，標出較新、進度較多的一份 */
  function openConflict() {
    var rm = cs.remote; if (!rm) return openMenu();
    var k = ck();
    modal('<h3>雲端和這台的進度不一樣</h3><p class="small">讀取雲端那份來比較…</p>');
    CL.get(k).then(function (r) {
      if (k !== ck()) return;
      if (!r.ok) return conflictView(rm, null, null);
      ST.importCodeZ(r.body.data).then(function (cl) { conflictView(rm, r.body, cl && cl.player ? cl : null); }, function () { conflictView(rm, r.body, null); });
    });
  }
  function absT(t) { return t ? ((t.year * 12 + t.month) * 31 + t.day) * 12 + Math.max(0, XX.SHICHEN.indexOf(t.shi)) : 0; }
  function conflictView(rm, body, cl) {
    if ($('modal').hidden) return;   /* 讀取途中玩家關掉了 */
    var me = S, tag = function (on, txt) { return on ? ' <span class="cfTag">' + txt + '</span>' : ''; };
    var tMe = me && me.savedAt || 0, tCl = (cl && cl.savedAt) || (body && body.updated) || rm.updated || 0;
    var newer = tMe && tCl ? (tMe > tCl ? 'me' : tCl > tMe ? 'cl' : '') : '';
    /* 進度：比套用過的 AI 回覆數（tn），同數再比遊戲內時間 */
    var uMe = me && me.tn != null ? me.tn | 0 : -1, uCl = cl && cl.tn != null ? cl.tn | 0 : -1;
    var gMe = me ? absT(me.time) : 0, gCl = cl ? absT(cl.time) : 0;
    var more = uMe >= 0 && uCl >= 0 && uMe !== uCl ? (uMe > uCl ? 'me' : 'cl') : (cl && me && gMe !== gCl ? (gMe > gCl ? 'me' : 'cl') : '');
    var row = function (h, a, b) { return '<tr><th>' + h + '</th><td>' + a + '</td><td>' + b + '</td></tr>'; };
    var nm = function (x) { return x ? esc(x.player.name) + '<br><small>' + esc(E.realmLabel(x)) + '</small>' : '—'; };
    var tbl = '<table class="cfTbl"><tr><th></th><th>☁ 雲端' + tag(newer === 'cl', '較新') + tag(more === 'cl', '進度較多') + '</th><th>💻 這台' + tag(newer === 'me', '較新') + tag(more === 'me', '進度較多') + '</th></tr>' +
      row('角色', nm(cl), nm(me)) +
      row('最後存檔', esc(when(tCl)) + (cl && cl.savedAt ? '' : (tCl ? '<br><small>（上傳時間）</small>' : '')), tMe ? esc(when(tMe)) : '不明') +
      row('遊戲內時間', cl ? esc(E.timeLabel(cl)) : esc(rm.label || '—'), me ? esc(E.timeLabel(me)) : '—') +
      row('玩過的回合', uCl >= 0 ? uCl + ' 回合' : '—', uMe >= 0 ? uMe + ' 回合' : '—') +
      row('地點', cl ? esc(cl.place || '未定') : '—', me ? esc(me.place || '未定') : '—') +
      row('靈石', cl ? esc(cl.stones) : '—', me ? esc(me.stones) : '—') +
      row('傷勢', cl ? esc(cl.hurt || '') : '—', me ? esc(me.hurt || '') : '—') +
      row('紀事', cl ? (cl.log || []).length + ' 條' : '—', me ? (me.log || []).length + ' 條' : '—') + '</table>';
    var hint = newer ? (newer === 'cl' ? '雲端那份比較新（別的裝置後來又玩過）。' : '這台的比較新（雲端那份是比較早上傳的）。') : '分不出哪一份比較新，請看下面的內容決定。';
    if (newer && more && newer !== more) hint += '不過<b>' + (more === 'cl' ? '雲端' : '這台') + '</b>那份玩得比較多，可能是另一份被回溯過，請確認。';
    modal('<h3>雲端和這台的進度不一樣</h3><p>這個對話在別的裝置玩過。' + hint + '</p>' + tbl +
      '<p><button class="btn' + (newer !== 'me' ? ' pri' : '') + '" id="cfCloud">用雲端的進度</button> <button class="btn' + (newer === 'me' ? ' pri' : '') + '" id="cfMine">用這台的進度（覆蓋雲端）</button></p>' +
      '<p><button class="btn sm" id="cfLater">先不要決定</button> <span class="small">不決定的話，這個對話暫停自動上傳。沒選的那份：雲端的不會留下，這台的會備份到「找回先前的角色」。</span></p>');
    var ver = body && body.ver || rm.ver;
    $('cfCloud').onclick = function () { closeModal(); cloudLoad(ck(), true); };
    $('cfMine').onclick = function () { var k = ck(); CL.setVer(k, ver).then(function () { cs.remote = null; cs.st = ''; closeModal(); cloudSoon(true); toast('會用這台的進度覆蓋雲端'); }); };
    $('cfLater').onclick = closeModal;
  }
  /* 離開頁面、切到背景：有排著的上傳就用事先準備好的內容直接送（keepalive） */
  function cloudFlush() {
    if (!(cs.t && cs.st === 'wait')) return;
    var p = cs.pre;
    if (!p || cs.busy || !S || p.sa !== S.savedAt || p.k !== ck() || !cloudReady()) { cloudAuto(true); return; }
    clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.busy = true; cloudMark('up');
    var go = function (b0) { return CL.put(p.k, { base: b0, label: p.label, uSeen: p.uc, data: p.code }, { role: p.role, keep: true }); };
    go(p.base).then(function (r) {
      if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);
      return r;
    }).then(function (r) { cs.busy = false; cloudDone(r, p.k, p.role, p.code, p.sa); },
      function () { cs.busy = false; if (p.k === ck()) cloudMark('err', LTCloud.msg('net')); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') cloudFlush(); });
  window.addEventListener('pagehide', cloudFlush);

  /* ---------- 突破廣播：築基以上的大境界突破，傳給所有正在玩這張卡的人 ---------- */
  /* 送出（預設開、可關）→ 伺服器 lt-save /v1/feed；每 3 分鐘問一次最新消息：頂欄通知、右欄「天下傳聞」、下回合當成坊間傳聞給 AI */
  var FEED_API = 'https://lt-save.chicofy.workers.dev/v1/feed';
  var fd = { share: true, recv: true, last: 0, mine: [], q: [], showing: false, ready: false };
  ST.get('feed.cfg').then(function (c) { if (c) { fd.share = c.share !== false; fd.recv = c.recv !== false; } });
  ST.get('feed.last').then(function (v) { fd.last = v || 0; fd.ready = true; });
  function feedCfg() { ST.set('feed.cfg', { share: fd.share, recv: fd.recv }); }
  function originName(id) { var o = XX.ORIGINS.filter(function (x) { return x.id === id; })[0]; return o ? o.name : ''; }
  function feedPost(lv) {
    if (!fd.share || DEMO || !curRole || !S || lv < 2) return;
    try {
      fetch(FEED_API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: 'xiuxian', role: curRole, name: S.player.name, realm: E.realmLabel(S), origin: S.player.idName || originName(S.player.origin), lv: lv }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j && j.id) fd.mine.push(j.id); }, function () {});
    } catch (e) {}
  }
  function feedLine(x) { return (x.origin ? x.origin + '・' : '') + x.name + '突破' + x.realm; }
  function ago(t) {
    var m = Math.floor((Date.now() - t) / 60000);
    return m < 1 ? '剛剛' : m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.floor(m / 60) + ' 小時前' : Math.floor(m / 1440) + ' 天前';
  }
  var feedT = 0;
  function feedSoon() { clearTimeout(feedT); feedT = setTimeout(feedPoll, 3000); }
  function feedPoll() {
    clearTimeout(feedT); feedT = setTimeout(feedPoll, 180000);
    if (!fd.recv || !fd.ready || DEMO || !curRole || !S || document.visibilityState === 'hidden') return;
    var role = curRole;
    try {
      fetch(FEED_API + '?game=xiuxian&role=' + encodeURIComponent(role)).then(function (r) { return r.json(); }).then(function (j) {
        if (!S || role !== curRole) return;
        var it = (j.items || []).slice().sort(function (a, b) { return a.id - b.id; });
        if (!it.length) return;
        var first = !fd.last, fresh = it.filter(function (x) { return x.id > fd.last && fd.mine.indexOf(x.id) < 0; });
        fd.last = Math.max(fd.last, it[it.length - 1].id); ST.set('feed.last', fd.last);
        var have = (S.world.feed || []).map(function (x) { return x.id; });
        var add = (first ? it : fresh).filter(function (x) { return have.indexOf(x.id) < 0 && fd.mine.indexOf(x.id) < 0; });
        if (!add.length) return;
        S.world.feed = (S.world.feed || []).concat(add.map(function (x) { return { id: x.id, at: x.at, name: x.name, realm: x.realm, origin: x.origin, lv: x.lv }; })).slice(-20);
        if (!first) {
          S.world.rumor = (S.world.rumor || []).concat(fresh.map(function (x) { return '傳聞' + feedLine(x); })).slice(-3);
          fresh.forEach(function (x) { fd.q.push(x); }); feedShow();
        }
        save(); renderFeed(); arm();
      }, function () {});
    } catch (e) {}
  }
  /* 頂端通知：一則一則顯示；元嬰以上用醒目樣式 */
  function feedShow() {
    if (fd.showing || !fd.q.length) return;
    var x = fd.q.shift(), b = $('feedBar'); fd.showing = true;
    b.className = x.lv >= 4 ? 'big' : '';
    b.textContent = (x.lv >= 4 ? '⚡ 天地異象！' : '☄ ') + feedLine(x);
    b.hidden = false;
    setTimeout(function () { b.hidden = true; fd.showing = false; setTimeout(feedShow, 400); }, x.lv >= 4 ? 9000 : 6000);
  }
  function renderFeed() {
    var sec = $('feedSec'); if (!sec) return;
    var it = S && fd.recv ? (S.world.feed || []).slice(-8).reverse() : [];
    sec.hidden = !it.length;
    $('feedList').innerHTML = it.map(function (x) {
      return '<li class="' + (x.lv >= 4 ? 'big' : '') + '">' + (x.lv >= 4 ? '⚡ ' : '☄ ') + esc(feedLine(x)) + ' <small>' + esc(ago(x.at)) + '</small></li>';
    }).join('');
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') feedSoon(); });

  function openNoSave() {
    Promise.all([ST.get('last'), findOld()]).then(function (r) {
      var last = r[0], old = r[1];
      modal('<h3>這個對話還沒有角色</h3><p>這是已經開始的對話，但面板裡沒有它的存檔。</p>' +
        (old ? '<p><button class="btn pri" id="nsOld">找回這個對話之前的角色：' + esc(old.s.player.name) + '（' + esc(E.realmLabel(old.s)) + '）</button></p>' : '') +
        (last ? '<p><button class="btn' + (old ? '' : ' pri') + '" id="nsLast">沿用最近的角色：' + esc(last.name) + '</button></p>' : '') +
        (CL && !DEMO ? '<p id="nsCloud"><button class="btn" id="nsCl">從雲端載入…</button></p>' : '') +
        '<p><button class="btn" id="nsImp">匯入存檔碼</button> <button class="btn" id="nsNew">重新創角</button></p>');
      /* 換裝置：有同步碼就先查雲端有沒有這個對話的進度，有就直接給按鈕；其他情況開清單（沒有同步碼時在那裡輸入） */
      if ($('nsCl')) {
        $('nsCl').onclick = function () { openCloudPick(openNoSave); };
        CL.load().then(function (c) {
          if (!c) return;
          CL.list().then(function (r) {
            var p2 = $('nsCloud'); if (!p2 || !r.ok) return;
            var it = r.body.items || [], x = it.filter(function (i) { return i.key === ck(); })[0];
            if (x) { p2.innerHTML = '<button class="btn pri" id="nsCl">從雲端載入：' + esc(x.label || '這個對話') + '（' + esc(when(x.updated)) + '）</button>'; $('nsCl').onclick = function () { cloudLoad(ck()); }; }
            else if (it.length) $('nsCl').textContent = '從雲端載入…（' + it.length + ' 份）';
          });
        });
      }
      if (last) $('nsLast').onclick = function () {
        ST.get('conv:' + last.conv).then(function (s) { if (!s) return toast('找不到最近的存檔'); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); save(); render(); closeModal(); toast('已沿用：' + s.player.name); });
      };
      if (old) $('nsOld').onclick = function () {
        var s = E.migrate(old.s); s.conv = conv; s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); save(); render(); closeModal(); toast('已找回：' + s.player.name);
      };
      $('nsImp').onclick = openMenu;
      $('nsNew').onclick = openCreate;
    });
  }

  /* ---------- 創角 ---------- */
  var cc = null;
  function openCreate() {
    cc = { mode: 'quick', step: 0, origin: '', name: '', gender: '男', root: E.rollRoot(), rolls: 3, body: randBody(), form: '狐', look: '', outfit: '' };
    cc.a = advNew(); cc.rels = [];
    $('modal').dataset.lock = '1';
    drawCreate();
  }
  var STEPS = ['出身', '名字', '資質', '外表', '確認'];
  /* 快速創角的體質隨機抽：無 40%，其餘平分 */
  function randBody() {
    var bs = XX.BODIES.filter(function (b) { return b.name !== '無'; });
    return Math.random() < 0.4 || !bs.length ? '無' : bs[Math.floor(Math.random() * bs.length)].name;
  }
  /* 創角畫面的小工具列（同三國）：切換 AI 模型、回聊天。創角時面板蓋住頂欄，所以在這裡另放一份 */
  function ccTools() {
    var m = window.LTModelUI && !DEMO ? '<button class="btn sm" data-a="model" id="ccModel" type="button" title="切換這張卡用的 AI 模型">🤖 ' + esc(LTModelUI.current() || '選擇模型') + '</button>' : '';
    return '<div class="cctools">' + m + '<button class="btn sm" data-a="min" type="button" title="收起面板，回到 LunaTalk 的聊天畫面">回聊天</button></div>';
  }
  function ccModelTxt() { var b = $('ccModel'); if (b && window.LTModelUI) b.textContent = '🤖 ' + (LTModelUI.current() || '選擇模型'); }
  function drawCreate() {
    var h = '<div class="cc"><h3>踏上仙途</h3>' + ccTools() + '<div class="steps">' + STEPS.map(function (s, i) { return i === cc.step ? '<b>' + s + '</b>' : s; }).join(' ・ ') + '</div>';
    if (cc.step === 0) {
      h += '<div class="cards">' + XX.ORIGINS.map(function (o) {
        return '<div class="card' + (cc.origin === o.id ? ' on' : '') + '" data-org="' + o.id + '"><span class="ic">' + o.icon + '</span><b>' + o.name + '</b><small>' + o.pitch + '</small><div class="hk">開局：' + o.hook + '</div></div>';
      }).join('') + '<div class="card adv" data-adv="1"><span class="ic">⚙</span><b>進階創角</b><small>自選身分、勢力、地位、師父與開局事件，用點數換資質。</small><div class="hk">點數制，可用代價換點</div></div></div>';
    } else if (cc.step === 1) {
      h += '<div class="fld"><label>名字</label><input id="ccName" maxlength="8" value="' + esc(cc.name) + '" placeholder="二到四個字"></div>' +
        '<div class="fld"><label>性別</label><div class="chips">' + ['男', '女'].map(function (g) { return '<button data-g="' + g + '"' + (cc.gender === g ? ' class="on"' : '') + '>' + g + '</button>'; }).join('') + '</div></div>';
    } else if (cc.step === 2) {
      var o = org();
      if (o.race === '妖') h += '<div class="fld"><label>本相</label><div class="chips">' + XX.BEAST_FORMS.map(function (f) { return '<button data-f="' + f + '"' + (cc.form === f ? ' class="on"' : '') + '>' + f + '</button>'; }).join('') + '</div></div>';
      var g = XX.ROOT_GRADES.filter(function (x) { return x.g === cc.root.grade; })[0];
      h += '<div class="fld"><label>' + (o.race === '妖' ? '血脈' : '靈根') + '（測靈石的結果）</label><div class="rootbox"><div class="big">' + cc.root.type + '・' + cc.root.grade + '品</div><small>' + g.desc + '</small></div>' +
        '<p style="text-align:center"><button class="btn" id="ccRoll"' + (cc.rolls ? '' : ' disabled') + '>再測一次（剩 ' + cc.rolls + ' 次）</button></p></div>';
      if (o.realm === 0) h += '<p class="small">凡人還沒踏入練氣，靈根要等遇到仙緣才派得上用場。</p>';
      var bd = XX.BODIES.filter(function (b) { return b.name === cc.body; })[0];
      h += '<div class="fld"><label>體質（天生，隨機抽出）</label><div class="rootbox"><div class="big">' + cc.body + '</div><small>' + (bd ? bd.desc : '') + '</small></div>' +
        '<p class="small">想自己挑體質，請回第一步選「進階創角」。</p></div>';
    } else if (cc.step === 3) {
      h += '<div class="fld"><label>外表（一句話）</label><input id="ccLook" maxlength="40" value="' + esc(cc.look) + '" placeholder="例如：清瘦，眉間有一道淺疤"></div>' +
        '<div class="fld"><label>服裝（一句話）</label><input id="ccOutfit" maxlength="40" value="' + esc(cc.outfit) + '" placeholder="例如：洗到發白的青布長衫"></div>' +
        '<p class="small">開局後會依外表與服裝自動畫出你的立繪。</p>' + ageHtml() + relsHtml();
    } else {
      var o2 = org();
      h += '<table><tr><th>出身</th><td>' + o2.name + '</td></tr><tr><th>名字</th><td>' + esc(cc.name) + '（' + cc.gender + '，' + ageInfo().val + '歲）</td></tr>' +
        '<tr><th>' + (o2.race === '妖' ? '本相／血脈' : '靈根') + '</th><td>' + (o2.race === '妖' ? cc.form + '／' : '') + cc.root.type + '・' + cc.root.grade + '品</td></tr>' +
        '<tr><th>體質</th><td>' + cc.body + '</td></tr><tr><th>外表</th><td>' + esc(cc.look || '—') + '；' + esc(cc.outfit || '—') + '</td></tr>' +
        relsRow() + '<tr><th>開局</th><td>' + o2.hook + '</td></tr></table>';
    }
    if (cc.step === 0 && CL && !DEMO) h += '<p class="small" style="text-align:center">在別的裝置玩過、想接著玩？<button class="btn sm" id="ccCloud">從雲端載入</button></p>';
    h += '<div class="nav"><button class="btn" id="ccBack"' + (cc.step ? '' : ' disabled') + '>上一步</button>' +
      '<button class="btn pri" id="ccNext">' + (cc.step === 4 ? '開始' : '下一步') + '</button></div></div>';
    modal(h);
    bindCreate();
  }
  function org() { return XX.ORIGINS.filter(function (x) { return x.id === cc.origin; })[0] || XX.ORIGINS[0]; }
  function bindCreate() {
    var body = $('mBody');
    body.onclick = function (e) {
      if (e.target.closest('[data-adv]')) { cc.mode = 'adv'; cc.step = 0; drawAdv(); return; }
      var c = e.target.closest('[data-org]'); if (c) { if (cc.origin !== c.dataset.org) cc.age = null; cc.origin = c.dataset.org; drawCreate(); return; }
      var g = e.target.closest('[data-g]'); if (g) { keep(); cc.gender = g.dataset.g; drawCreate(); return; }
      var f = e.target.closest('[data-f]'); if (f) { keep(); cc.form = f.dataset.f; drawCreate(); return; }
    };
    bindRels(drawCreate, keep);
    var roll = $('ccRoll'); if (roll) roll.onclick = function () { if (cc.rolls > 0) { keep(); cc.rolls--; cc.root = E.rollRoot(); drawCreate(); } };
    $('ccBack').onclick = function () { keep(); cc.step--; drawCreate(); };
    var ccl = $('ccCloud'); if (ccl) ccl.onclick = function () { openCloudPick(drawCreate); };
    $('ccNext').onclick = function () {
      keep();
      if (cc.step === 0 && !cc.origin) return toast('請選擇出身');
      if (cc.step === 1 && !cc.name.trim()) return toast('請輸入名字');
      if (cc.step === 3) { var ae = ageCheck(); if (ae) return toast(ae); var re = relsCheck([]); if (re) return toast(re); }
      if (cc.step < 4) { cc.step++; drawCreate(); return; }
      finishCreate();
    };
  }
  /* ---------- 開局親友（快速與進階創角共用，最多 4 人）---------- */
  var REL_MAX = 4;
  function relsHtml() {
    var ties = Object.keys(XX.TIES);
    return '<div class="fld rels"><label>親友（選填，最多 ' + REL_MAX + ' 人）</label>' +
      cc.rels.map(function (r, i) {
        return '<div class="relrow"><input class="rN" maxlength="8" placeholder="名字" value="' + esc(r.name) + '">' +
          '<select class="rT">' + ties.map(function (t) { return '<option' + (r.tie === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
          '<input class="rD" maxlength="30" placeholder="一句說明（選填），例如：嚴厲，對我期望很高" value="' + esc(r.note) + '">' +
          '<button class="btn sm" data-reldel="' + i + '" title="移除">✕</button></div>';
      }).join('') +
      (cc.rels.length < REL_MAX ? '<button class="btn sm" id="relAdd">＋新增親友</button>' : '') +
      '<p class="small">父母、手足、青梅竹馬等開局就認識的人。面板會依身分給初始好感；關係不好的話寫在說明裡，AI 會照著調整。</p></div>';
  }
  function keepRels() {
    var rows = document.querySelectorAll('#mBody .relrow');
    if (!rows.length && !document.getElementById('relAdd')) return;
    cc.rels = Array.prototype.map.call(rows, function (r) {
      return { name: r.querySelector('.rN').value.replace(/[\s【】「」]/g, '').slice(0, 8), tie: r.querySelector('.rT').value, note: r.querySelector('.rD').value.trim().slice(0, 30) };
    });
  }
  function bindRels(redraw, keeper) {
    var add = $('relAdd'); if (add) add.onclick = function () { keeper(); if (cc.rels.length < REL_MAX) cc.rels.push({ name: '', tie: '父親', note: '' }); redraw(); };
    Array.prototype.forEach.call(document.querySelectorAll('#mBody [data-reldel]'), function (b) {
      b.onclick = function () { keeper(); cc.rels.splice(+b.dataset.reldel, 1); redraw(); };
    });
  }
  /* 檢查親友：空列略過；名字不能重複、不能跟自己或師父同名。回傳錯誤訊息或空字串 */
  function relsCheck(extra) {
    var seen = {}, out = [], err = '';
    cc.rels.forEach(function (r) {
      if (!r.name) { if (r.note) err = err || '親友請填名字'; return; }
      if (r.name === cc.name.trim() || (extra && extra.indexOf(r.name) >= 0)) err = err || '親友「' + r.name + '」跟其他人同名';
      else if (seen[r.name]) err = err || '親友「' + r.name + '」重複了';
      seen[r.name] = 1; out.push(r);
    });
    if (!err) cc.rels = out;
    return err;
  }
  function relsTxt() {
    if (!cc.rels.length) return '';
    return '\n親友：' + cc.rels.map(function (r) { return r.tie + r.name + (r.note ? '（' + r.note + '）' : ''); }).join('、') +
      '。這些人物已在面板建檔，第一次出場時用 npc 事件補上 who、realm、where、plan、look；說明裡寫到關係不好的，用 favor 事件調整好感。';
  }
  function relsRow() {
    return cc.rels.length ? '<tr><th>親友</th><td>' + cc.rels.map(function (r) { return esc(r.tie + '・' + r.name); }).join('、') + '</td></tr>' : '';
  }

  /* ---------- 開局年齡：預設照出身，玩家可改（下限 14，境界高的下限跟著提高；上限＝壽元大限－10） ---------- */
  function ageInfo() {
    var realm, stage, def, ill = false;
    if (cc.mode === 'adv' && cc.a && aId()) {
      var id = aId(), stg = XX.ADV.STAGES[cc.a.stage];
      realm = id.mortal ? 0 : 1; stage = id.mortal ? 0 : stg[0]; def = id.age + (id.mortal ? 0 : stg[3]); ill = !!cc.a.ill;
    } else { var o = org(); realm = o.realm; stage = o.stage || 0; def = o.age; }
    var min = realm === 0 ? 14 : stage >= 6 ? 16 : stage >= 4 ? 15 : 14;
    var max = XX.REALMS[realm].life - 10 - (ill ? 20 : 0);
    return { def: def, min: min, max: max, val: cc.age || def };
  }
  function ageHtml() {
    var g = ageInfo();
    return '<div class="fld"><label>年齡（' + g.min + '～' + g.max + ' 歲）</label><input id="ccAge" type="number" inputmode="numeric" min="' + g.min + '" max="' + g.max + '" value="' + g.val + '" style="width:90px">' +
      '<p class="small">年紀越大，剩下的壽元越少（目前壽元大限 ' + (g.max + 10) + ' 歲）；其他數值不受影響。</p></div>';
  }
  function ageCheck() {
    var g = ageInfo(), v = cc.age || g.def;
    if (!(v >= g.min && v <= g.max)) return '年齡請填 ' + g.min + '～' + g.max + ' 歲';
    return '';
  }

  function keep() {
    keepRels();
    var ag = $('ccAge'); if (ag) { var v = parseInt(ag.value, 10), g = ageInfo(); cc.age = isNaN(v) || v === g.def ? null : v; }
    var n = $('ccName'); if (n) cc.name = n.value.trim();
    var b = $('ccBody'); if (b) cc.body = b.value;
    var l = $('ccLook'); if (l) cc.look = l.value.trim();
    var o = $('ccOutfit'); if (o) cc.outfit = o.value.trim();
  }
  function finishCreate() {
    var o = org();
    var age = ageInfo().val;
    S = E.create({ origin: cc.origin, name: cc.name, gender: cc.gender, root: cc.root, body: cc.body, form: cc.form, look: cc.look, outfit: cc.outfit, rels: cc.rels, age: age }, conv); S.uSeen = 0; RW.clear();
    S.runSig = curRun;
    delete $('modal').dataset.lock; closeModal();
    save(); render();
    var t = '【開局】我叫' + cc.name + '，' + cc.gender + '，' + age + '歲，出身：' + o.name + '。' +
      (o.race === '妖' ? '本相是' + cc.form + '，' : '') + '靈根' + cc.root.type + '（' + cc.root.grade + '品），體質：' + cc.body + '。' +
      (cc.look ? '外表：' + cc.look + '。' : '') + (cc.outfit ? '穿著：' + cc.outfit + '。' : '') +
      relsTxt() + '\n請從這個開局寫起：' + o.hook +
      '\n（隨身物品' + (o.arts && o.arts.length ? '與功法' : '') + '已在面板上，不要再給一次；本回合 xxs 必須包含 me 事件，用英文寫我的外貌與穿著。）';
    post({ t: 'fill', text: t, send: true, keep: true });
  }

  /* ---------- 進階創角（資料在 js/data/adv.js）---------- */
  /* 身分 → 勢力（衝突自動轉潛伏）→ 地位 → 師父 → 代價 → 開局事件 → 資質 → 名字外表 → 確認；點數 10，代價最多再加 4 */
  var ADV_STEPS = ['身分', '勢力', '地位', '師父', '代價', '開局', '資質', '名字外表', '確認'];
  function advNew() {
    return { id: '', fac: '', rank: -1, mentor: -1, mname: '', fam: '', enemy: '', useEnemy: false, hurt: false, debt: '', ill: false,
      ev: 0, evText: '', stage: 0, rer: 0, pick: false, pg: '上', pt: [], body: '無', spt: 0, gear: -1, gtype: 0 };
  }
  function aId() { var a = cc.a; return XX.ADV.IDS.filter(function (x) { return x.id === a.id; })[0]; }
  function aFac() { return XX.ADV.F[cc.a.fac]; }
  function aCovert() { var i = aId(); return !!(i && cc.a.fac && i.covert.indexOf(cc.a.fac) >= 0); }
  function aRanks() { var f = aFac(); return f ? f.ranks : []; }
  function aRankIx() { var r = aRanks(); if (!r.length) return -1; if (cc.a.rank < 0 || cc.a.rank >= r.length) { var z = 0; r.forEach(function (x, i) { if (x[1] === 0 && !z) z = i + 1; }); cc.a.rank = z ? z - 1 : 0; } return cc.a.rank; }
  function aMentors() {
    var f = aFac(); if (!f) return [];
    if (f.custom) return [{ name: cc.a.mname || '（自己取名）', realm: '築基中期', who: (cc.a.fam || '家族') + '的族中長輩', cost: 2, custom: true }];
    return f.mentors;
  }
  function aGain() { var a = cc.a; return Math.min(XX.ADV.GAIN_MAX, (a.useEnemy && a.enemy ? 2 : 0) + (a.hurt ? 1 : 0) + (a.debt ? 1 : 0) + (a.ill ? 1 : 0)); }
  function aSpend() {
    var a = cc.a, r = aRanks(), ri = aRankIx(), ms = aMentors(), id = aId();
    var n = (ri >= 0 ? r[ri][1] : 0) + (a.mentor >= 0 && ms[a.mentor] ? ms[a.mentor].cost : 0);
    if (!(id && id.mortal)) n += XX.ADV.STAGES[a.stage][1];
    n += a.rer + (a.pick ? XX.ADV.ROOT_PICK[a.pg] : 0) + (a.body !== '無' ? 3 : 0) + a.spt + (a.gear >= 0 ? XX.ADV.GEAR_GRADE[a.gear][1] : 0);
    return n;
  }
  function aLeft() { return XX.ADV.BASE + aGain() - aSpend(); }
  function aRoot() {
    var a = cc.a;
    if (!a.pick) return cc.root;
    var t = a.pt.slice(0, a.pg === '上' ? 2 : 1);
    return { type: t.join('') || '？', grade: a.pg };
  }
  function aRootOk() { var a = cc.a; return !a.pick || a.pt.length === (a.pg === '上' ? 2 : 1); }
  function chip(attr, val, on, label) { return '<button data-' + attr + '="' + esc(String(val)) + '"' + (on ? ' class="on"' : '') + '>' + label + '</button>'; }
  function ptsTxt(n) { return n > 0 ? '−' + n + ' 點' : n < 0 ? '+' + (-n) + ' 點' : '0 點'; }
  function drawAdv() {
    var a = cc.a, id = aId(), f = aFac(), st = cc.step, left = aLeft();
    var h = '<div class="cc adv"><h3>踏上仙途・進階創角</h3>' + ccTools() + '<div class="steps">' + ADV_STEPS.map(function (s, i) { return i === st ? '<b>' + s + '</b>' : s; }).join(' ・ ') + '</div>' +
      '<p class="advpts' + (left < 0 ? ' bad' : '') + '">剩餘點數 <b>' + left + '</b>（基本 ' + XX.ADV.BASE + '，代價 +' + aGain() + '，已花 ' + aSpend() + '）</p>';
    if (st === 0) {
      h += '<div class="cards">' + XX.ADV.IDS.map(function (x) {
        return '<div class="card' + (a.id === x.id ? ' on' : '') + '" data-aid="' + x.id + '"><span class="ic">' + x.icon + '</span><b>' + x.name + '</b><small>' + x.pitch + '</small></div>';
      }).join('') + '</div>';
    } else if (st === 1) {
      var IN = XX.ADV.INTRO || {};
      h += '<div class="fld"><label>勢力</label><div class="chips col facs">' + id.facs.map(function (n) {
        var x = IN[n]; return chip('afac', n, a.fac === n, '<b>' + esc(n) + '</b>' + (x ? '<span class="stc">' + esc(x[0]) + '</span><small>' + esc(x[1]) + '</small>' : ''));
      }).join('') + '</div></div>';
      if (id.covert.length) h += '<div class="fld"><label>潛伏（選了自動轉為「' + id.covertName + '」，身分被識破就有殺身之禍）</label><div class="chips">' +
        id.covert.map(function (n) { return chip('afac', n, a.fac === n, '🎭 ' + n); }).join('') + '</div></div>';
      if (f && f.custom) h += '<div class="fld"><label>家族名稱</label><input id="aFam" maxlength="8" value="' + esc(a.fam) + '" placeholder="例如：雲氏、衛家"></div>';
      if (f && aCovert() && IN[a.fac]) h += '<p class="small"><b>' + esc(a.fac) + '</b>（' + esc(IN[a.fac][0]) + '）：' + esc(IN[a.fac][1]) + '</p>';
      if (f && f.stance && f.place) h += '<p class="small">所在地：' + esc(f.place) + (aCovert() ? '。你以' + id.name + '的身分潛伏其中。' : '') + '</p>';
    } else if (st === 2) {
      var r = aRanks(), ri = aRankIx();
      h += r.length ? '<div class="fld"><label>地位</label><div class="chips">' + r.map(function (x, i) { return chip('arank', i, ri === i, x[0] + ' <small>' + ptsTxt(x[1]) + '</small>'); }).join('') + '</div></div>'
        : '<p>這個身分沒有地位之分，直接下一步。</p>';
    } else if (st === 3) {
      var ms = aMentors();
      h += '<div class="fld"><label>師父（首腦不開放當師父）</label><div class="chips col">' + chip('amen', -1, a.mentor < 0, '不拜師 <small>0 點</small>') +
        ms.map(function (x, i) { return chip('amen', i, a.mentor === i, esc(x.name) + '｜' + x.realm + '｜' + esc(x.who) + ' <small>' + ptsTxt(x.cost) + '</small>'); }).join('') + '</div></div>';
      if (f && f.custom && a.mentor === 0) h += '<div class="fld"><label>長輩的名字</label><input id="aMname" maxlength="8" value="' + esc(a.mname) + '"></div>';
      if (!ms.length) h += '<p class="small">這個身分沒有可拜的師父，可以在劇情裡自己找。</p>';
    } else if (st === 4) {
      h += '<p class="small">代價可以換點數，最多加 ' + XX.ADV.GAIN_MAX + ' 點。</p>' +
        '<label class="ck"><input type="checkbox" id="aEn"' + (a.useEnemy ? ' checked' : '') + '> 仇家追殺 <small>+2 點</small>：</label> <input id="aEnemy" list="aEnList" maxlength="12" value="' + esc(a.enemy) + '" placeholder="勢力或人物"><datalist id="aEnList">' +
        Object.keys(XX.ADV.F).filter(function (n) { return XX.ADV.F[n].type !== 'none' && !XX.ADV.F[n].custom; }).concat(['青狼幫', '獵妖師', '仙盟']).map(function (n) { return '<option value="' + n + '">'; }).join('') + '</datalist><br>' +
        '<label class="ck"><input type="checkbox" id="aHurt"' + (a.hurt ? ' checked' : '') + '> 開局帶傷 <small>+1 點</small>（開局重傷）</label><br>' +
        '<label class="ck">欠債 <small>+1 點</small>：</label> <span class="chips inl">' + chip('adebt', '', !a.debt, '不欠') + chip('adebt', '上官家', a.debt === '上官家', '上官家') + chip('adebt', '沙海商盟', a.debt === '沙海商盟', '沙海商盟') + '</span><br>' +
        '<label class="ck"><input type="checkbox" id="aIll"' + (a.ill ? ' checked' : '') + '> 舊疾 <small>+1 點</small>（壽元大限少 20 年）</label>';
    } else if (st === 5) {
      var evs = f ? f.events : [];
      if (aCovert()) h += '<p class="small">你以' + id.name + '的身分潛伏在' + esc(a.fac) + '（' + id.covertName + '）。</p>';
      h += '<div class="fld"><label>開局事件</label><div class="chips col">' + evs.map(function (e, i) { return chip('aev', i, a.ev === i, esc(e)); }).join('') + chip('aev', 'c', a.ev === 'c', '自己寫一句') + '</div></div>';
      if (a.ev === 'c') h += '<div class="fld"><textarea id="aEvText" maxlength="150" rows="3" style="width:100%;box-sizing:border-box;resize:vertical" placeholder="最多 150 字。例如：師父閉關前把一封信交給我，要我十年後才拆">' + esc(a.evText) + '</textarea></div>';
    } else if (st === 6) {
      if (id.race === '妖') h += '<div class="fld"><label>本相</label><div class="chips">' + XX.BEAST_FORMS.map(function (x) { return chip('f', x, cc.form === x, x); }).join('') + '</div></div>';
      var rt = aRoot(), g = XX.ROOT_GRADES.filter(function (x) { return x.g === rt.grade; })[0];
      h += '<div class="fld"><label>' + (id.race === '妖' ? '血脈' : '靈根') + '</label><div class="rootbox"><div class="big">' + rt.type + '・' + rt.grade + '品</div><small>' + (g ? g.desc : '') + '</small></div>' +
        '<p style="text-align:center">' + (a.pick ? '<button class="btn sm" id="aRand">改回測靈石</button>' :
          '<button class="btn sm" id="aRoll"' + (a.rer < 2 ? '' : ' disabled') + '>再測一次（−1 點，剩 ' + (2 - a.rer) + ' 次）</button> <button class="btn sm" id="aPick">直接指定品級</button>') + '</p>';
      if (a.pick) {
        h += '<div class="chips">' + ['上', '異', '天'].map(function (x) { return chip('apg', x, a.pg === x, x + '品 <small>' + ptsTxt(XX.ADV.ROOT_PICK[x]) + '</small>'); }).join('') + '</div>' +
          '<p class="small">選屬性（' + (a.pg === '上' ? '兩種' : '一種') + '）：</p><div class="chips">' + (a.pg === '異' ? ['雷', '冰', '風'] : ['金', '木', '水', '火', '土']).map(function (x) { return chip('apt', x, a.pt.indexOf(x) >= 0, x); }).join('') + '</div>';
      }
      h += '</div><div class="fld"><label>體質（指定一種 −3 點）</label><select id="aBody">' + XX.BODIES.map(function (b) { return '<option' + (a.body === b.name ? ' selected' : '') + ' value="' + b.name + '">' + b.name + '｜' + b.desc + '</option>'; }).join('') + '</select></div>';
      if (!id.mortal) h += '<div class="fld"><label>起始境界</label><div class="chips">' + XX.ADV.STAGES.map(function (x, i) { return chip('astage', i, a.stage === i, x[2] + ' <small>' + ptsTxt(x[1]) + '</small>'); }).join('') + '</div></div>';
      else h += '<p class="small">凡人還沒踏入練氣，靈根要等遇到仙緣才派得上用場。</p>';
      h += '<div class="fld"><label>起始靈石（每點 ' + XX.ADV.STONE_PT + ' 下品，最多 ' + XX.ADV.STONE_MAX + ' 點）</label><div class="chips">' +
        [0, 1, 2, 3, 4, 5, 6].map(function (n) { return chip('aspt', n, a.spt === n, (id.stones + n * XX.ADV.STONE_PT) + ''); }).join('') + '</div></div>' +
        '<div class="fld"><label>起始法器</label><div class="chips">' + chip('agear', -1, a.gear < 0, '不要') +
        XX.ADV.GEAR_GRADE.map(function (x, i) { return chip('agear', i, a.gear === i, '一階' + x[0] + ' <small>' + ptsTxt(x[1]) + '</small>'); }).join('') + '</div>' +
        (a.gear >= 0 ? '<div class="chips" style="margin-top:6px">' + XX.ADV.GEAR.map(function (x, i) { return chip('agt', i, a.gtype === i, x[0]); }).join('') + '</div>' : '') + '</div>';
    } else if (st === 7) {
      h += '<div class="fld"><label>名字</label><input id="ccName" maxlength="8" value="' + esc(cc.name) + '" placeholder="二到四個字"></div>' +
        '<div class="fld"><label>性別</label><div class="chips">' + ['男', '女'].map(function (x) { return chip('g', x, cc.gender === x, x); }).join('') + '</div></div>' +
        '<div class="fld"><label>外表（一句話）</label><input id="ccLook" maxlength="40" value="' + esc(cc.look) + '" placeholder="例如：清瘦，眉間有一道淺疤"></div>' +
        '<div class="fld"><label>服裝（一句話）</label><input id="ccOutfit" maxlength="40" value="' + esc(cc.outfit) + '" placeholder="例如：洗到發白的青布長衫"></div>' + ageHtml() + relsHtml();
    } else {
      var A = advBuild(), rt2 = aRoot();
      h += '<table><tr><th>身分</th><td>' + esc(A.title) + '</td></tr><tr><th>名字</th><td>' + esc(cc.name) + '（' + cc.gender + '，' + A.age + '歲）</td></tr>' +
        '<tr><th>師父</th><td>' + (A.mentor ? esc(A.mentor.name + '（' + A.mentor.realm + '）') : '無') + '</td></tr>' +
        '<tr><th>代價</th><td>' + (A.costTxt.join('、') || '無') + '</td></tr>' +
        '<tr><th>' + (A.race === '妖' ? '本相／血脈' : '靈根') + '</th><td>' + (A.race === '妖' ? cc.form + '／' : '') + rt2.type + '・' + rt2.grade + '品</td></tr>' +
        '<tr><th>體質</th><td>' + a.body + '</td></tr><tr><th>境界</th><td>' + (A.mortal ? '凡人' : XX.ADV.STAGES[a.stage][2]) + '・靈石 ' + A.stones + '</td></tr>' +
        '<tr><th>功法</th><td>' + (A.arts.map(function (x) { return esc(x[0]) + '（' + x[1] + '階' + x[2] + '）'; }).join('、') || '無') + '</td></tr>' +
        '<tr><th>物品</th><td>' + (A.items.map(function (x) { return esc(x[0]); }).join('、') || '無') + '</td></tr>' +
        relsRow() + '<tr><th>開局</th><td>' + esc(A.event) + '</td></tr></table>' + (left < 0 ? '<p class="advpts bad">點數不夠，請回前面調整。</p>' : '');
    }
    h += '<div class="nav"><button class="btn" id="ccBack">上一步</button><button class="btn pri" id="ccNext">' + (st === 8 ? '開始' : '下一步') + '</button></div></div>';
    modal(h);
    bindAdv();
  }
  function advKeep() {
    var a = cc.a, v;
    if ((v = $('aFam'))) a.fam = v.value.trim().slice(0, 8);
    if ((v = $('aMname'))) a.mname = v.value.trim().slice(0, 8);
    if ((v = $('aEn'))) { a.useEnemy = v.checked; a.enemy = $('aEnemy').value.trim().slice(0, 12); }
    if ((v = $('aHurt'))) a.hurt = v.checked;
    if ((v = $('aIll'))) a.ill = v.checked;
    if ((v = $('aEvText'))) a.evText = v.value.trim().slice(0, 150);
    if ((v = $('aBody'))) a.body = v.value;
    keep();
  }
  function bindAdv() {
    var a = cc.a;
    $('mBody').onclick = function (e) {
      var t = e.target.closest('[data-aid],[data-afac],[data-arank],[data-amen],[data-adebt],[data-aev],[data-apg],[data-apt],[data-astage],[data-aspt],[data-agear],[data-agt],[data-g],[data-f]');
      if (!t) return;
      advKeep();
      var d = t.dataset;
      if (d.aid !== undefined) { if (a.id !== d.aid) { a.id = d.aid; a.fac = ''; a.rank = -1; a.mentor = -1; a.ev = 0; cc.age = null; } }
      else if (d.afac !== undefined) { if (a.fac !== d.afac) { a.fac = d.afac; a.rank = -1; a.mentor = -1; a.ev = 0; } }
      else if (d.arank !== undefined) a.rank = +d.arank;
      else if (d.amen !== undefined) a.mentor = +d.amen;
      else if (d.adebt !== undefined) a.debt = d.adebt;
      else if (d.aev !== undefined) a.ev = d.aev === 'c' ? 'c' : +d.aev;
      else if (d.apg !== undefined) { a.pg = d.apg; a.pt = []; }
      else if (d.apt !== undefined) {
        var i = a.pt.indexOf(d.apt), mx = a.pg === '上' ? 2 : 1;
        if (i >= 0) a.pt.splice(i, 1); else { a.pt.push(d.apt); if (a.pt.length > mx) a.pt.shift(); }
      }
      else if (d.astage !== undefined) a.stage = +d.astage;
      else if (d.aspt !== undefined) a.spt = +d.aspt;
      else if (d.agear !== undefined) a.gear = +d.agear;
      else if (d.agt !== undefined) a.gtype = +d.agt;
      else if (d.g !== undefined) cc.gender = d.g;
      else if (d.f !== undefined) cc.form = d.f;
      drawAdv();
    };
    var x;
    bindRels(drawAdv, advKeep);
    if ((x = $('aBody'))) x.onchange = function () { advKeep(); drawAdv(); };
    ['aEn', 'aHurt', 'aIll'].forEach(function (k) { var el = $(k); if (el) el.onchange = function () { advKeep(); drawAdv(); }; });
    if ((x = $('aRoll'))) x.onclick = function () { advKeep(); if (a.rer < 2) { a.rer++; cc.root = E.rollRoot(); drawAdv(); } };
    if ((x = $('aPick'))) x.onclick = function () { advKeep(); a.pick = true; a.pt = []; drawAdv(); };
    if ((x = $('aRand'))) x.onclick = function () { advKeep(); a.pick = false; drawAdv(); };
    $('ccBack').onclick = function () {
      advKeep();
      if (cc.step === 0) { cc.mode = 'quick'; cc.step = 0; drawCreate(); return; }
      cc.step--; drawAdv();
    };
    $('ccNext').onclick = function () {
      advKeep();
      var f = aFac();
      if (cc.step === 0 && !a.id) return toast('請選擇身分');
      if (cc.step === 1 && !a.fac) return toast('請選擇勢力');
      if (cc.step === 1 && f && f.custom && !a.fam) return toast('請輸入家族名稱');
      if (cc.step === 3 && f && f.custom && a.mentor === 0 && !a.mname) return toast('請替長輩取個名字');
      if (cc.step === 4 && a.useEnemy && !a.enemy) return toast('請填寫仇家是誰');
      if (cc.step === 5 && a.ev === 'c' && !a.evText) return toast('請寫下開局事件');
      if (cc.step === 6 && !aRootOk()) return toast('請選好靈根屬性');
      if (cc.step === 7 && !cc.name.trim()) return toast('請輸入名字');
      if (cc.step === 7) { var ae = ageCheck(); if (ae) return toast(ae); }
      if (cc.step === 7) { var am = advBuild().mentor, re = relsCheck(am ? [am.name] : []); if (re) return toast(re); }
      if (cc.step < 8) { cc.step++; drawAdv(); return; }
      if (aLeft() < 0) return toast('點數不夠，請回前面調整');
      finishAdv();
    };
  }
  /* 把選項整理成開局資料 */
  function advBuild() {
    var a = cc.a, id = aId(), f = aFac(), cov = aCovert(), r = aRanks(), ri = aRankIx(), ms = aMentors();
    var facLabel = f && f.custom ? (a.fam || '自訂家族') : a.fac;
    var rank = ri >= 0 ? r[ri][0] : '';
    var title = f && f.type === 'none' ? (id.id === 'mortal' ? '凡人' : id.name) : facLabel + rank;
    if (cov) title = id.name + '・潛伏' + facLabel + rank + '（' + id.covertName + '）';
    var stg = XX.ADV.STAGES[a.stage];
    var items = [];
    if (f && f.type === 'sect') items.push([facLabel + '腰牌', '雜物', '證明' + facLabel + rank + '身分的腰牌']);
    else if (f && f.type === 'clan') items.push([facLabel + '信物', '雜物', '刻著' + facLabel + '家徽的玉牌']);
    else if (f && f.type === 'org') items.push([facLabel + '憑證', '雜物', facLabel + '發給成員的憑證']);
    if (id.id === 'demon') { items.push(['魔門令牌', '雜物', '藏好，被正道發現就是死罪']); if (cov) items.push(['偽造身分文牒', '雜物', '寫著另一個人的名字']); }
    if (id.id === 'beast') items.push(['褪下的本相鱗羽', '材料', '化形時留下的東西，帶著你的妖氣']);
    if (id.id === 'mortal' && f && f.type === 'none') items.push(['爺爺的舊玉佩', '雜物', '溫潤，摸起來總是暖的']);
    if (a.gear >= 0) {
      var gg = XX.ADV.GEAR_GRADE[a.gear], gt = XX.ADV.GEAR[a.gtype];
      items.push([gg[0] + gt[0], '法器', '一階' + gg[0] + '法器', gg[2] + ' ' + gt[1] + ', xianxia magical artifact']);
    }
    var mentor = a.mentor >= 0 && ms[a.mentor] ? ms[a.mentor] : null;
    if (mentor && mentor.custom) mentor = { name: a.mname, realm: mentor.realm, who: mentor.who };
    var costTxt = [];
    if (a.useEnemy && a.enemy) costTxt.push('被' + a.enemy + '追殺');
    if (a.hurt) costTxt.push('身負重傷');
    if (a.debt) costTxt.push('欠' + a.debt + '一筆債');
    if (a.ill) costTxt.push('身有舊疾（壽元少二十年）');
    var ev = a.ev === 'c' ? a.evText : (f ? f.events[a.ev] || f.events[0] : '');
    /* 開局功法（規則見 adv.js 的 COVERT_ART 註解） */
    var arts = [];
    if (f && f.arts) {
      var nm = function (x) { return x.replace(/\{家\}/g, facLabel); };
      var rc = ri >= 0 ? r[ri][1] : 0, ranked = f.type === 'sect' || f.type === 'clan';
      if (ranked && rc >= 4 && f.arts[2]) arts.push([nm(f.arts[2]), '玄', '主修', facLabel + '真傳功法']);
      else arts.push([nm(f.arts[0]), '黃', '主修', facLabel + '入門功法']);
      if (!ranked || rc >= 2) arts.push([nm(f.arts[1]), '黃', '術法', facLabel + '基礎術法']);
    }
    if (cov && XX.ADV.COVERT_ART[id.id] && !arts.some(function (x) { return x[0] === XX.ADV.COVERT_ART[id.id][0]; }))
      arts.push([XX.ADV.COVERT_ART[id.id][0], '黃', '術法', XX.ADV.COVERT_ART[id.id][1]]);
    return {
      title: title, idName: id.name, facLabel: facLabel, rank: rank, covert: cov ? id.covertName : '', mentor: mentor,
      enemy: a.useEnemy ? a.enemy : '', debt: a.debt, hurt: a.hurt, ill: a.ill, event: ev, costTxt: costTxt,
      stage: stg[0], age: ageInfo().val, race: id.race, mortal: !!id.mortal,
      stones: id.stones + a.spt * XX.ADV.STONE_PT, items: items, arts: arts, place: f ? f.place : ''
    };
  }
  function finishAdv() {
    var A = advBuild(), rt = aRoot(), a = cc.a;
    S = E.create({ adv: A, name: cc.name, gender: cc.gender, root: rt, body: a.body, form: cc.form, look: cc.look, outfit: cc.outfit, rels: cc.rels }, conv); S.uSeen = 0; RW.clear();
    S.runSig = curRun;
    delete $('modal').dataset.lock; closeModal();
    save(); render();
    var t = '【開局】我叫' + cc.name + '，' + cc.gender + '，' + A.age + '歲，身分：' + A.title + '。' +
      (A.covert ? '我其實是' + A.idName + '，以「' + A.covert + '」的身分潛伏在' + A.facLabel + '，身分被識破就有殺身之禍。' : '') +
      (A.mentor ? '師父：' + A.mentor.name + '（' + A.mentor.who + '，' + A.mentor.realm + '）。' : '') +
      (A.race === '妖' ? '本相是' + cc.form + '，' : '') + (A.mortal ? '還是凡人，' : '修為' + XX.ADV.STAGES[a.stage][2] + '，') +
      '靈根' + rt.type + '（' + rt.grade + '品），體質：' + a.body + '。' +
      (A.costTxt.length ? '代價：' + A.costTxt.join('、') + '。' : '') +
      (cc.look ? '外表：' + cc.look + '。' : '') + (cc.outfit ? '穿著：' + cc.outfit + '。' : '') +
      relsTxt() + '\n開局地點：' + (A.place || '由你安排') + '。請從這個開局寫起：' + A.event +
      '\n（隨身物品、功法、師父、仇家與債務已在面板上，不要再給一次；本回合 xxs 必須包含 me 事件，用英文寫我的外貌與穿著' + (A.mentor ? '；師父第一次出場時用 npc 事件補上 where、plan、look' : '') + '。）';
    post({ t: 'fill', text: t, send: true, keep: true });
  }


  /* ---------- 待收下 ---------- */
  $('pending').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pend]'); if (!b || !S) return;
    E.resolvePending(S, +b.dataset.pend, b.dataset.ok === '1'); save(); render();
  });

  /* ---------- 修煉、閉關、突破 ---------- */
  function act(text, pre) { RW.sent(text, pre); save(); render(); post({ t: 'fill', text: text, send: true, keep: true }); checkEnd(); }
  function openTrain() {
    var why = E.canCultivate(S); if (why) return modal('<h3>🧘 修煉</h3><p>' + why + '</p>');
    var rate = E.yearRate(S);
    modal('<h3>🧘 修煉</h3><p class="small">在' + esc(S.place || '原地') + '打坐。每月約 +' + (Math.round(rate / 12 * 10) / 10) + ' 修為；滿 30 日可養傷一級。</p>' +
      '<div class="chips">' + [1, 7, 30, 90].map(function (d) { return '<button data-days="' + d + '">' + d + ' 日<br><small>+' + (Math.round(rate * d / 360 * 10) / 10) + '</small></button>'; }).join('') + '</div>');
    $('mBody').querySelector('.chips').onclick = function (e) {
      var b = e.target.closest('[data-days]'); if (!b) return;
      var d = +b.dataset.days, pre = RW.snap(), r = E.train(S, d); closeModal();
      act('【修煉】在' + (S.place || '原地') + '打坐' + d + '日。（面板已結算：修為+' + r.gain + (r.ups.length ? '，晉升' + r.ups[r.ups.length - 1] : '') + (r.bottleneck ? '，已到瓶頸' : '') + '）請描寫修煉過程與心境，不改變結果；時間與修為面板已算好，不要再送 time、xp。', pre);
    };
  }
  function openSeclude() {
    var why = E.canCultivate(S); if (why) return modal('<h3>🏔 閉關</h3><p>' + why + '</p>');
    var mx = E.maxSeclude(S);
    if (mx < 1) return modal('<h3>🏔 閉關</h3><p>壽元所剩無幾，已經不能再閉關了。</p>');
    var opts = [1, 3, 5, 10, 30].filter(function (y) { return y <= mx; });
    modal('<h3>🏔 閉關</h3><p class="small">閉關期間每年約 +' + Math.round(E.yearRate(S)) + ' 修為，到瓶頸就停住；天下大事照樣發生。最多可閉關 ' + mx + ' 年（保留 5 年壽元）。</p>' +
      '<div class="chips">' + opts.map(function (y) { return '<button data-y="' + y + '">' + y + ' 年</button>'; }).join('') + '</div>' +
      '<div class="fld"><label>自訂年數</label><div class="inrow"><input id="sdY" type="number" min="1" max="' + mx + '" value="' + Math.min(2, mx) + '"><button class="btn pri" id="sdGo">閉關</button></div></div>');
    function go(y) {
      y = Math.max(1, Math.min(mx, parseInt(y, 10) || 1));
      if (y >= 10 && !confirm('閉關 ' + y + ' 年，出關時已是' + XX.ERA + (S.time.year + y) + '年。確定？')) return;
      var pre = RW.snap(), r = E.seclude(S, y); closeModal();
      var ev = r.fired.length ? r.fired.map(function (e, i) { return '①②③④⑤⑥⑦⑧⑨'.charAt(i) + e.name + '（' + e.where + '）：' + e.text; }).join('') : '無特別大事。';
      act('【閉關】在' + (S.place || '原地') + '閉關' + r.years + '年，出關時' + r.after + '（閉關前' + r.before + '）' + (r.wasted ? '，其中' + r.wasted + '年卡在瓶頸' : '') + '。期間天下大事：' + ev + '請描寫出關所見與人事變化；時間與修為面板已算好，不要再送 time、xp。', pre);
    }
    $('mBody').querySelector('.chips').onclick = function (e) { var b = e.target.closest('[data-y]'); if (b) go(b.dataset.y); };
    $('sdGo').onclick = function () { go($('sdY').value); };
  }
  function openBreak() {
    if (!E.atBottleneck(S)) return modal('<h3>⚡ 突破</h3><p>修為還沒到瓶頸。目前 ' + E.realmLabel(S) + '，' + E.xpPct(S) + '%。</p>');
    if (S.hurt === '瀕死') return modal('<h3>⚡ 突破</h3><p>傷勢瀕死，強行突破必死無疑。先養傷吧。</p>');
    var target = XX.REALMS[S.cult.realm + 1].name;
    var pills = S.items.filter(function (i) { return i.cat === '丹藥'; });
    function parts(p) {
      var r = E.breakParts(S, p);
      return '<p>成功率 <b>' + r.rate + '%</b>（失敗會損失修為，有一半機會反噬受傷）</p><ul class="small brk">' +
        r.parts.map(function (x) { return '<li>' + esc(x[0]) + '：' + (x[1] > 0 && x[0] !== '基礎' ? '+' : '') + x[1] + '%</li>'; }).join('') + '</ul>';
    }
    modal('<h3>⚡ 衝擊' + target + '</h3><div id="brParts">' + parts([]) + '</div>' +
      (pills.length ? '<div class="fld"><label>服用丹藥輔助（最多 2 顆；對應境界的突破丹藥 +20%、破境丹 +15%、其他丹藥 +10%）</label>' + pills.map(function (p) { var h = ''; for (var i = 0; i < Math.min(2, p.n); i++) h += '<label class="ck"><input type="checkbox" value="' + esc(p.name) + '"> ' + esc(p.name) + (i ? '（第二顆）' : ' ×' + p.n) + '（+' + E.pillBonus(S, p.name) + '%）' + (i ? '' : ' <small>' + esc(p.desc || '') + '</small>') + '</label>'; return h; }).join('') + '</div>' : '<p class="small">身上沒有丹藥。</p>') +
      '<p class="small">其他加成：主修功法品階、卡在瓶頸時繼續修煉（厚積薄發）、同一境界失敗過、師父或道侶在身邊護法、在洞府或有聚靈陣。</p>' +
      '<div class="nav"><button class="btn" data-a="close">再等等</button><button class="btn pri" id="brGo">突破</button></div>');
    var box = $('mBody');
    function picked() { return [].slice.call(box.querySelectorAll('.ck input:checked')).map(function (x) { return x.value; }); }
    box.onchange = function () {
      var p = picked(); if (p.length > 2) { box.querySelector('.ck input:checked').checked = false; p = picked(); }
      $('brParts').innerHTML = parts(p);
    };
    $('brGo').onclick = function () {
      var pre = RW.snap(), r = E.breakthrough(S, picked()); closeModal();
      if (r.ok) feedPost(S.cult.realm);
      toast(r.ok ? '突破成功！' : '突破失敗' + (r.hurt ? '，反噬受傷' : ''));
      if (window.XXMusic) XXMusic.mood('battle2');
      act('【突破】衝擊' + r.target + '：' + (r.ok ? '成功' : '失敗' + (r.hurt ? '（反噬受傷）' : '')) + '。請描寫過程與結果，不改變結果。', pre);
    };
  }

  /* ---------- 結局 ---------- */
  function checkEnd() {
    if (!S || !(S.dead || S.ascended)) return;
    var d = S.dead;
    $('modal').dataset.lock = '1';
    modal('<div class="end"><h3>' + (d ? '身死道消' : '白日飛升') + '</h3>' +
      '<p>' + esc(S.player.name) + (d ? '，卒於' + esc(d.at) + '，享年 ' + d.age + ' 歲，境界' + esc(d.realm) + '。<br>' + esc(d.why) : '，於' + esc(E.timeLabel(S)) + '破界飛升。') + '</p>' +
      '<p class="small">這個角色的旅程到此為止。可以匯出存檔留念，或刪除角色後開一個新對話重新踏上仙途。</p>' +
      '<div class="nav"><button class="btn" id="endExp">匯出存檔</button><button class="btn" id="endCopy" hidden>複製</button><button class="btn" data-a="min">回聊天</button><button class="btn pri" id="endNew">刪除角色，重新開始</button></div>' +
      '<textarea id="endCode" rows="3" hidden style="width:100%;margin-top:8px;background:var(--bg);color:var(--ink);border:1px solid var(--line)"></textarea></div>');
    $('endExp').onclick = function () { var t = $('endCode'); t.hidden = false; $('endCopy').hidden = false; expCode(function (code) { t.value = code; t.select(); }); };
    $('endCopy').onclick = function () { copyBox($('endCode')); };
    $('endNew').onclick = function () {
      if (!confirm('刪除這個角色？建議另開新對話再創角。')) return;
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); delete $('modal').dataset.lock; render(); arm(); openCreate();
    };
  }

  /* ---------- 展示模式（直接開網址時） ---------- */
  var demoN = 0;
  function demoHandle(m) {
    if (m.t === 'fill' && m.send) {
      hist.push({ r: 'u', t: m.text });
      renderStream(); setBusy(true);
      setTimeout(function () {
        hist.push({ r: 'a', b: [
          { k: 'st', t: E.timeLabel(S) + '｜青嵐坊市｜晴' },
          { k: 'p', t: '（展示模式：這裡會是 AI 的回覆。）坊市的喧囂從街頭一路漫到街尾，賣符籙的老道正扯著嗓子吆喝。' },
          { k: 'd', t: '【沈綰】「這位道友，看你面生，是頭一回來青嵐坊市？」' },
          { k: 'btn', s: '我向她打聽坊市的規矩', t: '1. 打聽坊市規矩' },
          { k: 'btn', s: '我不理她，逕自往裡走', t: '2. 不理會，往裡走' }
        ] });
        setBusy(false); renderStream();
        demoN++;
        var ev = demoN === 1 ? [{ type: 'go', place: '青嵐坊市' }, { type: 'me', look: 'lean young man, short black hair tied up, faint scar between brows, faded blue cotton robe' }, { type: 'npc', name: '沈綰', who: '坊市符籙攤主', realm: '練氣七層', where: '青嵐坊市', desc: '笑起來眼角有顆淚痣', sex: '女', look: 'young woman in her early twenties, long black hair with a wooden hairpin, light blue cross-collar robe, tear mole under eye' }, { type: 'favor', name: '沈綰', n: 3 }, { type: 'rel', name: '沈綰', rel: '相識' }, { type: 'item', name: '聚氣丹', cat: '丹藥', n: 2, desc: '一品丹藥，助長修為', from: '沈綰' }, { type: 'stones', n: -10, why: '買符籙' }]
          : demoN === 2 ? [{ type: 'item', name: '青鋒劍', cat: '法器', n: 1, desc: '一品法劍', from: '坊市', look: 'slender jade-green straight sword with faint glowing runes' }, { type: 'art', name: '青木長生訣', grade: '玄', kind: '主修', desc: '木屬性功法，綿長溫和' }, { type: 'quest', name: '查出跟蹤者', stage: '起', note: '有人從坊市一路跟著你' }, { type: 'time', add: '2時辰' }]
          : [{ type: 'xp', n: 3, why: '頓悟' }, { type: 'hurt', lv: '輕傷', why: '與人交手' }];
        onEvents({ id: 'demo' + demoN, text: JSON.stringify({ protocol: 'xiuxian/v1', events: ev }) });
      }, 900);
    } else if (m.t === 'min') toast('展示模式：在 LunaTalk 裡會回到平台聊天');
  }

  render(); renderStream();
  if (DEMO) { document.title += '（展示模式）'; onConv('demo', 0); }
  else post({ t: 'hello' });
})();

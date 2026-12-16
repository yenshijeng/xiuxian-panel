/* 數值引擎（M3：事件套用、修煉、閉關、突破、死亡） */
window.XX = window.XX || {};
XX.engine = (function () {
  var R = function () { return XX.REALMS; };
  function realm(s) { return R()[s.cult.realm] || R()[0]; }

  function realmLabel(s) {
    var r = realm(s), st = s.cult.stage;
    if (!r.stages) return r.name;
    if (r.id === 1) return '練氣' + XX.NUM[st + 1] + '層';
    return r.name + XX.STAGE_NAMES[st];
  }
  function realmName(i, st) {
    var r = R()[i]; if (!r) return '';
    if (!r.stages) return r.name;
    if (r.id === 1) return '練氣' + XX.NUM[(st || 0) + 1] + '層';
    return r.name + XX.STAGE_NAMES[st || 0];
  }

  /* 目前小階所需修為：境界基數 × 小階序號；凡人引氣入體固定 10 */
  function xpNeed(s) {
    var r = realm(s);
    if (r.id === 0) return XX.MORTAL_NEED;
    if (!r.stages) return 0;
    return r.base * (s.cult.stage + 1);
  }
  function xpPct(s) { var n = xpNeed(s); return n ? Math.min(100, Math.floor(s.cult.xp / n * 100)) : 0; }
  function lifeLeft(s) { return Math.max(0, s.life.max - s.life.age); }
  function isLastStage(s) { var r = realm(s); return r.id === 0 || s.cult.stage >= r.stages - 1; }
  function atBottleneck(s) { return s.cult.realm < 8 && isLastStage(s) && s.cult.xp >= xpNeed(s); }
  function rootMul(s) {
    var g = XX.ROOT_GRADES.filter(function (x) { return x.g === s.player.root.grade; })[0];
    return g ? g.mul : 1;
  }
  /* 體質加成：依體質名稱的關鍵字歸類，加成由面板決定（AI 編的體質也適用）。
     cult 修煉倍率、brk 突破加成、pill 每顆丹藥額外加成、heal 傷勢恢復倍數、hurtP 突破失敗受傷機率 */
  function mainArt(s) { return (s.arts || []).filter(function (a) { return a.kind === '主修'; }).map(function (a) { return a.name; }).join('、'); }
  function bodyFx(s) {
    var b = String((s.player && s.player.body) || '無'), r = (s.player && s.player.root && s.player.root.type) || '';
    var fx = { kind: '', cult: 1, brk: 0, pill: 0, heal: 1, hurtP: 0.5, txt: '' };
    if (!b || b === '無') return fx;
    if (/劍/.test(b)) {
      fx.kind = '劍道';
      if (/劍/.test(mainArt(s))) { fx.cult = 1.3; fx.brk = 5; fx.txt = '主修劍道功法：修煉×1.3、突破+5'; }
      else fx.txt = '主修功法帶「劍」字時：修煉×1.3、突破+5';
    } else if (/丹|藥/.test(b)) { fx.kind = '丹藥'; fx.pill = 5; fx.txt = '突破時每顆丹藥加成+5'; }
    else if (/聖體|仙體|道體|九陽|先天|混沌|太初|天生/.test(b)) { fx.kind = '修煉'; fx.cult = 1.3; fx.txt = '修煉×1.3'; }
    else if (/心/.test(b)) { fx.kind = '心境'; fx.brk = 8; fx.hurtP = 0.3; fx.txt = '突破+8、失敗受傷機率降為30%'; }
    else if (/瞳|眼/.test(b)) { fx.kind = '靈瞳'; fx.brk = 5; fx.txt = '突破+5'; }
    else if (/骨|金剛|體魄|不滅|肉身|霸體/.test(b)) { fx.kind = '肉身'; fx.heal = 2; fx.hurtP = 0.25; fx.txt = '修煉、閉關時傷勢恢復加倍，突破失敗受傷機率降為25%'; }
    else if (/陰|陽|寒|火|冰|雷|炎|冥/.test(b)) {
      fx.kind = '陰陽';
      var yin = /陰|寒|冰|冥/.test(b), match = yin ? /[水冰]/.test(r) : /[火雷]/.test(r);
      fx.cult = match ? 1.4 : 1.2;
      fx.txt = '修煉×' + fx.cult + (match ? '（與靈根相合）' : '；' + (yin ? '水、冰' : '火、雷') + '靈根時×1.4');
    } else { fx.kind = '其他'; fx.cult = 1.1; fx.txt = '修煉×1.1'; }
    return fx;
  }
  /* 每年修為＝基礎 × 靈根倍率 × 境界倍率 × 環境 × 體質 */
  function yearRate(s) { return XX.XP_PER_YEAR * rootMul(s) * (XX.REALM_RATE[s.cult.realm] || 1) * (s.env || 1) * bodyFx(s).cult; }

  /* 日期：初一～初十、十一～二十、廿一～三十（初一＝朔日） */
  function dayLabel(d) {
    var D = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    d = d || 1;
    if (d <= 10) return '初' + D[d];
    if (d < 20) return '十' + D[d - 10];
    if (d === 20) return '二十';
    if (d < 30) return '廿' + D[d - 20];
    return '三十';
  }
  function timeLabel(s) {
    return XX.ERA + s.time.year + '年・' + XX.NUM[s.time.month] + '月' + dayLabel(s.time.day) + '・' + s.time.shi + '時';
  }
  function stamp(s) { return XX.ERA + s.time.year + '年' + XX.NUM[s.time.month] + '月'; }
  function log(s, text) { s.log.push({ t: stamp(s), s: text }); if (s.log.length > 200) s.log = s.log.slice(-200); }

  function nextEvent(s) {
    var fired = s.world.fired, now = s.time.year * 12 + s.time.month;
    var list = XX.TIMELINE.filter(function (e) { return fired.indexOf(e.id) < 0 && e.y * 12 + e.m >= now; })
      .sort(function (a, b) { return (a.y * 12 + a.m) - (b.y * 12 + b.m); });
    if (!list.length) return null;
    var e = list[0], d = e.y * 12 + e.m - now;
    return { ev: e, months: d, label: d >= 12 ? Math.floor(d / 12) + ' 年' : d > 0 ? d + ' 個月' : '本月' };
  }

  function migrate(s) {
    if (!s.time.day) s.time.day = 1;
    if (!s.world) s.world = { fired: [] };
    if (!s.world.news) s.world.news = [];
    if (!s.world.feed) s.world.feed = [];   /* 其他玩家的突破廣播（顯示用） */
    if (!s.world.rumor) s.world.rumor = []; /* 還沒告訴 AI 的突破傳聞 */
    if (!s.pending) s.pending = [];
    if (!s.world.uniq) s.world.uniq = {};
    if (!s.opt) s.opt = { art: true };
    if (s.dead === undefined) s.dead = false;
    if (s.tn == null) s.tn = 0;
    /* 靈石誤記成物品（例如「中品靈石×3000」）：換算成下品併回靈石，不留在物品欄 */
    if (s.items) s.items = s.items.filter(function (i) {
      var m = stoneMult(i.name); if (!m) return true;
      var v = (i.n || 1) * m; s.stones = (s.stones || 0) + v;
      log(s, '物品欄的' + i.name + '×' + (i.n || 1) + '換算成' + v + '下品靈石。');
      return false;
    });
    /* 舊存檔：重複入帳的獨一無二物品收回成 1 個 */
    (s.items || []).forEach(function (i) { if (i.n > 1 && isUniq(i.name, i.cat)) { log(s, '（' + i.name + '重複入帳，已收回成 1 個）'); i.n = 1; } });
    return s;
  }

  function rollRoot() {
    var tot = 0; XX.ROOT_GRADES.forEach(function (g) { tot += g.w; });
    var x = Math.random() * tot, g = XX.ROOT_GRADES[XX.ROOT_GRADES.length - 1];
    for (var i = 0; i < XX.ROOT_GRADES.length; i++) { x -= XX.ROOT_GRADES[i].w; if (x < 0) { g = XX.ROOT_GRADES[i]; break; } }
    var types;
    if (g.g === '異') types = [['雷', '冰', '風'][Math.floor(Math.random() * 3)]];
    else {
      var base = ['金', '木', '水', '火', '土'].sort(function () { return Math.random() - 0.5; });
      var n = g.g === '天' ? 1 : g.g === '上' ? 2 : g.g === '中' ? 3 : 4 + Math.floor(Math.random() * 2);
      types = base.slice(0, n);
    }
    return { type: types.join(''), grade: g.g };
  }

  function create(c, conv) {
    if (c.adv) return createAdv(c, conv);
    var o = XX.ORIGINS.filter(function (x) { return x.id === c.origin; })[0] || XX.ORIGINS[0];
    var r = R()[o.realm];
    var s = {
      ver: 1, conv: conv || '', created: Date.now(),
      player: {
        name: c.name, gender: c.gender, origin: o.id, avatar: c.avatar || '',
        look: c.look || '', outfit: c.outfit || '', race: o.race,
        form: o.race === '妖' ? (c.form || '狐') : '',
        root: c.root, body: c.body || '無'
      },
      cult: { realm: o.realm, stage: o.stage, xp: 0 },
      life: { age: c.age || o.age, max: r.life },
      hurt: '無',
      time: { year: XX.START.year, month: XX.START.month, day: 1, shi: XX.START.shi },
      place: '', stones: o.stones, rep: { zheng: 0, mo: 0 },
      arts: (o.arts || []).map(artRec),
      items: o.items.map(function (it) { return { name: it[0], cat: it[1], n: 1, desc: it[2], from: '出身', look: it[3] || '' }; }),
      npcs: {}, quests: [], lore: [], log: [],
      world: { fired: [], news: [] }, pending: [], story: '', dead: false, opt: { art: true }
    };
    log(s, '以「' + o.name + '」的身分踏上仙途。');
    addRels(s, c.rels);
    return s;
  }

  /* 進階創角：c.adv＝{ ident, idName, fac, facLabel, rank, covert, mentor:{name,realm,who}, enemy, debt, hurt, ill, event,
     stage, age, race, stones, items:[[名,類,說明,外觀]], place } */
  /* 開局親友：[{ name, tie, note }]，依 XX.TIES 給初始好感與關係 */
  function addRels(s, rels) {
    (rels || []).forEach(function (r) {
      var t = XX.TIES[r.tie]; if (!r.name || !t || s.npcs[r.name]) return;
      var p = npc(s, r.name); if (!p) return;
      p.tie = r.tie; p.favor = t[0]; p.rel = t[1]; p.who = '待補'; p.desc = r.note || ''; p.where = s.place || '';
    });
  }
  function artRec(x) { return { name: x[0], grade: x[1] || '黃', kind: x[2] || '主修', desc: x[3] || '', from: '出身' }; }
  function createAdv(c, conv) {
    var a = c.adv, realm = a.mortal ? 0 : 1, r = R()[realm];
    var s = {
      ver: 1, conv: conv || '', created: Date.now(),
      player: {
        name: c.name, gender: c.gender, origin: 'adv', ident: a.title, idName: a.idName, faction: a.facLabel, avatar: c.avatar || '',
        look: c.look || '', outfit: c.outfit || '', race: a.race,
        form: a.race === '妖' ? (c.form || '狐') : '',
        root: c.root, body: c.body || '無'
      },
      cult: { realm: realm, stage: realm ? (a.stage || 0) : 0, xp: 0 },
      life: { age: a.age, max: r.life - (a.ill ? 20 : 0) },
      hurt: a.hurt ? '重傷' : '無',
      time: { year: XX.START.year, month: XX.START.month, day: 1, shi: XX.START.shi },
      place: a.place || '', stones: a.stones || 0, rep: { zheng: 0, mo: 0 },
      arts: (a.arts || []).map(artRec),
      items: (a.items || []).map(function (it) { return { name: it[0], cat: it[1], n: 1, desc: it[2], from: '出身', look: it[3] || '' }; }),
      npcs: {}, quests: [], lore: [], log: [],
      world: { fired: [], news: [] }, pending: [], story: '', dead: false, opt: { art: true }
    };
    log(s, '以「' + a.title + '」的身分踏上仙途。');
    if (a.mentor) {
      var p = npc(s, a.mentor.name);
      if (p) { p.who = a.mentor.who; p.realm = a.mentor.realm; p.rel = '師徒'; p.favor = 20; p.where = a.place || ''; }
    }
    addRels(s, c.rels);
    if (a.enemy) s.quests.push({ name: '仇家：' + a.enemy, stage: '追殺中', note: a.enemy + '正在找你，遲早會找上門', done: false });
    if (a.debt) s.quests.push({ name: '欠債：' + a.debt, stage: '未還', note: '欠' + a.debt + '一筆債，債主會上門', done: false });
    if (a.ill) log(s, '身有舊疾，壽元大限少了二十年。');
    if (a.hurt) log(s, '開局身負重傷。');
    return s;
  }

  /* ---------- 死亡 ---------- */
  function die(s, why) {
    if (s.dead) return;
    s.dead = { why: why, at: timeLabel(s), realm: realmLabel(s), age: s.life.age };
    s.hurt = '死亡';
    log(s, '身死道消：' + why);
  }
  function checkLife(s) { if (!s.dead && s.life.age >= s.life.max) die(s, '壽元耗盡，坐化於' + (s.place || '某處')); }

  /* ---------- 時間 ---------- */
  function fireTimeline(s, fromAbs, toAbs) {
    var out = [];
    XX.TIMELINE.forEach(function (e) {
      var a = e.y * 12 + e.m;
      if (s.world.fired.indexOf(e.id) < 0 && a > fromAbs && a <= toAbs) {
        s.world.fired.push(e.id); out.push(e);
        log(s, '天下大勢：' + e.name + '（' + e.where + '）');
      }
    });
    return out;
  }
  /* 推進時間；回傳期間觸發的年表事件 */
  function advance(s, unit, n) {
    var t = s.time, before = t.year * 12 + t.month, years0 = t.year;
    if (unit === 'shi') {
      var i = XX.SHICHEN.indexOf(t.shi) + n;
      t.day += Math.floor(i / 12); t.shi = XX.SHICHEN[((i % 12) + 12) % 12];
    } else if (unit === 'day') t.day += n;
    else if (unit === 'month') t.month += n;
    else if (unit === 'year') t.year += n;
    while (t.day > 30) { t.day -= 30; t.month++; }
    while (t.month > 12) { t.month -= 12; t.year++; }
    s.life.age += t.year - years0;
    var fired = fireTimeline(s, before, t.year * 12 + t.month);
    if (fired.length) fired.forEach(function (e) { s.world.news.push(e.name + '（' + e.where + '）：' + e.text); });
    checkLife(s);
    return fired;
  }
  function parseTime(str) {
    var m = String(str || '').match(/(\d+)\s*(個)?\s*(時辰|日|天|月|年)/);
    if (!m) return null;
    var n = Math.max(1, parseInt(m[1], 10)), u = m[3];
    if (u === '時辰') return ['shi', Math.min(n, 24)];
    if (u === '日' || u === '天') return ['day', Math.min(n, 360)];
    if (u === '月') return ['month', Math.min(n, 12)];
    return ['month', 12]; /* 超過一年要走閉關 */
  }

  /* ---------- 修為 ---------- */
  function addXp(s, n) {
    var ups = [];
    s.cult.xp = Math.max(0, Math.round((s.cult.xp + n) * 10) / 10);
    while (s.cult.xp >= xpNeed(s) && !isLastStage(s)) {
      s.cult.xp = Math.round((s.cult.xp - xpNeed(s)) * 10) / 10;
      s.cult.stage++;
      ups.push(realmLabel(s));
    }
    if (isLastStage(s) && s.cult.xp > xpNeed(s)) s.cult.xp = xpNeed(s);
    ups.forEach(function (u) { log(s, '修為精進，晉升' + u + '。'); });
    return ups;
  }

  /* ---------- 物品、人物 ---------- */
  /* 獨一無二的東西（法器、身分信物、衣袍等）不疊加：AI 重複描述「收到」時不會變成兩個 */
  var UNIQ = /(令牌|玉牌|腰牌|令符|信物|印信|印鑑|身分|弟子牌|權杖|鑰匙|地圖|殘器|殘片|殘頁|劍袍|道袍|法袍|法衣|長袍|甲|冠|靴|玉佩|玉簡|書信|遺書|名帖|請帖|契約|借據)/;
  function isUniq(name, cat) { return cat === '法器' || UNIQ.test(String(name || '')); }
  /* 天地唯一之物：AI 標 uniq:true，或材料、雜物名稱帶先天／天地／混沌／太古／本源。整個世界只有一份，記在 s.world.uniq 名錄 */
  var WUNIQ = /(先天|天地|混沌|太古|本源)/;
  function isWorldUniq(e, cat) { return e.uniq === true || e.uniq === 'true' || ((cat === '材料' || cat === '雜物') && WUNIQ.test(String(e.name || ''))); }
  var UQ_ST = { hold: '在玩家身上', used: '已用掉，世上不復存在', gave: '交給', lost: '遺失，下落不明' };
  function uniqMove(s, it, how, to) {
    if (!it || !it.uq) return;
    if (!s.world.uniq) s.world.uniq = {};
    s.world.uniq[it.name] = { st: how, to: to ? String(to).slice(0, 20) : '', t: stamp(s) };
    log(s, '天地唯一之物「' + it.name + '」' + (how === 'gave' ? '交給' + (to || '他人') : UQ_ST[how]) + '。');
  }
  function addItem(s, e) {
    var name = String(e.name || '').trim(); if (!name) return null;
    var cat = XX.ITEM_CATS.indexOf(e.cat) >= 0 ? e.cat : '雜物';
    var n = Math.max(1, Math.min(10, parseInt(e.n, 10) || 1));
    var it = s.items.filter(function (x) { return x.name === name; })[0];
    var wu = isWorldUniq(e, cat) || (it && it.uq);
    if (wu) {
      if (!s.world.uniq) s.world.uniq = {};
      var rec = s.world.uniq[name];
      if (it || (rec && rec.st === 'hold')) { log(s, '（天地唯一的' + name + '已在身上，不會有第二份）'); return null; }
      if (rec && rec.st === 'used') { log(s, '（天地唯一的' + name + '已經用掉，世上不復存在，不入帳）'); return null; }
      s.world.uniq[name] = { st: 'hold', to: '', t: stamp(s) };
      s.items.push({ name: name, cat: cat, n: 1, uq: true, desc: e.desc || '', from: e.from || '', look: e.look ? String(e.look).slice(0, 200) : '' });
      log(s, '得到天地唯一之物「' + name + '」' + (e.from ? '（' + e.from + '）' : '') + '。');
      return name;
    }
    if (it && isUniq(name, it.cat)) { log(s, '（已有' + name + '，不重複入帳）'); return null; }
    if (!it && isUniq(name, cat)) n = 1;
    if (it) { it.n += n; if (e.desc && !it.desc) it.desc = e.desc; }
    else s.items.push({ name: name, cat: cat, n: n, desc: e.desc || '', from: e.from || '', look: e.look ? String(e.look).slice(0, 200) : '' });
    log(s, '得到' + name + (n > 1 ? '×' + n : '') + (e.from ? '（' + e.from + '）' : '') + '。');
    return name;
  }
  function addArt(s, e) {
    var name = String(e.name || '').trim(); if (!name) return null;
    if (s.arts.some(function (a) { return a.name === name; })) return null;
    s.arts.push({ name: name, grade: e.grade || '黃', kind: e.kind || '術法', desc: e.desc || '' });
    log(s, '習得' + (e.grade || '黃') + '階' + (e.kind || '術法') + '《' + name + '》。');
    return name;
  }
  function npc(s, name) {
    name = String(name || '').trim(); if (!name || name === s.player.name) return null;
    if (!s.npcs[name]) name = akaOf(s, name) || name;   /* 用舊名提到改過名的人物：對到新名字 */
    if (!s.npcs[name]) { s.npcs[name] = { who: '', realm: '', where: '', favor: 0, rel: '陌生', avatar: '', desc: '', met: stamp(s) }; log(s, '結識' + name + '。'); }
    var p = s.npcs[name]; p.seen = s.tn || 0; delete p.extra;   /* 有事件就算出場，從路人區回到清單 */
    return p;
  }
  /* 曾用名：改名後舊名記在 aka，之後事件用舊名也對得到 */
  function akaOf(s, name) {
    var ks = Object.keys(s.npcs || {});
    for (var i = 0; i < ks.length; i++) if ((s.npcs[ks[i]].aka || []).indexOf(name) >= 0) return ks[i];
    return '';
  }
  function blank(v) { return v === undefined || v === null || v === '' || v === '待補'; }
  /* 人物改名／合併：舊名那筆移到新名；新名已經有一筆就合併成一筆（好感取高，新那筆的欄位優先、缺的用舊那筆補，關係是陌生就沿用舊的）。
     回傳 'rename'、'merge' 或 ''（沒有改） */
  function renameNpc(s, from, to) {
    from = String(from || '').trim(); to = String(to || '').replace(/[\s【】「」]/g, '').slice(0, 12);
    if (!from || !to || from === to || to === s.player.name) return '';
    var a = s.npcs[from]; if (!a) return '';
    var b = s.npcs[to], how = b ? 'merge' : 'rename';
    if (!b) s.npcs[to] = a;
    else {
      Object.keys(a).forEach(function (k) { if (k !== 'aka' && blank(b[k]) && !blank(a[k])) b[k] = a[k]; });
      b.favor = Math.max(a.favor | 0, b.favor | 0);
      if ((!b.rel || b.rel === '陌生') && a.rel) b.rel = a.rel;
      if (a.met) b.met = a.met;   /* 結識時間用早的那筆 */
      b.upd = Math.max(a.upd || 0, b.upd || 0); b.seen = Math.max(a.seen || 0, b.seen || 0);
      if (b.gone && !a.gone) delete b.gone;
    }
    var p = s.npcs[to], aka = (p.aka || []).concat(b ? (a.aka || []) : [], [from]);
    p.aka = aka.filter(function (x, i) { return x && x !== to && aka.indexOf(x) === i; }).slice(-6);
    delete s.npcs[from];
    (s.items || []).forEach(function (it) { if (it.from === from) it.from = to; });
    var uq = s.world && s.world.uniq;
    if (uq) Object.keys(uq).forEach(function (k) { if (uq[k].to === from) uq[k].to = to; });
    log(s, how === 'merge' ? '「' + from + '」就是' + to + '，兩筆人物資料已合併。' : from + '改稱' + to + '。');
    return how;
  }
  /* 路人：陌生、好感 0、10 回合沒有任何事件，或玩家手動移過去；不顯示在主清單，也不送進人物動向 */
  var EXTRA_TURNS = 10;
  function isExtra(s, name) {
    var v = s.npcs[name]; if (!v || v.gone) return false;
    if (v.extra) return true;
    return (!v.rel || v.rel === '陌生') && !(v.favor | 0) && (s.tn || 0) - (v.seen || 0) >= EXTRA_TURNS;
  }
  function clamp(v, lo, hi) { v = Number(v) || 0; return Math.max(lo, Math.min(hi, v)); }

  /* ---------- 事件套用 ---------- */
  var HURT = ['無', '輕傷', '重傷', '瀕死'];
  /* 靈石只用 stones 事件記帳：名稱就是「下品／中品／上品靈石」的 item、use 事件，先換算成下品的 stones 事件，一樣受每回合上限限制 */
  function stoneMult(name) {
    var n = String(name || '').replace(/[\s《》「」]/g, '');
    var m = n.match(/^(下品|中品|上品)?靈石$/);
    return m ? ({ '下品': 1, '中品': 100, '上品': 10000 }[m[1]] || 1) : 0;
  }
  function stoneEvents(events) {
    return (events || []).map(function (e) {
      if (!e || (e.type !== 'item' && e.type !== 'use')) return e;
      var m = stoneMult(e.name); if (!m) return e;
      var v = Math.max(1, Math.round(+e.n || 1)) * m;
      return { type: 'stones', n: e.type === 'item' ? v : -v, why: (e.why || e.from || e.name) + '（' + e.name + '換算成下品）' };
    });
  }
  function apply(s, events) {
    migrate(s);
    events = stoneEvents(events);
    if (events && events.length) s.tn = (s.tn || 0) + 1;   /* 套用過的 AI 回覆數，用來判斷人物多久沒出場 */
    var notes = [], skipped = 0;
    /* 靈石不夠還買東西：整筆交易不成立，這一區塊的花費與物品都不入帳，下回合請 AI 把劇情接回來 */
    var spend = 0, gain = 0, broke = false;
    /* 靈石收入上限是「每回合總和」（依境界），拆成多筆也一樣；花費不受限 */
    var capT = XX.STONE_CAP[s.cult.realm] || 2500, left = capT, asked = 0;
    (events || []).forEach(function (e) { if (e && e.type === 'stones') { var v = Math.round(+e.n || 0); if (v < 0) spend -= v; else gain += v; } });
    gain = Math.min(gain, capT);
    if (spend && s.stones + gain < spend) {
      broke = true;
      notes.push('靈石不足，交易不成立');
      log(s, '靈石不足（身上' + (s.stones + gain) + '，要付' + spend + '），交易沒有成立。');
      s.fix = (s.fix ? s.fix + '；' : '') + '上回合要付' + spend + '靈石，但玩家只有' + (s.stones + gain) + '，交易沒有成立，花費、買到的東西與用掉的材料都沒有入帳；這回合先把劇情接回來，例如對方發現錢不夠、把東西收回，再繼續。';
    }
    /* 同一回合會用掉的物品名稱：升級、重煉時，新物品可以跟舊的同名，等舊的扣掉再入帳 */
    var useSet = {}, later = [];
    (events || []).forEach(function (e) { if (e && e.type === 'use') { var f = findItem(s, e.name); if (f) useSet[f.name] = 1; } });
    (events || []).forEach(function (e) { step(e, false); });
    later.forEach(function (e) { step(e, true); });
    /* 連續兩回合扣了同樣金額：可能是 AI 把同一筆付款寫了兩次。照扣，但請 AI 在下回合確認，劇情裡只付一次就退回 */
    if (!broke && events && events.length) {
      var sp = events.filter(function (e) { return e && e.type === 'stones' && Math.round(+e.n || 0) < 0; })
        .map(function (e) { return { n: -Math.round(+e.n), why: String(e.why || '').slice(0, 30) }; });
      if (s.lastSpTn === s.tn - 1) (s.lastSp || []).forEach(function (p) {
        sp.forEach(function (q) {
          if (q.n !== p.n || q.dupAsked) return; q.dupAsked = 1;
          s.fix = (s.fix ? s.fix + '；' : '') + '上回合已扣' + p.n + '靈石（' + (p.why || '未寫原因') + '），這回合又扣了' + q.n + '（' + (q.why || '未寫原因') + '）；如果劇情裡其實只付了一次，這回合用 stones 事件把多扣的' + q.n + '退回並在劇情交代，真的付了兩次就不用理會';
        });
      });
      s.lastSp = sp.map(function (q) { return { n: q.n, why: q.why }; }); s.lastSpTn = s.tn;
    }
    if (asked > capT) {
      notes.push('靈石收入超過上限，只入帳' + capT);
      log(s, '靈石收入' + asked + '超過每回合上限' + capT + '，只入帳' + capT + '。');
      s.fix = (s.fix ? s.fix + '；' : '') + '上回合寫了得到' + asked + '下品靈石，超過這個境界每回合上限' + capT + '，面板只入帳' + capT + '；這回合在劇情裡把金額改回面板的數字，不要之後補發，也不要拆成多次發放';
    }
    function step(e, deferred) {
      if (!e || !e.type || s.dead) return;
      switch (e.type) {
        case 'go':
          if (e.place) { s.place = String(e.place).slice(0, 30); notes.push('📍' + s.place); }
          break;
        case 'time':
          var tp = parseTime(e.add); if (tp) advance(s, tp[0], tp[1]);
          break;
        case 'stones':
          var n = Math.round(+e.n || 0);
          if (n > 0) { asked += n; n = Math.min(n, left); left -= n; }   /* 上限只限制「得到」，花錢只受餘額限制 */
          else if (broke) break;
          if (n < 0 && s.stones + n < 0) n = -s.stones;
          s.stones += n; if (n) { notes.push('靈石' + (n > 0 ? '+' : '') + n); log(s, '靈石' + (n > 0 ? '+' : '') + n + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'xp':
          var x = clamp(e.n, 0, Math.ceil(xpNeed(s) / 2));
          if (x) { var ups = addXp(s, x); notes.push('修為+' + x + (ups.length ? '，晉升' + ups[ups.length - 1] : '')); }
          break;
        case 'life':
          var lc = Math.ceil((realm(s).life || 80) * 0.25), l = Math.round(clamp(e.n, -lc, lc));
          s.life.max += l; if (l) { notes.push('壽元' + (l > 0 ? '+' : '') + l); log(s, '壽元' + (l > 0 ? '+' : '') + l + (e.why ? '（' + e.why + '）' : '')); }
          checkLife(s);
          break;
        case 'hurt':
          var lv = String(e.lv || '');
          if (lv === '死亡' || (s.hurt === '瀕死' && (lv === '重傷' || lv === '瀕死'))) die(s, e.why || '傷重不治');
          else if (HURT.indexOf(lv) >= 0) { s.hurt = lv; notes.push('傷勢：' + lv); log(s, '傷勢：' + lv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'item':
          if (broke) break;
          /* 保險：AI 把功法秘笈寫成物品時，改當功法收下 */
          var bk = String(e.name || '').replace(/[《》]/g, '');
          if (e.cat !== '丹藥' && e.cat !== '法器' && bk && (/^《.+》$/.test(String(e.name)) || /(訣|經|心法|功|劍譜|拳譜|秘籍|秘笈|真解)$/.test(bk))) {
            if (!s.arts.some(function (a) { return a.name === bk; })) s.pending.push({ kind: 'art', e: { type: 'art', name: bk, grade: '黃', kind: /術$/.test(bk) ? '術法' : '主修', desc: e.desc || '', from: e.from } });
            break;
          }
          var inm = String(e.name || '').trim();
          if (!deferred && useSet[inm] && s.items.some(function (x) { return x.name === inm; })) { later.push(e); break; }
          if (isWorldUniq(e, e.cat) && s.world.uniq && s.world.uniq[String(e.name || '').trim()] && s.world.uniq[String(e.name || '').trim()].st !== 'gave' && s.world.uniq[String(e.name || '').trim()].st !== 'lost') { log(s, '（天地唯一的' + e.name + '不會有第二份，不入帳）'); break; }
          if (e.cat === '法器' && s.items.some(function (x) { return x.name === String(e.name || '').trim(); })) { log(s, '（已有' + e.name + '，不重複入帳）'); break; }
          if (e.cat === '法器') s.pending.push({ kind: 'item', e: e });
          else { var nm = addItem(s, e); if (nm) notes.push('得到' + nm); }
          break;
        case 'use':
          if (broke) { log(s, '（交易沒有成立，' + e.name + '沒有扣掉）'); break; }
          var it = findItem(s, e.name);
          if (!it) { log(s, '（帳上沒有' + e.name + '，略過）'); break; }
          var u = Math.max(1, parseInt(e.n, 10) || 1); it.n -= u;
          if (it.n <= 0) { s.items.splice(s.items.indexOf(it), 1); uniqMove(s, it, e.to ? 'gave' : (e.lost ? 'lost' : 'used'), e.to); }
          notes.push('用掉' + e.name); log(s, '用掉' + e.name + (u > 1 ? '×' + u : '') + '。');
          break;
        case 'art':
          if (e.name) e.name = String(e.name).replace(/[《》]/g, '');
          if (e.name && !s.arts.some(function (a) { return a.name === e.name; })) s.pending.push({ kind: 'art', e: e });
          break;
        case 'npc':
          if (e.was && e.name && String(e.was).trim() !== String(e.name).trim()) {
            var rw = renameNpc(s, e.was, e.name); if (rw) notes.push(String(e.was).trim() + '→' + String(e.name).trim());
          }
          var p = npc(s, e.name); if (!p) break;
          ['who', 'realm', 'where', 'desc'].forEach(function (k) { if (e[k]) p[k] = String(e[k]).slice(0, 60); });
          if (e.plan) p.plan = String(e.plan).slice(0, 80);
          if (e.gone) p.gone = String(e.gone).slice(0, 20);
          s.seq = (s.seq || 0) + 1; p.upd = s.seq;
          if (e.look) p.look = String(e.look).slice(0, 240);
          if (e.sex === '男' || e.sex === '女') p.sex = e.sex;
          if (e.race === '人' || e.race === '妖' || e.race === '魔') p.race = e.race;
          break;
        case 'me':
          if (e.look) { s.player.look_en = String(e.look).slice(0, 240); }
          /* zh：中文一句外貌與穿著，取代面板「外表」欄（換裝、化形、毀容等） */
          if (e.zh) { s.player.look = String(e.zh).slice(0, 80); s.player.outfit = ''; notes.push('外表更新'); }
          break;
        case 'body':
          /* 體質覺醒或轉變：劇情裡得到特殊體質 */
          var bn = String(e.name || '').replace(/[\s【】「」《》]/g, '').slice(0, 12);
          if (!bn || bn === s.player.body) break;
          var old = s.player.body;
          s.player.body = bn; s.player.bodyDesc = String(e.desc || '').slice(0, 60);
          notes.push('體質：' + bn);
          log(s, (old && old !== '無' ? '體質由' + old + '轉為' : '覺醒體質：') + bn + (e.why ? '（' + String(e.why).slice(0, 30) + '）' : '') + '。');
          break;
        case 'favor':
          var q = npc(s, e.name); if (!q) break;
          if (q.favorAsk && e.init != null && isFinite(e.init)) {   /* 補登親友後，AI 給一次初始好感 */
            q.favor = clamp(Math.round(e.init), -60, 60); delete q.favorAsk;
            notes.push(e.name + '好感' + q.favor); break;
          }
          var f = Math.round(clamp(e.n, -10, 10)); q.favor = clamp(q.favor + f, -100, 100);
          if (f) notes.push(e.name + '好感' + (f > 0 ? '+' : '') + f);
          break;
        case 'rel':
          var r2 = npc(s, e.name); if (!r2 || !XX.REL[e.rel]) break;
          if (r2.rel !== e.rel) { r2.rel = e.rel; notes.push(e.name + '：' + e.rel); log(s, '與' + e.name + '的關係變為「' + e.rel + '」。'); }
          break;
        case 'rep':
          var rv = Math.round(clamp(e.n, -10, 10)), side = e.side === '魔' ? 'mo' : 'zheng';
          s.rep[side] += rv; if (rv) notes.push((side === 'mo' ? '魔道' : '正道') + '聲望' + (rv > 0 ? '+' : '') + rv);
          break;
        case 'quest':
          if (!e.name) break;
          var qq = s.quests.filter(function (x) { return x.name === e.name; })[0];
          if (!qq) { qq = { name: String(e.name).slice(0, 30), stage: '', note: '', done: false }; s.quests.push(qq); log(s, '新任務：' + qq.name); }
          if (e.stage) qq.stage = String(e.stage).slice(0, 30);
          if (e.note) qq.note = String(e.note).slice(0, 120);
          if (e.done && !qq.done) { qq.done = true; log(s, '完成任務：' + qq.name); notes.push('完成：' + qq.name); }
          break;
        case 'lore':
          if (!e.name) break;
          var lo = s.lore.filter(function (x) { return x.name === e.name; })[0];
          if (lo) { if (e.text) lo.text = String(e.text).slice(0, 200); }
          else { lo = { name: String(e.name).slice(0, 30), text: String(e.text || '').slice(0, 200) }; s.lore.push(lo); }
          lo.upd = Date.now(); lo.seen = false;
          notes.push('見聞：' + lo.name);
          break;
        default: skipped++; log(s, '（不認識的事件 ' + e.type + '，略過）');
      }
    }
    var msg = notes.slice(0, 4).join('、');
    if (s.pending.length) msg += (msg ? '；' : '') + '有 ' + s.pending.length + ' 樣東西待收下';
    if (s.dead) msg = '身死道消';
    return { msg: msg, skipped: skipped };
  }

  function resolvePending(s, idx, accept) {
    var p = s.pending[idx]; if (!p) return;
    s.pending.splice(idx, 1);
    if (!accept) { log(s, '沒有收下' + (p.e.name || '') + '。'); return; }
    if (p.kind === 'item') addItem(s, p.e); else addArt(s, p.e);
  }

  /* ---------- 修煉、閉關、突破 ---------- */
  function healSteps(s, k) { var i = HURT.indexOf(s.hurt); if (i > 0) s.hurt = HURT[Math.max(0, i - k)]; }

  function canCultivate(s) {
    if (s.cult.realm === 0 && !s.arts.length) return '凡人要先得到一部修煉功法，才能引氣入體。';
    if (s.hurt === '瀕死') return '傷勢瀕死，無法運功。';
    return '';
  }

  function train(s, days) {
    if (atBottleneck(s)) s.cult.acc = Math.min(10, (s.cult.acc || 0) + days / 30);   /* 厚積薄發：卡在瓶頸時修煉的月數 */
    var before = realmLabel(s), gain = Math.round(yearRate(s) * days / 360 * 10) / 10;
    var ups = addXp(s, gain);
    advance(s, 'day', days);
    if (days >= 30) healSteps(s, Math.floor(days / 30) * bodyFx(s).heal);
    var bn = atBottleneck(s);
    log(s, '打坐修煉' + days + '日，修為+' + gain + '。');
    return { gain: gain, ups: ups, bottleneck: bn, before: before };
  }

  /* 閉關最多到壽元剩 5 年 */
  function maxSeclude(s) { return Math.max(0, lifeLeft(s) - 5); }
  function seclude(s, years) {
    years = Math.max(1, Math.min(years, maxSeclude(s)));
    var before = realmLabel(s), rate = yearRate(s), wasted = 0, gain = 0;
    for (var y = 0; y < years; y++) {
      if (atBottleneck(s)) { wasted++; s.cult.acc = Math.min(10, (s.cult.acc || 0) + 12); continue; }
      addXp(s, rate); gain += rate;
    }
    healSteps(s, years * bodyFx(s).heal);
    var fired = advance(s, 'year', years);
    s.world.news = []; /* 閉關期間的大事直接寫進閉關訊息 */
    log(s, '閉關' + years + '年，出關時' + realmLabel(s) + '。');
    return { years: years, before: before, after: realmLabel(s), gain: Math.round(gain), wasted: wasted, fired: fired, bottleneck: atBottleneck(s) };
  }

  /* 突破成功率：基礎＋靈根＋傷勢＋丹藥＋主修功法＋厚積薄發＋失敗經驗＋護法＋地點／陣法，上限 95 */
  var PILL_RX = [null, null, /築基/, /結金|金丹|結丹|凝丹|降塵/, /凝嬰|元嬰|結嬰|嬰/, /化神/, /合體/, /渡劫|避劫/, /飛升/];
  function pillBonus(s, name) {
    var t = s.cult.realm + 1, rx = PILL_RX[t];
    if (rx && rx.test(name)) return 20;          /* 對應境界的突破丹藥 */
    if (/破境|破障|突破/.test(name)) return 15;  /* 通用破境丹 */
    return 10;
  }
  function near(a, b) { a = String(a || ''); b = String(b || ''); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0); }
  function breakParts(s, pillNames) {
    var target = s.cult.realm + 1, P = [];
    P.push(['基礎', XX.BREAK_BASE[target] || 3]);
    var g = { '天': 20, '異': 15, '上': 8, '中': 0, '下': -8 }[s.player.root.grade] || 0; if (g) P.push(['靈根', g]);
    var h = { '無': 0, '輕傷': -10, '重傷': -25 }[s.hurt] || 0; if (h) P.push(['傷勢', h]);
    var fx = bodyFx(s), pills = (pillNames || []).slice(0, 2);
    pills.forEach(function (n) { P.push(['丹藥：' + n, pillBonus(s, n)]); });
    if (fx.pill && pills.length) P.push(['體質：' + s.player.body + '（丹藥）', fx.pill * pills.length]);
    if (fx.brk) P.push(['體質：' + s.player.body, fx.brk]);
    var ag = 0, an = '';
    (s.arts || []).forEach(function (a) { if (a.kind === '主修') { var v = { '天': 10, '地': 6, '玄': 3, '黃': 0 }[a.grade] || 0; if (v > ag) { ag = v; an = a.name; } } });
    if (ag) P.push(['主修功法：' + an, ag]);
    var acc = Math.floor(Math.min(10, s.cult.acc || 0)); if (acc) P.push(['厚積薄發', acc]);
    var f = Math.min(15, ((s.cult.fails || {})[target] || 0) * 5); if (f) P.push(['失敗經驗', f]);
    var guard = Object.keys(s.npcs || {}).filter(function (n) { var v = s.npcs[n]; return !v.gone && (v.rel === '師徒' || v.rel === '道侶') && near(v.where, s.place); }).slice(0, 2);
    guard.forEach(function (n) { P.push(['護法：' + n, 5]); });
    if (/洞府|聚靈陣|靈脈|靈泉|閉關室|靜室/.test(s.place || '')) P.push(['地點：' + s.place, 5]);
    var arr = (s.items || []).filter(function (i) { return /聚靈陣|聚靈盤|聚靈旗/.test(i.name); })[0]; if (arr) P.push(['陣法：' + arr.name, 5]);
    var sum = P.reduce(function (t, x) { return t + x[1]; }, 0);
    return { parts: P, rate: Math.max(1, Math.min(95, sum)) };
  }
  function breakRate(s, pillNames) { return breakParts(s, pillNames).rate; }
  function breakthrough(s, pillNames) {
    var target = s.cult.realm + 1, tname = R()[target].name;
    (pillNames || []).forEach(function (n) {
      var it = s.items.filter(function (i) { return i.name === n; })[0];
      if (it) { it.n--; if (it.n <= 0) s.items.splice(s.items.indexOf(it), 1); log(s, '服下' + n + '。'); }
    });
    var rate = breakRate(s, pillNames), ok = Math.random() * 100 < rate, hurt = false;
    s.cult.acc = 0;   /* 這次衝關用掉積累 */
    advance(s, 'month', 1);
    if (s.dead) return { ok: false, target: tname, rate: rate, hurt: false };
    if (ok) {
      s.cult.realm = target; s.cult.stage = 0; s.cult.xp = 0;
      if (s.cult.fails) delete s.cult.fails[target];
      s.life.max = Math.max(s.life.max, R()[target].life);
      log(s, '突破成功，踏入' + realmLabel(s) + '！');
      if (target === 8) s.ascended = true;
    } else {
      s.cult.xp = Math.max(0, Math.round((s.cult.xp - xpNeed(s) * 0.3) * 10) / 10);
      s.cult.fails = s.cult.fails || {}; s.cult.fails[target] = (s.cult.fails[target] || 0) + 1;
      if (Math.random() < bodyFx(s).hurtP) { var i = HURT.indexOf(s.hurt); s.hurt = HURT[Math.min(3, i + 1)]; hurt = true; }
      log(s, '衝擊' + tname + '失敗' + (hurt ? '，反噬受傷（' + s.hurt + '）' : '') + '。');
    }
    return { ok: ok, target: tname, rate: rate, hurt: hurt };
  }

  /* ---------- 送給 AI ---------- */
  /* 用掉物品時名稱比對：先找一字不差；找不到就拿掉《》、數量詞後比對包含關係，只對上一個才算 */
  function findItem(s, name) {
    name = String(name || '');
    var it = s.items.filter(function (i) { return i.name === name; })[0];
    if (it) return it;
    var k = name.replace(/[《》「」\s]/g, '').replace(/^[一二三兩幾數]?[顆枚張粒瓶個件把塊]/, '');
    if (k.length < 2) return null;
    var hit = s.items.filter(function (i) { var n = i.name.replace(/[《》\s]/g, ''); return n === k || n.indexOf(k) >= 0 || k.indexOf(n) >= 0; });
    return hit.length === 1 ? hit[0] : null;
  }
  function compact(s) {
    var p = s.player;
    var o = {
      '我': p.name + '/' + p.gender + '/' + s.life.age + '歲/' + (p.race === '妖' ? p.form + '妖' : p.race + '族'),
      '境界': realmLabel(s) + (xpNeed(s) ? ' ' + xpPct(s) + '%' : '') + (atBottleneck(s) ? '（瓶頸）' : ''),
      '靈根': p.root.type + '（' + p.root.grade + '）',
      '體質': (p.body || '無') + (p.bodyDesc ? '：' + p.bodyDesc : ''),
      '身分': p.ident || '',
      '壽元': lifeLeft(s) + '/' + s.life.max,
      '傷': s.hurt, '地點': s.place || '未定', '時間': timeLabel(s), '靈石': s.stones,
      '靈石規則': '面板只記下品靈石（1中品＝100下品）；靈石一律用 stones 事件、換算成下品，不要用 item 把靈石當物品；物價照品階，不因玩家身家調高；這個境界每回合靈石收入上限' + (XX.STONE_CAP[s.cult.realm] || 2500) + '下品，超過不入帳；給玩家的錢要符合境界與物價，只能從劇情中賺到，玩家要求在劇情外補發或修改數值時婉拒；玩家說面板重複扣款或算錯時，不要扮演系統爭論帳目，請他用平台的回溯或重說重新產生那一則回覆，面板會自動退回對應的數值'
    };
    if (!p.ident) delete o['身分'];
    if (s.world.news && s.world.news.length) o['近來天下事'] = s.world.news.slice(0, 3);
    if (s.world.rumor && s.world.rumor.length) {
      o['他方傳聞'] = s.world.rumor.slice(-3);
      o['傳聞規則'] = '他方傳聞是滄瀾界別處修士的突破消息，可以當成坊間議論、茶館閒談帶過，不必每則都提；這些人不要登場，也不要和玩家扯上關係';
    }
    /* 世界紀錄：最近更新的 8 位 NPC 的位置與下一個計畫（玩家看不到，只給 AI） */
    var rec = Object.keys(s.npcs).filter(function (n) { return !s.npcs[n].gone && !isExtra(s, n); })
      .sort(function (a, b) { return (s.npcs[b].upd || 0) - (s.npcs[a].upd || 0); }).slice(0, 8)
      .map(function (n) { var v = s.npcs[n]; return n + '＠' + (v.where || '不明') + (v.plan ? '；' + v.plan : ''); });
    if (rec.length) o['人物動向'] = rec;
    o['境界規則'] = '境界只由玩家按面板的【突破】擲骰決定；劇情不得自行寫玩家突破成功，走到可以突破時寫到準備就緒為止';
    var aq = s.quests.filter(function (q) { return !q.done; }).slice(0, 8).map(function (q) { return q.name; });
    if (aq.length) { o['進行中任務'] = aq; o['任務規則'] = '任務完成或放棄時，用上面同一個名稱送 quest 事件並帶 done:true'; }
    /* 隨身物品：讓 AI 用掉物品時挑得到正確名稱（消耗品排前面，最多 12 項） */
    var ord = { '丹藥': 0, '符籙': 1, '材料': 2, '法器': 3, '雜物': 4 };
    var inv = s.items.slice().sort(function (a, b) { return (ord[a.cat] == null ? 9 : ord[a.cat]) - (ord[b.cat] == null ? 9 : ord[b.cat]); })
      .slice(0, 12).map(function (i) { return i.name + (i.n > 1 ? '×' + i.n : ''); });
    if (inv.length) { o['隨身物品'] = inv; o['物品規則'] = '用掉、交出或遺失物品時，從隨身物品清單挑同一個名稱送 use；清單上沒有的東西，{{user}}就沒有；清單上已有的令牌、衣袍、法器等不要再送 item；升級、重煉、合成法器時，舊法器與材料送 use，新法器一定要另外送 item，名稱加上品階（例如「青鋒劍（中品）」）；天地孕育、世上只有一份的靈物，item 事件加 "uniq":true；交出物品時 use 事件加 "to":"對象"'.replace('{{user}}', '玩家'); }
    /* 已知見聞：最近更新的 8 條名稱，讓 AI 記得要記、也知道要沿用哪個名稱 */
    var kl = s.lore.map(function (l, i) { return { n: l.name, u: l.upd || i }; }).sort(function (a, b) { return b.u - a.u; }).slice(0, 8).map(function (l) { return l.n; });
    if (kl.length) o['已知見聞'] = kl;
    o['見聞規則'] = '得知新的情報、傳聞、秘密或地方風俗時送 lore；同一件事有新進展就用已知見聞裡同一個名稱更新';
    var uq = Object.keys(s.world.uniq || {});
    if (uq.length) {
      o['天地唯一之物'] = uq.map(function (n) { var r = s.world.uniq[n]; return n + '（' + (r.st === 'gave' ? '交給' + (r.to || '他人') : UQ_ST[r.st]) + '）'; });
      o['唯一規則'] = '以上每樣東西世上只有一份，不得再出現第二份；去向以此為準，已用掉的不得再出現';
    }
    if (s.fix) o['上回合更正'] = s.fix;
    if (s.dead) o['狀態'] = '已死亡';
    return o;
  }
  function pool(s) {
    var out = [];
    Object.keys(s.npcs).forEach(function (n) {
      var v = s.npcs[n];
      out.push({ a: [n].concat(v.aka || []), c: '相關人物', k: 'npc:' + n, l: n + (v.aka && v.aka.length ? '（曾用名' + v.aka.join('、') + '）' : '') + '：' + [v.tie ? '玩家的' + v.tie : '', v.who, v.realm, v.rel, '好感' + v.favor, v.desc].filter(Boolean).join('，') });
    });
    s.items.forEach(function (it) {
      out.push({ a: [it.name], c: '相關物品', k: 'item:' + it.name, l: it.name + '×' + it.n + '（' + it.cat + '）' + (it.desc ? '：' + it.desc : '') });
    });
    s.lore.forEach(function (l) {
      out.push({ a: [l.name], c: '相關見聞', k: 'lore:' + l.name, l: l.name + '：' + (l.text || '') });
    });
    s.arts.forEach(function (a) {
      out.push({ a: [a.name], c: '相關功法', k: 'art:' + a.name, l: a.name + '（' + a.grade + '階' + a.kind + '）' + (a.desc ? '：' + a.desc : '') });
    });
    return out;
  }

  return {
    realm: realm, realmLabel: realmLabel, realmName: realmName, bodyFx: bodyFx, xpNeed: xpNeed, xpPct: xpPct, lifeLeft: lifeLeft,
    atBottleneck: atBottleneck, yearRate: yearRate, timeLabel: timeLabel, nextEvent: nextEvent, rollRoot: rollRoot,
    create: create, migrate: migrate, apply: apply, resolvePending: resolvePending,
    canCultivate: canCultivate, train: train, maxSeclude: maxSeclude, seclude: seclude,
    breakRate: breakRate, breakParts: breakParts, pillBonus: pillBonus, breakthrough: breakthrough, compact: compact, pool: pool, log: log, findItem: findItem, uniqMove: uniqMove, isExtra: isExtra, renameNpc: renameNpc
  };
})();

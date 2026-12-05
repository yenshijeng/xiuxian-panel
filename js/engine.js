/* 數值引擎（M2：建檔、顯示用計算、送給 AI 的精簡狀態；事件處理在 M3） */
window.XX = window.XX || {};
XX.engine = (function () {
  function realm(s) { return XX.REALMS[s.cult.realm] || XX.REALMS[0]; }

  function realmLabel(s) {
    var r = realm(s), st = s.cult.stage;
    if (!r.stages) return r.name;
    if (r.id === 1) return '練氣' + XX.NUM[st + 1] + '層';
    return r.name + XX.STAGE_NAMES[st];
  }

  /* 目前小階所需修為：境界基數 × 小階序號 */
  function xpNeed(s) {
    var r = realm(s);
    if (!r.stages) return 0;
    return r.base * (s.cult.stage + 1);
  }
  function xpPct(s) { var n = xpNeed(s); return n ? Math.min(100, Math.floor(s.cult.xp / n * 100)) : 0; }
  function lifeLeft(s) { return Math.max(0, s.life.max - s.life.age); }

  function timeLabel(s) {
    return XX.ERA + s.time.year + '年・' + XX.NUM[s.time.month] + '月・' + s.time.shi + '時';
  }

  function nextEvent(s) {
    var fired = (s.world && s.world.fired) || [];
    var now = s.time.year * 12 + s.time.month;
    var list = XX.TIMELINE.filter(function (e) { return fired.indexOf(e.id) < 0 && e.y * 12 + e.m >= now; })
      .sort(function (a, b) { return (a.y * 12 + a.m) - (b.y * 12 + b.m); });
    if (!list.length) return null;
    var e = list[0], d = e.y * 12 + e.m - now;
    return { ev: e, months: d, label: d >= 12 ? Math.floor(d / 12) + ' 年' : d > 0 ? d + ' 個月' : '本月' };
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

  /* c = { origin, name, gender, root, body, form, look, outfit, avatar } */
  function create(c, conv) {
    var o = XX.ORIGINS.filter(function (x) { return x.id === c.origin; })[0] || XX.ORIGINS[0];
    var r = XX.REALMS[o.realm];
    return {
      ver: 1, conv: conv || '', created: Date.now(),
      player: {
        name: c.name, gender: c.gender, origin: o.id, avatar: c.avatar || '',
        look: c.look || '', outfit: c.outfit || '', race: o.race,
        form: o.race === '妖' ? (c.form || '狐') : '',
        root: c.root, body: c.body || '無'
      },
      cult: { realm: o.realm, stage: o.stage, xp: 0 },
      life: { age: o.age, max: r.life },
      hurt: '無',
      time: { year: XX.START.year, month: XX.START.month, shi: XX.START.shi },
      place: '',
      stones: o.stones,
      rep: { zheng: 0, mo: 0 },
      arts: [],
      items: o.items.map(function (it) { return { name: it[0], cat: it[1], n: 1, desc: it[2], from: '出身' }; }),
      npcs: {},
      quests: [],
      lore: [],
      log: [{ t: XX.ERA + XX.START.year + '年' + XX.NUM[XX.START.month] + '月', s: '以「' + o.name + '」的身分踏上仙途。' }],
      world: { fired: [] },
      story: '',
      dead: false
    };
  }

  /* 送給 AI 的精簡狀態（M1 規格 5-1） */
  function compact(s) {
    var p = s.player;
    var me = p.name + '/' + p.gender + '/' + s.life.age + '歲/' + (p.race === '妖' ? p.form + '妖' : p.race + '族');
    var with_ = Object.keys(s.npcs).filter(function (n) { return s.npcs[n].with; });
    var o = {
      '我': me,
      '境界': realmLabel(s) + (xpNeed(s) ? ' ' + xpPct(s) + '%' : ''),
      '靈根': p.root.type + '（' + p.root.grade + '）',
      '壽元': lifeLeft(s) + '/' + s.life.max,
      '傷': s.hurt,
      '地點': s.place || '未定',
      '時間': timeLabel(s),
      '靈石': s.stones
    };
    if (with_.length) o['同行'] = with_;
    return o;
  }

  /* 被提到才附的資料池（loader 的 loreAdd 用） */
  function pool(s) {
    var out = [];
    Object.keys(s.npcs).forEach(function (n) {
      var v = s.npcs[n];
      out.push({ a: [n], c: '相關人物', k: 'npc:' + n, l: n + '：' + [v.who, v.realm, v.rel, '好感' + v.favor, v.desc].filter(Boolean).join('，') });
    });
    s.items.forEach(function (it) {
      out.push({ a: [it.name], c: '相關物品', k: 'item:' + it.name, l: it.name + '×' + it.n + '（' + it.cat + '）' + (it.desc ? '：' + it.desc : '') });
    });
    s.arts.forEach(function (a) {
      out.push({ a: [a.name], c: '相關功法', k: 'art:' + a.name, l: a.name + '（' + a.grade + '階' + a.kind + '）' + (a.desc ? '：' + a.desc : '') });
    });
    return out;
  }

  /* M3 才實作；M2 只記下收到的事件 */
  function apply(s, events) {
    var n = 0;
    (events || []).forEach(function (e) {
      if (!e || !e.type) return;
      n++;
      s.log.push({ t: XX.ERA + s.time.year + '年', s: '（M3 處理）收到事件 ' + e.type });
    });
    if (s.log.length > 200) s.log = s.log.slice(-200);
    return { count: n, msg: n ? '收到 ' + n + ' 個事件（M3 才會套用）' : '' };
  }

  return {
    realm: realm, realmLabel: realmLabel, xpNeed: xpNeed, xpPct: xpPct, lifeLeft: lifeLeft,
    timeLabel: timeLabel, nextEvent: nextEvent, rollRoot: rollRoot, create: create,
    compact: compact, pool: pool, apply: apply
  };
})();

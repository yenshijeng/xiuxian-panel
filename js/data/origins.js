/* 六個出身（M1 規格第七節，數字為草案）。arts：開局就會的功法 [名稱, 品階, 類別, 說明] */
window.XX = window.XX || {};
XX.ORIGINS = [
  {
    id: 'clan', name: '沒落世家子', icon: '🏚', age: 18, race: '人', realm: 1, stage: 2, stones: 20,
    arts: [['祖傳吐納訣', '黃', '主修', '家族代代相傳的入門心法'], ['殘劍三式', '黃', '術法', '祖傳劍法只剩三式，招招搏命']],
    items: [['祖傳殘劍', '法器', '劍身斷了一截，據說斬過魔', 'ancient broken straight sword, blade snapped in half, dark iron with faded seal runes'], ['家譜', '雜物', '記載著家族往日的榮光']],
    hook: '債主帶人上門，要強奪祖產。',
    pitch: '祖上也曾風光，如今只剩祖宅和一屁股債。'
  },
  {
    id: 'servant', name: '宗門雜役', icon: '🧹', age: 16, race: '人', realm: 1, stage: 0, stones: 5,
    arts: [['外門引氣訣', '黃', '主修', '宗門發給雜役的入門心法，人人都會']],
    items: [['雜役腰牌', '雜物', '外門雜役的身分憑證']],
    hook: '外門大比前夕，管事把一樁失竊案栽到你頭上。',
    pitch: '每天挑水劈柴，離仙路只隔一道山門。'
  },
  {
    id: 'rogue', name: '散修', icon: '🎒', age: 22, race: '人', realm: 1, stage: 4, stones: 40,
    arts: [['散修吐納法', '黃', '主修', '坊市三塊靈石一本的大路貨，勝在穩當'], ['火球術', '黃', '術法', '最常見的攻擊術法']],
    items: [['來歷不明的殘器', '法器', '坊市撿漏買來，偶爾會自己發熱', 'cracked bronze fragment of an unknown artifact, faint red glow from within']],
    hook: '你在坊市撿漏，轉身就發現有人在跟蹤你。',
    pitch: '無門無派，一切靠自己。'
  },
  {
    id: 'demon', name: '魔門弟子', icon: '🩸', age: 19, race: '魔', realm: 1, stage: 3, stones: 30,
    arts: [['血煞功', '黃', '主修', '魔門入門功法，進境快，戾氣重'], ['斂魔訣', '黃', '術法', '收斂魔氣，騙得過一般修士的神識']],
    items: [['魔門令牌', '雜物', '藏好，被正道發現就是死罪'], ['偽造身分文牒', '雜物', '寫著另一個人的名字']],
    hook: '師門命令你潛入正道宗門當細作。',
    pitch: '正道說你是魔，你只想活下去。'
  },
  {
    id: 'beast', name: '妖族化形', icon: '🦊', age: 18, race: '妖', realm: 1, stage: 1, stones: 0,
    arts: [['吞月訣', '黃', '主修', '妖族吐納月華的天生法門'], ['斂妖訣', '黃', '術法', '收起妖氣與本相特徵，看起來像人']],
    items: [['褪下的本相鱗羽', '材料', '化形時留下的東西，帶著你的妖氣']],
    hook: '剛化成人形，獵妖師就追來了。',
    pitch: '修了三百年才化形，人間的一切都很新鮮。'
  },
  {
    id: 'mortal', name: '凡人少年', icon: '🌾', age: 15, race: '人', realm: 0, stage: 0, stones: 0,
    items: [['爺爺的舊玉佩', '雜物', '溫潤，摸起來總是暖的']],
    hook: '兩名修士在村外鬥法，整座村子被捲了進去。',
    pitch: '你從沒見過仙人，直到今天。'
  }
];

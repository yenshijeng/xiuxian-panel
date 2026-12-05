/* 世界書固定人物的預製立繪（img/npc/<檔名>.webp）：名字對上就直接用，不呼叫外部生圖 */
window.XX = window.XX || {};
XX.NPC_IMG = {
  '陸承霄': 'luchengxiao', '溫知秋': 'wenzhiqiu', '顧懷章': 'guhuaizhang',
  '寂照禪師': 'jizhao', '寂照': 'jizhao', '厲寒川': 'lihanchuan', '冥主': 'mingzhu',
  '晏輕羅': 'yanqingluo', '赤淵': 'chiyuan', '赤燁': 'chiye', '青漪': 'qingyi',
  '上官曜宸': 'shangguanyaochen', '聞人策': 'wenrence', '司徒晴': 'situqing', '駱千山': 'luoqianshan',
  '歸鶴真人': 'guihe', '歸鶴': 'guihe', '血髓老祖': 'xuesui', '上官遠山': 'shangguanyuanshan',
  '范守成': 'fanshoucheng', '邵德昌': 'shaodechang', '馮九': 'fengjiu', '殷北辰': 'yinbeichen',
  '韓霜': 'hanshuang', '方清遠': 'fangqingyuan', '沈綰': 'shenwan'
};
XX.npcImg = function (name) { var f = XX.NPC_IMG[String(name || '').trim()]; return f ? 'img/npc/' + f + '.webp' : ''; };

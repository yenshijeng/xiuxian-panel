/* 境界、壽元、修為表（M1 規格 3-1、3-2，數字為草案） */
window.XX = window.XX || {};
XX.REALMS = [
  { id: 0, name: '凡人', stages: 0, life: 80,   base: 0 },
  { id: 1, name: '練氣', stages: 9, life: 120,  base: 10 },
  { id: 2, name: '築基', stages: 4, life: 200,  base: 40 },
  { id: 3, name: '金丹', stages: 4, life: 500,  base: 120 },
  { id: 4, name: '元嬰', stages: 4, life: 1000, base: 400 },
  { id: 5, name: '化神', stages: 4, life: 2000, base: 1200 },
  { id: 6, name: '合體', stages: 4, life: 4000, base: 3600 },
  { id: 7, name: '渡劫', stages: 4, life: 8000, base: 10000 },
  { id: 8, name: '飛升', stages: 0, life: 0,    base: 0 }
];
XX.STAGE_NAMES = ['初期', '中期', '後期', '圓滿'];
XX.NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
XX.SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
XX.ERA = '玄曆';
XX.START = { year: 108, month: 3, shi: '辰' };
XX.HURT = ['無', '輕傷', '重傷', '瀕死', '死亡'];
XX.REL = {
  '陌生': '#8a8f98', '相識': '#9fb4c7', '友好': '#7fc28a', '知己': '#e3c46b',
  '道侶': '#e68aa8', '師徒': '#b49be0', '仇敵': '#d9645a'
};
XX.ITEM_CATS = ['丹藥', '法器', '材料', '符籙', '雜物'];
/* 每回合靈石收入上限（依境界索引） */
XX.STONE_CAP = [2500, 2500, 5000, 20000, 100000, 100000, 100000, 100000, 100000];   /* 每回合靈石收入上限（下品，依境界）；花費不受限 */
/* M3 平衡參數（草案） */
XX.MORTAL_NEED = 10;                 /* 凡人引氣入體所需修為 */
XX.XP_PER_YEAR = 30;                 /* 中品靈根、練氣期每年修為 */
XX.REALM_RATE = [1, 1, 1, 1.5, 2, 3, 4, 6, 8];   /* 境界越高吸納越快 */
XX.BREAK_BASE = [0, 80, 50, 35, 25, 15, 10, 6, 3]; /* 衝擊該境界的基礎成功率（%） */

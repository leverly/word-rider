// 商业化成长与运营系统：骑手等级/XP、金币、每日打卡、每日任务、成就、车库装扮、持久化错题本
const PROFILE_KEY = 'wordrider:profile:v2';

export const LEVEL_TABLE = [
  { lv: 1, xp: 0,    title: '见习骑手' },
  { lv: 2, xp: 120,  title: '破风学徒' },
  { lv: 3, xp: 300,  title: '公路旅人' },
  { lv: 4, xp: 560,  title: '词海追风' },
  { lv: 5, xp: 900,  title: '疾风领航' },
  { lv: 6, xp: 1350, title: '极速学霸' },
  { lv: 7, xp: 1900, title: '黄金车神' },
  { lv: 8, xp: 2600, title: '传奇词圣' },
  { lv: 9, xp: 3500, title: '殿堂宗师' },
  { lv: 10, xp: 4800, title: '词速神话' },
];

export const GARAGE_VEHICLES = [
  { id: 'bike',    name: '公路单车', desc: '经典踏频 · 灵活压弯', price: 0 },
  { id: 'scooter', name: '电动滑板车', desc: '站姿冲刺 · 都市潮流', price: 180 },
];

export const GARAGE_ROUTES = [
  { id: 'day',   name: '晴空海岸', desc: '阳光海风 · 经典赛道', icon: 'sun', price: 0 },
  { id: 'night', name: '星夜灯火', desc: '萤火星空 · 车灯驰骋', icon: 'moon', price: 0 },
  { id: 'rain',  name: '细雨林荫', desc: '湿滑沥青 · 雨幕倒影', icon: 'rain', price: 0 },
  { id: 'snow',  name: '飞雪山谷', desc: '银装素裹 · 漫天飞雪', icon: 'snow', price: 0 },
  { id: 'tour',  name: '动态巡游', desc: '三轮连贯穿越晴空→星夜→飞雪', icon: 'tour', price: 150 },
];

export const GARAGE_TRAILS = [
  { id: 'wind',    name: '清风轨迹', desc: '轻盈气流光尘', swatch: '#7ee6ff', price: 0 },
  { id: 'star',    name: '星辰尾迹', desc: '金色星光粒子', swatch: '#ffd166', price: 160 },
  { id: 'rainbow', name: '彩虹狂热', desc: '全光谱极光尾流', swatch: 'linear-gradient(135deg,#ff7aa8,#ffd166,#6ee7b7,#7dd3fc)', price: 320 },
];

export const ACHIEVEMENTS = [
  { id: 'first_run', name: '首秀启程', desc: '完成第一场骑行挑战', icon: 'flag', reward: 30 },
  { id: 'combo_10',  name: '十连狂热', desc: '单场达成 10 连击进入狂热态', icon: 'flame', reward: 60 },
  { id: 'perfect',   name: '弹无虚发', desc: '单场答对 ≥10 题且正确率 ≥95%', icon: 'target', reward: 80 },
  { id: 'vocab_100', name: '百词斩将', desc: '累计答对 100 道词题', icon: 'book', reward: 100 },
  { id: 'grade_s',   name: 'S 级传说', desc: '单场获得 S 级最高评价', icon: 'crown', reward: 120 },
  { id: 'collector', name: '车库达人', desc: '累计解锁 3 件以上车库外观', icon: 'spark', reward: 80 },
];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayDiff(a, b) {
  if (!a || !b) return 999;
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db - da) / 86400000);
}

function makeDailyMissions(date) {
  return {
    date,
    items: [
      { id: 'runs',    label: '完成 1 场词速骑行', target: 1,  progress: 0, reward: 40, claimed: false },
      { id: 'correct', label: '今日累计答对 20 题', target: 20, progress: 0, reward: 60, claimed: false },
      { id: 'combo',   label: '单场达成 6 连击',   target: 6,  progress: 0, reward: 80, claimed: false },
    ],
  };
}

function defaultState() {
  const today = todayStr();
  return {
    xp: 0,
    coins: 120,
    streak: 1,
    lastCheckIn: today,
    totalRuns: 0,
    totalCorrect: 0,
    bestCombo: 0,
    bestGrade: '',
    equipped: {
      vehicle: 'bike',
      palette: 'teal',
      route: 'day',
      trail: 'wind',
    },
    owned: {
      vehicles: ['bike'],
      palettes: ['bike:teal', 'scooter:midnight'],
      routes: ['day', 'night', 'rain', 'snow'],
      trails: ['wind'],
    },
    daily: makeDailyMissions(today),
    achievements: [],
    mistakesByBank: {},
    audio: { bgm: 0.55, sfx: 0.85, voice: 1.0, muted: false },
    quality: 'high',
  };
}

export class Profile {
  constructor() {
    this._isFresh = false;
    this.data = this._load();
    this._refreshDaily();
    if (this._isFresh) this.save();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('storage', (e) => {
        if (e.key === PROFILE_KEY) this.data = this._load();
      });
    }
  }

  /** 写入前重新读取最新存储，避免多标签页互相覆盖已购买装扮与金币 */
  _syncLatest() {
    try {
      if (localStorage.getItem(PROFILE_KEY)) this.data = this._load();
    } catch { /* ignore */ }
  }

  _load() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) {
        this._isFresh = true;
        return defaultState();
      }
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        equipped: { ...base.equipped, ...(parsed.equipped || {}) },
        owned: {
          vehicles: Array.from(new Set([...base.owned.vehicles, ...(parsed.owned?.vehicles || [])])),
          palettes: Array.from(new Set([...base.owned.palettes, ...(parsed.owned?.palettes || [])])),
          routes: Array.from(new Set([...base.owned.routes, ...(parsed.owned?.routes || [])])),
          trails: Array.from(new Set([...base.owned.trails, ...(parsed.owned?.trails || [])])),
        },
        audio: { ...base.audio, ...(parsed.audio || {}) },
        mistakesByBank: parsed.mistakesByBank || {},
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      };
    } catch {
      return defaultState();
    }
  }

  save() {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.data));
    } catch { /* ignore */ }
  }

  _refreshDaily() {
    const today = todayStr();
    if (!this.data.daily || this.data.daily.date !== today) {
      this.data.daily = makeDailyMissions(today);
    }
    const diff = dayDiff(this.data.lastCheckIn, today);
    if (diff === 1) {
      this.data.streak = (this.data.streak || 0) + 1;
      this.data.lastCheckIn = today;
      const bonus = Math.min(100, 20 + this.data.streak * 10);
      this.data.coins += bonus;
      this.dailyBonusAwarded = { streak: this.data.streak, coins: bonus };
      this.save();
    } else if (diff > 1) {
      this.data.streak = 1;
      this.data.lastCheckIn = today;
      this.save();
    }
  }

  getLevelInfo() {
    const xp = this.data.xp || 0;
    let cur = LEVEL_TABLE[0];
    let next = LEVEL_TABLE[1];
    for (let i = 0; i < LEVEL_TABLE.length; i++) {
      if (xp >= LEVEL_TABLE[i].xp) {
        cur = LEVEL_TABLE[i];
        next = LEVEL_TABLE[i + 1] || null;
      }
    }
    const span = next ? (next.xp - cur.xp) : 1;
    const pct = next ? Math.min(1, (xp - cur.xp) / span) : 1;
    return {
      lv: cur.lv,
      title: cur.title,
      xp,
      curXp: xp - cur.xp,
      needXp: next ? span : 0,
      pct,
      isMax: !next,
    };
  }

  isOwned(cat, id) {
    return (this.data.owned[cat] || []).includes(id);
  }

  buyAndEquip(cat, id, price, equipKey, equipVal) {
    this._syncLatest();
    if (cat === 'palettes' && id.includes(':')) {
      const [veh] = id.split(':');
      if (veh && veh !== this.data.equipped.vehicle) {
        if (!this.isOwned('vehicles', veh)) return { ok: false, reason: 'vehicle' };
        this.data.equipped.vehicle = veh;
      }
    }
    if (!this.isOwned(cat, id)) {
      if (this.data.coins < price) return { ok: false, reason: 'coins' };
      this.data.coins -= price;
      this.data.owned[cat].push(id);
    }
    if (equipKey) this.data.equipped[equipKey] = equipVal ?? id;
    const unlockedAch = this._checkAchievements();
    this.save();
    return { ok: true, unlockedAch };
  }

  equip(equipKey, val) {
    this._syncLatest();
    this.data.equipped[equipKey] = val;
    this.save();
  }

  claimMission(id) {
    this._syncLatest();
    const m = this.data.daily?.items?.find(x => x.id === id);
    if (!m || m.claimed || m.progress < m.target) return 0;
    m.claimed = true;
    this.data.coins += m.reward;
    this.save();
    return m.reward;
  }

  getUnclaimedMissionCount() {
    return (this.data.daily?.items || []).filter(m => !m.claimed && m.progress >= m.target).length;
  }

  getMistakes(bankId) {
    return (this.data.mistakesByBank[bankId] || []).slice();
  }

  removeMistake(bankId, wordId) {
    const list = this.data.mistakesByBank[bankId];
    if (!list) return;
    this.data.mistakesByBank[bankId] = list.filter(m => m.id !== wordId);
    this.save();
  }

  /** 一局结束后结算 XP、金币、每日任务、成就与错题本 */
  recordMatch(bankId, sum) {
    this._syncLatest();
    this._refreshDaily();
    const prevLv = this.getLevelInfo().lv;

    const gradeCoin = { S: 80, A: 50, B: 25, C: 10 }[sum.grade] || 10;
    const coinsFromAnswers = sum.coinsEarned || (sum.correct * 3);
    const totalCoins = coinsFromAnswers + gradeCoin;

    const xpGain = sum.correct * 8 + sum.maxCombo * 4 + ({ S: 60, A: 40, B: 20, C: 10 }[sum.grade] || 10);

    this.data.xp += xpGain;
    this.data.coins += totalCoins;
    this.data.totalRuns += 1;
    this.data.totalCorrect += sum.correct;
    this.data.bestCombo = Math.max(this.data.bestCombo, sum.maxCombo);
    const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
    if ((rankOrder[sum.grade] || 0) > (rankOrder[this.data.bestGrade] || 0)) {
      this.data.bestGrade = sum.grade;
    }

    // 更新每日任务进度
    const completedMissions = [];
    for (const m of this.data.daily.items) {
      const wasDone = m.progress >= m.target;
      if (m.id === 'runs') m.progress = Math.min(m.target, m.progress + 1);
      if (m.id === 'correct') m.progress = Math.min(m.target, m.progress + sum.correct);
      if (m.id === 'combo') m.progress = Math.min(m.target, Math.max(m.progress, sum.maxCombo));
      if (!wasDone && m.progress >= m.target) completedMissions.push(m);
    }

    // 同步持久化错题本（用原始错题列表，确保同场多次答错累计准确）
    const mistakeEntries = sum.rawMistakes || sum.mistakes || [];
    if (bankId && mistakeEntries.length) {
      const list = this.data.mistakesByBank[bankId] || [];
      const map = new Map(list.map(x => [x.id, x]));
      for (const m of mistakeEntries) {
        const prev = map.get(m.id);
        map.set(m.id, {
          id: m.id,
          stem: m.stem,
          phonetic: m.phonetic || '',
          answerText: m.answerFull || m.options?.[m.answer] || '',
          explain: m.explain || '',
          speakAfter: m.speakAfter || m.stem,
          count: (prev?.count || 0) + 1,
          updatedAt: Date.now(),
        });
      }
      this.data.mistakesByBank[bankId] = Array.from(map.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 80);
    }

    const newAchievements = this._checkAchievements(sum);
    const newLv = this.getLevelInfo().lv;
    this.save();

    return {
      xpGain,
      totalCoins,
      gradeCoin,
      coinsFromAnswers,
      leveledUp: newLv > prevLv,
      newLevel: this.getLevelInfo(),
      completedMissions,
      newAchievements,
    };
  }

  _checkAchievements(sum = null) {
    const ownedExtra = (this.data.owned.vehicles.length - 1)
      + (this.data.owned.palettes.length - 2)
      + (this.data.owned.routes.length - 4)
      + (this.data.owned.trails.length - 1);

    const checks = {
      first_run: this.data.totalRuns >= 1,
      combo_10: this.data.bestCombo >= 10 || (sum && sum.maxCombo >= 10),
      perfect: sum && sum.correct >= 10 && sum.accuracy >= 0.95,
      vocab_100: this.data.totalCorrect >= 100,
      grade_s: this.data.bestGrade === 'S' || (sum && sum.grade === 'S'),
      collector: ownedExtra >= 3,
    };

    const newly = [];
    for (const a of ACHIEVEMENTS) {
      if (checks[a.id] && !this.data.achievements.includes(a.id)) {
        this.data.achievements.push(a.id);
        this.data.coins += a.reward;
        newly.push(a);
      }
    }
    return newly;
  }
}

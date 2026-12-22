// 冒险模式敌人图鉴与 AI 决策（纯函数，不碰 DOM）。数值全部来自 data/bestiary.json（浏览器启动时 fetch 后挂在
// c.bestiary，缺省回退到下面同一份 DEFAULT_BESTIARY，tools/check-v1.mjs 校验两者一致）。
// enemy.mjs 只保留状态机（idle → wind → act → rec）与执行（moves.runMove）；「选哪招 / 保持多远 / 收招后接什么 /
// 枪反窗口 / 二阶段参数」全部在这里决定。敌人的随机数只走 e.rng（LCG），不使用 Math.random。
import {moveTable, DEFAULT_TABLE} from './moves.mjs'

// 回退图鉴：必须与 data/bestiary.json 逐字段一致。
// 字段：name 展示名 / trueName 真名 / role 类型（parryable 枪反型 · armoured 霸体型 · ranged 远程型 · flying 飞行型 ·
// gazer 凝视型 · truesight 真名型 · boss）/ tier 掉落档 / hp sp 速度 / keep 保持距离 / cd 收招后基础冷却 / seed LCG 种子 /
// spawn 出生 x / fly 悬空高度 / armour 正面有甲 / gaze 命中加疯狂 / elite 精英 /
// ai.approach 走法（walk | hover）/ ai.parryTicks 枪反窗口帧 / ai.pick 选招规则 / ai.chains 接招规则 / ai.breaks 破部位 / ai.phase2 二阶段参数 /
// weak 弱点（states · moves · behind）/ weakness 弱点短句 / inscription 铭文。
export const DEFAULT_BESTIARY = {
  note: '敌人图鉴：数值 / AI / 弱点全部在此。镜像 src/adventure/ai.mjs 的 DEFAULT_BESTIARY（check-v1 校验一致）。role：parryable 枪反型 / armoured 霸体型 / ranged 远程型 / flying 飞行型 / gazer 凝视型 / truesight 真名型 / boss。tier 为掉落档（hound/guard/seer/boss）。ai.pick 规则：move 必填，weight/veil 缺省取招式表，minDist=距离大于，maxDist=距离不超过，stage=最低疯狂阶段(0-3)，phase=只在某阶段，forced=条件满足立即选中不抽签，cooldown=距上次使用至少 N 帧，once=每场限一次。ai.chains：after 收招后接 next，chance 缺省必接，wind 覆盖前摇。ai.breaks：收招后破部位硬直 stun 帧（可处决）。weak：states 命中即为弱点（idle/wind/act/rec 或 stun=硬直/破部位窗口），moves 限定招式，behind 允许背后。飞行型（fly>0）不用投射类招式（弹道高度固定在离地 48）。',
  foes: {
    hound: { name: '灰烬猎犬', trueName: '噬钟犬 · 瓦尔', role: 'parryable', tier: 'hound', hp: 42, sp: 2.2, keep: 0, cd: 70, seed: 101, elite: false,
      ai: { approach: 'walk', parryTicks: 13 }, weak: { states: ['rec'] },
      weakness: '扑空后的后摇，背甲全开', inscription: '坟土之下，它咬住的第一口是钟绳。' },
    guard: { name: '守墓重卫', trueName: '守墓人 · 欧列格', role: 'armoured', tier: 'guard', hp: 95, sp: .7, keep: 0, cd: 92, seed: 211, armour: true,
      ai: { approach: 'walk', parryTicks: 13 }, weak: { states: ['rec'], behind: true },
      weakness: '收招与背身是唯一破绽', inscription: '他守的不是墓，是第十一份誓约。' },
    seer: { name: '凝视者', trueName: '空瞳 · 塞拉菲', role: 'ranged', tier: 'seer', hp: 55, sp: 1.1, keep: 240, cd: 82, seed: 331,
      ai: { approach: 'walk', parryTicks: 13 }, weak: { states: ['wind'] },
      weakness: '蓄光时本体无防', inscription: '她的眼睛留在钟里，人只是回声。' },
    boss: { name: '断誓骑士', trueName: '断誓骑士 · 埃德蒙', role: 'boss', tier: 'boss', hp: 210, sp: 1, keep: 0, cd: 55, seed: 443, spawn: 780, armour: true,
      ai: { approach: 'walk', parryTicks: 13, pick: [{ move: 'leap', forced: true, minDist: 200 }], chains: [{ after: 'thrust', next: 'thrust', phase: 2, wind: 22 }], phase2: { speed: 1.6, windMul: .6, cdShift: -20, parry: 9, quakeDelay: 62, stun: 36, cd: 40 } }, weak: { states: ['rec'], behind: true },
      weakness: '收招、背身，蓄力可破甲', inscription: '他斩断的誓言，仍握在另一只手里。' },
    wretch: { name: '爬行者', trueName: '指骨爬者 · 伊万', role: 'parryable', tier: 'hound', hp: 30, sp: 2.6, keep: 0, cd: 58, seed: 107, elite: false,
      ai: { approach: 'walk', parryTicks: 13 }, weak: { states: ['rec'] },
      weakness: '贴地时下盘无甲，跃起后收势迟缓', inscription: '他们把没说完的忏悔埋进土里，土便学会了爬行。' },
    bellower: { name: '钟喉', trueName: '钟喉 · 帕维尔', role: 'ranged', tier: 'guard', hp: 110, sp: .6, keep: 260, cd: 96, seed: 203,
      ai: { approach: 'walk', parryTicks: 12 }, weak: { states: ['wind'] },
      weakness: '吞钟回响时张口最久，喉口无甲', inscription: '他吞下的是一口哑钟，从此只会替它喊疼。' },
    moth: { name: '灰蛾', trueName: '灰蛾 · 薇拉', role: 'flying', tier: 'hound', hp: 38, sp: 2, keep: 120, cd: 66, seed: 307, fly: 96, elite: false,
      ai: { approach: 'hover', parryTicks: 13 }, weak: { states: ['rec'] },
      weakness: '扑翼悬停时翅面最薄，落地即散', inscription: '每只灰蛾都带着一页烧掉的字，飞向有光的地方。' },
    pilgrim: { name: '朝圣者', trueName: '叩首者 · 谢尔盖', role: 'armoured', tier: 'guard', hp: 150, sp: .5, keep: 0, cd: 100, seed: 401, armour: true,
      ai: { approach: 'walk', parryTicks: 12 }, weak: { states: ['rec'], behind: true },
      weakness: '叩首起身的前摇，背囊无防', inscription: '他们走到了，只是走反了方向。' },
    chorister: { name: '唱诗者', trueName: '唱诗者 · 安娜', role: 'ranged', tier: 'seer', hp: 60, sp: 1.3, keep: 250, cd: 78, seed: 503,
      ai: { approach: 'walk', parryTicks: 13, pick: [{ move: 'trio' }, { move: 'descant' }, { move: 'anthem' }] }, weak: { states: ['wind'] },
      weakness: '换气的间隙，张口时喉间无甲', inscription: '诗班只剩一人，她仍按四声部唱完。' },
    hollow: { name: '空壳骑士', trueName: '空壳骑士 · 米哈伊', role: 'parryable', tier: 'guard', hp: 120, sp: 1.2, keep: 0, cd: 70, seed: 601, armour: true,
      ai: { approach: 'walk', parryTicks: 11 }, weak: { states: ['rec'], behind: true },
      weakness: '甲缝在冲锋收势时敞开，绕背可破', inscription: '甲胄里没有尸体，只有一份没缴回的誓约。' },
    stitcher: { name: '缝尸', trueName: '缝尸 · 格列布', role: 'armoured', tier: 'guard', hp: 135, sp: .8, keep: 0, cd: 88, seed: 701, armour: true,
      ai: { approach: 'walk', parryTicks: 11, breaks: [{ after: 'stitchSlam', stun: 40 }] }, weak: { states: ['stun'], moves: ['stitchSlam'] },
      weakness: '抛针后的收招，针线离手即无防', inscription: '他把别人缝起来，是为了不看见自己身上的线。' },
    gazer: { name: '窥视者', trueName: '窥视者 · 塔季扬娜', role: 'gazer', tier: 'seer', hp: 58, sp: 1, keep: 230, cd: 84, seed: 809, gaze: 3,
      ai: { approach: 'walk', parryTicks: 13 }, weak: { states: ['wind'] },
      weakness: '凝视时本体静止，目光离身即无防', inscription: '她看得太久了，眼睛长在了墙上。' },
    shade: { name: '影仆', trueName: '影仆 · 无名', role: 'truesight', tier: 'seer', hp: 70, sp: 1.6, keep: 90, cd: 64, seed: 907,
      ai: { approach: 'walk', parryTicks: 13, pick: [{ move: 'shadeStab', stage: 2 }, { move: 'shadeDash' }, { move: 'undertow' }] }, weak: { states: ['rec'] },
      weakness: '离影三步即散，依附时随主同伤', inscription: '影仆没有名字，因为名字被主人拿去抵债。' },
    bishop: { name: '缝尸主教', trueName: '缝尸主教 · 涅斯托尔', role: 'boss', tier: 'boss', hp: 260, sp: .9, keep: 0, cd: 52, seed: 557, spawn: 780, armour: true,
      ai: { approach: 'walk', parryTicks: 9, breaks: [{ after: 'coffinSlam', stun: 40 }], chains: [{ after: 'coffinSlam', next: 'twinSweep', phase: 2, chance: .8, maxDist: 200 }], phase2: { speed: 1.6, windMul: .7, cdShift: -20, parry: 7, quakeDelay: 62, stun: 36, cd: 40 } }, weak: { states: ['stun', 'rec'], moves: ['coffinSlam'] },
      weakness: '破部位后跪地硬直，缠布尽断时无甲', inscription: '他把自己也缝进了教区的账本里。' },
    bellspirit: { name: '倒悬钟灵', trueName: '倒悬钟灵 · 阿列克谢', role: 'boss', tier: 'boss', hp: 230, sp: 1.1, keep: 60, cd: 48, seed: 661, spawn: 780, fly: 110, armour: true,
      ai: { approach: 'hover', parryTicks: 9, pick: [{ move: 'bellLeap', forced: true, minDist: 220 }, { move: 'bellLeap' }, { move: 'bellDive', cooldown: 150 }, { move: 'twinToll' }, { move: 'bellTears' }], chains: [{ after: 'bellLeap', next: 'bellDive', phase: 2, maxDist: 420 }], phase2: { speed: 1.9, windMul: .55, cdShift: -20, parry: 7, quakeDelay: 62, stun: 36, cd: 40 } }, weak: { states: ['rec'], moves: ['bellDive', 'bellLeap'] },
      weakness: '悬摆最高点时钟舌外露，落地瞬间无防', inscription: '钟没有被敲响，是钟自己在等人来敲。' },
  },
  lore: {
    hound: '墓园的看门狗，扑咬有清晰前摇，是枪反的第一课。',
    guard: '正面有甲的慢速重卫；绕背或蓄力才能打出全额伤害。',
    seer: '保持距离的远程，凝视前摇就是它的弱点。',
    boss: '教会外墙的断誓骑士：半血裂地转阶段，远程必用跃斩。',
    wretch: '血少速快的爬行者，贴身撕抓；一记枪反就能终结。',
    bellower: '钟鸣弹前摇长、击退大，是练习枪反的活靶。',
    moth: '悬空的灰蛾，俯冲落地才会进入射程。',
    pilgrim: '正面有甲的霸体朝圣者，横扫不可枪反，只能绕背。',
    chorister: '三连唱后必然后跃撤退，追击要预判落点。',
    hollow: '精英空壳：突刺后常接收势横扫，枪反窗口更短。',
    stitcher: '砸地后缝线崩开，此时 J 处决。',
    gazer: '被它打中会加速疯狂；沉沦后多一招双向脉冲。',
    shade: '真名型：清醒与低语时只防御，窥视起才出手。',
    bishop: '地下墓穴的缝尸主教：砸棺后破部位，二阶段接横扫。',
    bellspirit: '钟楼的倒悬钟灵：跃钟、俯冲、双向钟波，二阶段更快。',
  },
};

// 缺 c.bestiary 时用回退表；有则校验一次（WeakSet 缓存）
const checked = new WeakSet();
export function bestiary(c) {
  const b = c && c.bestiary;
  if (!b) return DEFAULT_BESTIARY;
  if (!checked.has(b)) { validateBestiary(b, c.moves); checked.add(b); }
  return b;
}
// 某种敌人的图鉴条目；未知类型返回 undefined（调用方自行回退）
export const foe = (c, type) => bestiary(c).foes[type];
// Boss：role === 'boss'（断誓骑士 / 缝尸主教 / 倒悬钟灵）。半血转二阶段、存档不可保留、试炼 boss 波都看它
export const isBoss = (type, c) => foe(c, type)?.role === 'boss';
// 精英：图鉴显式 elite 优先，缺省「除猎犬外都是精英」（与迁移前 elite=type!=='hound' 一致）
export const isElite = (type, c) => foe(c, type)?.elite ?? (type !== 'hound');

// 二阶段参数缺省值（与迁移前断誓骑士写死的数值一致）
export const DEFAULT_PHASE2 = Object.freeze({ speed: 1.6, windMul: .6, cdShift: -20, parry: 9, quakeDelay: 62, stun: 36, cd: 40 });
// 敌人处于二阶段时返回参数表，否则 null
export const phase2 = (e, c) => (e.phase === 2 ? (foe(c, e.type)?.ai?.phase2 ?? DEFAULT_PHASE2) : null);

// 敌人唯一随机源：LCG，每次调用前进一步
export function rnd(e) {
  e.rng = (e.rng * 1664525 + 1013904223) >>> 0;
  return e.rng / 4294967296;
}
// 疯狂招式解锁层级：清醒 / 低语只有常驻招，窥视 +1，沉沦 +2
export const tierOf = (w) => Math.max(0, (w.veil?.index ?? 0) - 1);

// 选招规则是否成立：minDist 距离大于 / maxDist 距离不超过 / stage 最低疯狂阶段 / phase 只在某阶段 /
// cooldown 距上次使用至少 N 帧 / once 每场限一次；veil 缺省取招式表的解锁层级
function ruleOk(r, m, w, e, ad, tier) {
  if (r.minDist !== undefined && !(ad > r.minDist)) return false;
  if (r.maxDist !== undefined && !(ad <= r.maxDist)) return false;
  if (r.stage !== undefined && (w.veil?.index ?? 0) < r.stage) return false;
  if (r.phase !== undefined && e.phase !== r.phase) return false;
  if (r.cooldown !== undefined && e.used?.[r.move] !== undefined && w.tick - e.used[r.move] < r.cooldown) return false;
  if (r.once && e.used?.[r.move] !== undefined) return false;
  return (r.veil ?? m.veil) <= tier;
}

// 选招：返回招式在 list 里的索引，-1 = 没有可用招式（本帧不出招，且不消耗随机数）。
// 顺序与迁移前 pick() 一致：① forced 规则（骑士 ad>200 必用跃斩）不抽签；② 其余按权重抽一次签。
// 候选池：有非 forced 规则时只从规则列出的招式里选（连招专用招不进池），否则用整张招式表按 tier 过滤。
export function decide(w, e, list, ad, c) {
  const rules = foe(c, e.type)?.ai?.pick ?? [];
  const tier = tierOf(w);
  for (const r of rules) {
    if (!r.forced) continue;
    const i = list.findIndex(m => m.id === r.move);
    if (i >= 0 && ruleOk(r, list[i], w, e, ad, tier)) return i;
  }
  const normal = rules.filter(r => !r.forced);
  const pool = normal.length
    ? normal.map(r => [list.find(m => m.id === r.move), r]).filter(([m, r]) => m && ruleOk(r, m, w, e, ad, tier))
    : list.filter(m => m.veil <= tier).map(m => [m, null]);
  if (!pool.length) return -1;
  let total = 0;
  for (const [m, r] of pool) total += r?.weight ?? m.weight;
  let x = rnd(e) * total;
  for (const [m, r] of pool) { x -= r?.weight ?? m.weight; if (x < 0) return list.indexOf(m); }
  return list.indexOf(pool[0][0]);
}
// 记录招式已使用（cooldown / once 规则读它）
export const markUsed = (e, w, m) => { (e.used ??= {})[m.id] = w.tick; };

// 保持距离：返回本帧 x 位移（有符号）。ad > keep+30 逼近（二阶段按 phase2.speed 提速），ad < keep-60 后退，否则站定
export function keepDistance(w, e, c) {
  const f = foe(c, e.type), keep = f?.keep ?? 0, sp = f?.sp ?? 2.2, p2 = phase2(e, c);
  const ad = Math.abs(w.hero.x - e.x);
  if (ad > keep + 30) return e.facing * sp * (p2 ? p2.speed : 1);
  if (ad < keep - 60) return -e.facing * sp * 1.4;
  return 0;
}
// 枪反窗口（帧）：二阶段用 phase2.parry，否则 ai.parryTicks（缺省 13）；窥视起按 veil.parryWindow 放大，
// 当前枪械更宽 / 更窄的窗口按 w.gunSpec.parryWindow（缺省 1 = 短铳）再乘一次
export function parryTicks(w, e, c) {
  const f = foe(c, e.type);
  return Math.round((phase2(e, c)?.parry ?? f?.ai?.parryTicks ?? 13) * (w.veil?.parryWindow ?? 1) * (w.gunSpec?.parryWindow ?? 1));
}
// 预警时长倍率：二阶段 phase2.windMul，否则 1
export const windMul = (e, c) => phase2(e, c)?.windMul ?? 1;
// 收招后的基础冷却
export const cooldown = (e, c) => {
  const f = foe(c, e.type), p2 = phase2(e, c);
  return (f?.cd ?? 70) + (p2 ? p2.cdShift : 20);
};

// 收招后接什么：返回 { index, wind } 或 null。
// ① 图鉴 ai.chains：after 收招后接 next；phase / maxDist 为条件；chance 缺省必接（不消耗随机数）；wind 覆盖前摇。
//    迁移前「二阶段骑士突刺后接更快的回身刺」= { after: 'thrust', next: 'thrust', phase: 2, wind: 22 }。
// ② 招式表 after + chain：收招后按概率接强化招（ad <= range+40 且 rnd < chain，消耗一次随机数）。
export function nextChain(w, e, list, done, c) {
  if (e.chain) return null;
  const tier = tierOf(w), ad = Math.abs(w.hero.x - e.x);
  for (const r of foe(c, e.type)?.ai?.chains ?? []) {
    if (r.after !== done.id || (r.phase !== undefined && e.phase !== r.phase) || (r.maxDist !== undefined && ad > r.maxDist)) continue;
    const i = list.findIndex(m => m.id === r.next);
    if (i < 0) continue;
    if (r.chance !== undefined && rnd(e) >= r.chance) continue;
    return { index: i, wind: r.wind ?? list[i].wind };
  }
  const follow = list.find(m => m.after === done.id && m.veil <= tier);
  if (follow && ad <= follow.range + 40 && rnd(e) < follow.chain) return { index: list.indexOf(follow), wind: follow.wind };
  return null;
}
// 破部位：收招招式命中 ai.breaks 时返回 { stun }，否则 undefined（硬直期间可处决）
export const breaks = (e, c, doneId) => foe(c, e.type)?.ai?.breaks?.find(b => b.after === doneId);

// 弱点判定规则在 contact.mjs（模拟层不能反向依赖）；这里再导出方便手札 / 试炼复用
export {weakOpen} from './contact.mjs'

const num = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const int = v => Number.isInteger(v) && v > 0;
const zeroInt = v => Number.isInteger(v) && v >= 0;
const str = v => typeof v === 'string' && v.length > 0;
const ROLES = ['parryable', 'armoured', 'ranged', 'flying', 'gazer', 'truesight', 'boss'];
const STATES = ['idle', 'wind', 'act', 'rec', 'stun'];

// 结构校验：抛 Error（中文），返回原对象。moves 传入时同时校验 pick / chains / breaks / weak 引用的招式 id 存在，
// 以及每种敌人至少 1 招 veil:0 + 1 招 madness、Boss 至少 3 招且带 phase2。
export function validateBestiary(data, moves) {
  const bad = msg => { throw new Error('图鉴 bestiary：' + msg); };
  if (!data || typeof data !== 'object') return bad('不是对象');
  if (!data.foes || typeof data.foes !== 'object') return bad('缺少 foes');
  if (!data.lore || typeof data.lore !== 'object') return bad('缺少 lore');
  for (const [type, f] of Object.entries(data.foes)) {
    const tag = 'foes.' + type;
    for (const key of ['name', 'trueName', 'role', 'tier']) if (!str(f[key])) return bad(tag + ' 缺少 ' + key);
    if (!ROLES.includes(f.role)) return bad(tag + ' role 未知 ' + f.role);
    for (const key of ['hp', 'sp', 'cd', 'seed']) if (!num(f[key])) return bad(tag + ' ' + key);
    if (f.keep !== undefined && !zeroInt(f.keep)) return bad(tag + ' keep');
    for (const key of ['spawn', 'fly', 'gaze']) if (f[key] !== undefined && !int(f[key])) return bad(tag + ' ' + key);
    for (const key of ['armour', 'elite']) if (f[key] !== undefined && typeof f[key] !== 'boolean') return bad(tag + ' ' + key);
    for (const key of Object.keys(f)) if (![...FOE_KEYS, 'ai', 'weak', 'weakness', 'inscription'].includes(key)) return bad(tag + ' 多余字段 ' + key);
    const list = moves ? moveTable({ moves }, type) : null;
    const ids = list && list.map(m => m.id);
    const ref = (id, what) => { if (ids && !ids.includes(id)) return bad(tag + ' ' + what + ' 引用了不存在的招式 ' + id); };
    const ai = f.ai ?? {};
    if (typeof ai !== 'object') return bad(tag + ' ai 不是对象');
    for (const key of Object.keys(ai)) if (!AI_KEYS.includes(key)) return bad(tag + ' ai 多余字段 ' + key);
    if (ai.approach !== undefined && !['walk', 'hover'].includes(ai.approach)) return bad(tag + ' ai.approach');
    if (ai.parryTicks !== undefined && !int(ai.parryTicks)) return bad(tag + ' ai.parryTicks');
    for (const r of ai.pick ?? []) {
      if (!str(r.move)) return bad(tag + ' ai.pick.move');
      ref(r.move, 'ai.pick');
      for (const key of Object.keys(r)) if (!RULE_KEYS.includes(key)) return bad(tag + ' ai.pick 多余字段 ' + key);
      for (const key of ['weight', 'minDist', 'maxDist']) if (r[key] !== undefined && !num(r[key])) return bad(tag + ' ai.pick.' + key);
      for (const key of ['veil', 'stage', 'phase', 'cooldown']) if (r[key] !== undefined && !zeroInt(r[key])) return bad(tag + ' ai.pick.' + key);
      if (r.forced !== undefined && typeof r.forced !== 'boolean') return bad(tag + ' ai.pick.forced');
      if (r.once !== undefined && typeof r.once !== 'boolean') return bad(tag + ' ai.pick.once');
    }
    for (const r of ai.chains ?? []) {
      if (!str(r.after) || !str(r.next)) return bad(tag + ' ai.chains 需要 after/next');
      ref(r.after, 'ai.chains.after'); ref(r.next, 'ai.chains.next');
      for (const key of Object.keys(r)) if (!['after', 'next', 'phase', 'chance', 'maxDist', 'wind'].includes(key)) return bad(tag + ' ai.chains 多余字段 ' + key);
      for (const key of ['phase', 'wind']) if (r[key] !== undefined && !zeroInt(r[key])) return bad(tag + ' ai.chains.' + key);
      for (const key of ['chance', 'maxDist']) if (r[key] !== undefined && !num(r[key]) || (r.chance !== undefined && r.chance > 1)) return bad(tag + ' ai.chains.' + key);
    }
    for (const r of ai.breaks ?? []) {
      if (!str(r.after) || !int(r.stun)) return bad(tag + ' ai.breaks 需要 after/stun');
      ref(r.after, 'ai.breaks');
      for (const key of Object.keys(r)) if (!['after', 'stun'].includes(key)) return bad(tag + ' ai.breaks 多余字段 ' + key);
    }
    if (ai.phase2 !== undefined) {
      for (const key of ['speed', 'windMul', 'parry', 'quakeDelay', 'stun', 'cd']) if (!num(ai.phase2[key])) return bad(tag + ' ai.phase2.' + key);
      if (typeof ai.phase2.cdShift !== 'number') return bad(tag + ' ai.phase2.cdShift');
      for (const key of Object.keys(ai.phase2)) if (!Object.keys(DEFAULT_PHASE2).includes(key)) return bad(tag + ' ai.phase2 多余字段 ' + key);
    }
    const weak = f.weak;
    if (!weak || !Array.isArray(weak.states) || !weak.states.length || !weak.states.every(s => STATES.includes(s))) return bad(tag + ' weak.states');
    if (weak.behind !== undefined && typeof weak.behind !== 'boolean') return bad(tag + ' weak.behind');
    if (weak.moves !== undefined) { if (!Array.isArray(weak.moves) || !weak.moves.length) return bad(tag + ' weak.moves'); for (const id of weak.moves) ref(id, 'weak.moves'); }
    for (const key of Object.keys(weak)) if (!['states', 'moves', 'behind'].includes(key)) return bad(tag + ' weak 多余字段 ' + key);
    if (list) {
      if (!list.length) return bad(tag + ' 招式表为空');
      if (!list.some(m => m.veil === 0)) return bad(tag + ' 缺少常驻招（veil:0）');
      if (!list.some(m => m.veil > 0)) return bad(tag + ' 缺少疯狂招（veil>0）');
      if (f.role === 'boss') {
        if (list.length < 3) return bad(tag + ' Boss 至少 3 招');
        if (!ai.phase2) return bad(tag + ' Boss 缺少 ai.phase2');
      }
      if (f.fly && list.some(m => ['shot', 'volley', 'echo'].includes(m.kind))) return bad(tag + ' 飞行型不能用投射类招式');
    }
    if (!str(f.weakness) || !str(f.inscription)) return bad(tag + ' 缺少 weakness / inscription');
    if (!str(data.lore[type])) return bad('lore 缺少 ' + type);
  }
  return data;
}
const FOE_KEYS = ['name', 'trueName', 'role', 'tier', 'hp', 'sp', 'keep', 'cd', 'seed', 'spawn', 'fly', 'gaze', 'armour', 'elite'];
const AI_KEYS = ['approach', 'parryTicks', 'pick', 'chains', 'breaks', 'phase2'];
const RULE_KEYS = ['move', 'weight', 'veil', 'minDist', 'maxDist', 'stage', 'phase', 'forced', 'cooldown', 'once'];

validateBestiary(DEFAULT_BESTIARY, DEFAULT_TABLE);

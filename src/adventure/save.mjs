// 冒险模式存档：只记录探索进度与配装，不记录战斗中间帧。
import {rooms, enemies, bells, gates, progress, reward, shrine, trueNames, hiddenProp} from './route.mjs'
import {CURSES} from './veil.mjs'
import {weapons} from './game.mjs'
import {isBoss} from './ai.mjs'
import {resolveBuild, family} from '../sim/build.mjs'

export const SAVE_VERSION = 2
const GAME = 'abyss_echo'
const ALL = rooms.map((_, id) => id)
// 终战房间 = 图鉴 role 为 boss 的敌人所在房间（断誓骑士 / 缝尸主教 / 倒悬钟灵）
const BOSSES = new Set(enemies.flatMap((type, id) => (isBoss(type) ? [id] : [])))
// 终战房间一旦留在 cleared 里，读档后 enter() 不再生成 Boss，这一局就再也打不完。
const KEEPABLE = ALL.filter(id => enemies[id] && !BOSSES.has(id))
const SHRINES = ALL.filter(id => shrine(id))
const MAX_BELLS = bells.length
const DEFAULT_WEAPON = Object.keys(weapons)[0]
const CURSE_IDS = CURSES.map(x => x.id)
const TRUE_NAMES = Object.keys(trueNames)
const SEDATIVE_ROOMS = ALL.filter(id => hiddenProp(id)?.kind === 'sedative')

export const saveKey = (version = SAVE_VERSION) => `${GAME}.save.v${version}`
export const backupKey = (version = SAVE_VERSION) => `${GAME}.save.v${version}.bak`
// 读取与清档只触碰这些键：当前版本主槽 → 备份槽 → 旧版本槽位。
const SLOTS = (() => {
  const out = []
  for (let v = SAVE_VERSION; v >= 1; v--) out.push(saveKey(v), backupKey(v))
  return out
})()

const isObj = value => !!value && typeof value === 'object' && !Array.isArray(value)
const can = (storage, ...methods) => !!storage && methods.every(m => typeof storage[m] === 'function')
const clampNum = (value, min, max, fallback) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
function intIn(value, min, max, fallback) {
  const n = clampNum(value, min, max, NaN)
  return Number.isNaN(n) ? fallback : Math.trunc(n)
}
const roomIndex = value => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < rooms.length
  ? value : null
const roomId = value => typeof value === 'number' && Number.isInteger(value) ? value
  : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN
const legalWeapon = value => typeof value === 'string' && Object.hasOwn(weapons, value) ? value : DEFAULT_WEAPON

function roomList(value, allowed) {
  if (!Array.isArray(value)) return null
  const out = []
  for (const item of value) {
    const id = roomId(item)
    if (allowed.includes(id) && !out.includes(id)) out.push(id)
  }
  return out
}

function pinList(value, visited) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    const id = roomId(item)
    if (!visited.includes(id)) continue
    const pin = String(id)
    if (!out.includes(pin)) out.push(pin)
  }
  return out
}

function wordList(value, allowed) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) if (allowed.includes(item) && !out.includes(item)) out.push(item)
  return out
}

// 用 route 自己的门锁做可达性判定，避免读档跳关。
function reachable(p) {
  const seen = new Set([0])
  const queue = [0]
  while (queue.length) {
    const id = queue.shift()
    for (const gate of gates(id, p)) {
      const to = gate.to
      if (gate.lock || !Number.isInteger(to) || to === id || seen.has(to)) continue
      seen.add(to)
      queue.push(to)
    }
  }
  return seen
}

// 非法房间退到能走得通的深处，但绝不把人直接丢进没有出口的终战房间。
const rescue = open => [...open].sort((a, b) => b - a).find(id => !BOSSES.has(id)) ?? 0

// 旧版记录没有 visited：按必然到过的房间补一份，图钉才有东西可钉。
function impliedRooms(p, room) {
  const set = new Set([0, room, ...p.cleared, ...p.lamps])
  if (p.key) set.add(1)
  if (p.wing) { set.add(2); set.add(3) }
  if (p.bells > 0) set.add(6)
  if (p.archive) set.add(7)
  if (p.shortcut) set.add(4)
  // 捷径开关是在另一侧拉下的：开过就必然到过那间房和它通向的房间
  if (p.catacomb) { set.add(13); set.add(10) }
  if (p.belfry) set.add(17)
  if (p.stacks) { set.add(22); set.add(20) }
  return [...set].sort((a, b) => a - b)
}

// 写入与读取共用：两边都归一化，坏字段在这里修好，不修改传入对象。
function normalize(raw, madnessDefault) {
  if (!isObj(raw)) return null
  const room = roomIndex(raw.room)
  if (room === null) return null
  const src = isObj(raw.p) ? raw.p : {}
  const p = progress()
  p.key = src.key === true
  p.wing = src.wing === true
  p.bridge = src.bridge === true
  p.shortcut = src.shortcut === true
  p.archive = src.archive === true
  // 三条支线捷径开关（骨窖吊闸 / 钟腹绞轮 / 书阁暗门）：丢了会把读档的人锁在门外
  p.catacomb = src.catacomb === true
  p.belfry = src.belfry === true
  p.stacks = src.stacks === true
  p.bells = intIn(src.bells, 0, MAX_BELLS, 0)
  // 诅咒只认已知 id；旧档只有 cursed:true 没有明细，补最轻的一档。
  p.curses = wordList(src.curses, CURSE_IDS)
  if (src.cursed === true && !p.curses.length) p.curses.push(CURSES[0].id)
  p.cursed = p.curses.length > 0
  p.sedatives = intIn(src.sedatives, 0, 9, 0)
  p.truenames = wordList(src.truenames, TRUE_NAMES)
  p.pickups = roomList(src.pickups, SEDATIVE_ROOMS) ?? []
  // 重放奖励：清过墓园/高塔却丢了钥匙或翼印的档会卡死，这里补回。
  for (const id of roomList(src.cleared, KEEPABLE) ?? []) reward(id, p)
  p.lamps = roomList(src.lamps, SHRINES) ?? []
  const visited = roomList(src.visited, ALL) ?? impliedRooms(p, room)
  if (!visited.includes(room)) visited.push(room)
  p.visited = visited
  p.pins = pinList(src.pins, visited)
  p.madness = clampNum(src.madness, 0, 100, madnessDefault)
  const open = reachable(p)
  return {room: open.has(room) ? room : rescue(open), p}
}

function hydrateBuild(rec, c) {
  try {
    const b = c.build
    if (!isObj(b) || !isObj(b.slots) || !isObj(b.items)) return null
    const gear = {}
    for (const [slot, id] of Object.entries(isObj(rec.gear) ? rec.gear : {})) {
      const item = b.items[id]
      if (Object.hasOwn(b.slots, slot) && typeof id === 'string' && Array.isArray(item) &&
        item[0] === family(slot)) gear[slot] = id
    }
    const surfaces = isObj(b.surfaces) ? Object.keys(b.surfaces) : []
    const surface = surfaces.includes(rec.surface) ? rec.surface : surfaces[0]
    return resolveBuild(c, gear, surface)
  } catch {
    return null
  }
}

function decode(raw) {
  let rec
  try { rec = JSON.parse(raw) } catch { return null }
  if (!isObj(rec)) return null
  const version = rec.v === undefined ? 1 : rec.v
  if (!Number.isInteger(version) || version < 1 || version > SAVE_VERSION) return null
  return rec
}

function readRaw(storage, key) {
  try {
    const raw = storage.getItem(key)
    return typeof raw === 'string' ? raw : null
  } catch {
    return null
  }
}

function load(raw, c) {
  const rec = decode(raw)
  if (!rec) return null
  const build = hydrateBuild(rec, c)
  if (!build) return null
  const norm = normalize(rec, clampNum(c?.madness?.initial, 0, 100, 0))
  if (!norm) return null
  return {p: norm.p, room: norm.room, weapon: legalWeapon(rec.weapon), build}
}

function snapshot(w) {
  if (!isObj(w) || !isObj(w.progress) || !isObj(w.build) || !isObj(w.build.gear)) return null
  const norm = normalize({room: w.room, p: w.progress}, undefined)
  if (!norm) return null
  return {v: SAVE_VERSION, room: norm.room, weapon: legalWeapon(w.weapon), gear: {...w.build.gear},
    surface: typeof w.build.surface === 'string' ? w.build.surface : undefined, p: norm.p}
}

export function writeSave(storage, w) {
  try {
    if (!can(storage, 'getItem', 'setItem')) return false
    const rec = snapshot(w)
    if (!rec) return false
    const raw = JSON.stringify(rec)
    const key = saveKey()
    const prev = readRaw(storage, key)
    try {
      if (prev === null) {
        // 新开一局：上一局的备份不该在这一局里复活。
        if (can(storage, 'removeItem')) storage.removeItem(backupKey())
      } else if (decode(prev)) {
        storage.setItem(backupKey(), prev)
      }
    } catch {
      // 备份失败不该挡住本次写入。
    }
    storage.setItem(key, raw)
    return true
  } catch {
    return false
  }
}

export function readSave(storage, c) {
  try {
    if (!can(storage, 'getItem') || !isObj(c)) return null
    for (const key of SLOTS) {
      const raw = readRaw(storage, key)
      const hit = raw === null ? null : load(raw, c)
      if (hit) return hit
    }
    return null
  } catch {
    return null
  }
}

export function clearSave(storage) {
  try {
    if (!can(storage, 'removeItem')) return false
    let ok = true
    for (const key of SLOTS) {
      try { storage.removeItem(key) } catch { ok = false }
    }
    return ok
  } catch {
    return false
  }
}

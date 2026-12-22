import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter, stepRoom} from '../src/adventure/game.mjs'
import {progress, gates} from '../src/adventure/route.mjs'
import {resolveBuild} from '../src/sim/build.mjs'
import {SAVE_VERSION, saveKey, backupKey, writeSave, readSave, clearSave} from '../src/adventure/save.mjs'

const c = JSON.parse(readFileSync(new URL('../data/demo-v1.json', import.meta.url), 'utf8'))
const BASE = {key: true, wing: true, bridge: true, cleared: [1, 2, 3], visited: [0, 1, 2, 3, 4]}

function storage(opts = {}) {
  const map = new Map()
  let used = 0
  return {
    map,
    getItem(key) {
      if (opts.blocked) throw new Error('SecurityError: 存储被禁用')
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      if (opts.blocked) throw new Error('SecurityError: 存储被禁用')
      const text = String(value)
      if (used - (map.get(key) ?? '').length + text.length > (opts.quota ?? Infinity)) {
        throw new Error('QuotaExceededError')
      }
      used += text.length - (map.get(key) ?? '').length
      map.set(key, text)
    },
    removeItem(key) {
      if (opts.blocked) throw new Error('SecurityError: 存储被禁用')
      used -= (map.get(key) ?? '').length
      map.delete(key)
    }
  }
}

function world(room = 0, patch = {}, weapon = 'blade', preset = '猎人', surface = 'stone') {
  const p = progress()
  Object.assign(p, patch)
  return enter(c, p, room, weapon, resolveBuild(c, c.build.presets[preset], surface))
}

function stored(s, key = saveKey()) {
  return JSON.parse(s.map.get(key))
}

test('roundtrip 保留进度、房间、武器与配装，且重复读取一致', () => {
  const s = storage()
  const w = world(3, {...BASE, cleared: [1, 3], lamps: [1], pins: ['1'], madness: 40, curses: ['frail'], cursed: true,
    sedatives: 2, truenames: ['hound'], pickups: [0]},
    'spear', '游隼', 'wood')
  const pBefore = JSON.stringify(w.progress)
  assert.equal(writeSave(s, w), true)
  assert.equal(JSON.stringify(w.progress), pBefore, '写入不得改动世界里的进度')

  const loaded = readSave(s, c)
  assert.equal(loaded.room, 3)
  assert.equal(loaded.weapon, 'spear')
  assert.deepEqual(loaded.p, w.progress)
  assert.deepEqual(loaded.build, w.build)
  assert.deepEqual(readSave(s, c), loaded, '读档必须可重复')
})

test('存档只写进度与配装，不写战斗中间帧', () => {
  const s = storage()
  assert.equal(writeSave(s, world(1, {key: true, madness: 30})), true)
  const rec = stored(s)
  assert.equal(rec.v, SAVE_VERSION)
  assert.deepEqual(Object.keys(rec).sort(), ['gear', 'p', 'room', 'surface', 'v', 'weapon'])
  assert.deepEqual(Object.keys(rec.p).sort(),
    ['archive', 'belfry', 'bells', 'bridge', 'catacomb', 'cleared', 'cursed', 'curses', 'key', 'lamps',
      'madness', 'pickups', 'pins', 'sedatives', 'shortcut', 'stacks', 'truenames', 'visited', 'wing'])

  // 还没接 madness 的世界：不写死 0，留给读档按配置补初值。
  const oldWorld=world(2, {key: true})
  delete oldWorld.progress.madness
  assert.equal(writeSave(s, oldWorld), true)
  assert.equal(Object.hasOwn(stored(s).p, 'madness'), false)
  assert.equal(readSave(s, c).p.madness, c.madness.initial)
})

test('第二次写入前把上一份有效记录留在备份槽，坏档可恢复', () => {
  const s = storage()
  assert.equal(writeSave(s, world(1, {key: true})), true)
  const first = s.map.get(saveKey())
  assert.equal(s.map.has(backupKey()), false, '首写不该凭空产生备份')
  assert.equal(writeSave(s, world(3, BASE)), true)
  assert.equal(s.map.get(backupKey()), first)

  s.map.set(saveKey(), '{"v":2,"room":')
  const recovered = readSave(s, c)
  assert.equal(recovered.room, 1)
  assert.deepEqual(recovered.p.cleared, [])

  s.map.set(backupKey(), 'not json')
  assert.equal(readSave(s, c), null, '主槽与备份都坏了只能当没有存档')
})

test('配额不足与存储异常返回 false，旧档保持可用', () => {
  const opts = {}
  const s = storage(opts)
  assert.equal(writeSave(s, world(1, {key: true})), true)
  const before = s.map.get(saveKey())
  opts.quota = 1
  assert.equal(writeSave(s, world(3, BASE)), false)
  assert.equal(s.map.get(saveKey()), before)
  assert.equal(readSave(s, c).room, 1)

  const tiny = storage({quota: 10})
  assert.equal(writeSave(tiny, world(1, {key: true})), false)
  assert.equal(tiny.map.size, 0)
  assert.equal(readSave(tiny, c), null)

  const dead = storage({blocked: true})
  assert.equal(writeSave(dead, world(1, {key: true})), false)
  assert.equal(readSave(dead, c), null)
  assert.equal(clearSave(dead), false)
})

test('损坏、未知版本、越界字段一律不崩', () => {
  const s = storage()
  const bad = raw => {
    s.map.set(saveKey(), raw)
    s.map.delete(backupKey())
    return readSave(s, c)
  }
  assert.equal(bad('{"v":99,"room":1,"p":{}}'), null, '未来版本不认')
  assert.equal(bad('{"v":0,"room":1,"p":{}}'), null)
  assert.equal(bad('{"v":2.5,"room":1,"p":{}}'), null)
  assert.equal(bad('{"v":2,"room":24,"p":{}}'), null, '房间越界')
  assert.equal(bad('{"v":2,"room":-1,"p":{}}'), null)
  assert.equal(bad('{"v":2,"room":"1","p":{}}'), null)
  assert.equal(bad('{"v":2,"p":{}}'), null, '缺房间')
  assert.equal(bad('[]'), null)
  assert.equal(bad('null'), null)

  s.map.set(saveKey(), JSON.stringify({v: 2, room: 0, weapon: 'nope', p: {bells: 99, madness: 999}}))   // P2：fists 已是合法武器，未知武器改用 nope
  const clamped = readSave(s, c)
  assert.equal(clamped.weapon, 'blade')
  assert.equal(clamped.p.bells, 3)
  assert.equal(clamped.p.madness, 100)

  s.map.set(saveKey(), JSON.stringify({v: 2, room: 0, weapon: 'great', p: {bells: -5, madness: -20}}))
  const low = readSave(s, c)
  assert.equal(low.weapon, 'great')
  assert.equal(low.p.bells, 0)
  assert.equal(low.p.madness, 0)
})

test('异常装备与地面逐项丢弃，配装仍能派生', () => {
  const s = storage()
  s.map.set(saveKey(), JSON.stringify({v: 2, room: 0, weapon: 'blade', surface: 'lava',
    gear: {hat: 'linen', coat: 'cloak', ringL: 'nope', tail: 'hood', shoes: 7}, p: {}}))
  const loaded = readSave(s, c)
  assert.deepEqual(loaded.build.gear, {coat: 'cloak'})
  assert.equal(loaded.build.surface, 'stone')
  assert.deepEqual(loaded.build, resolveBuild(c, {coat: 'cloak'}, 'stone'))
})

test('旧版本记录补默认值', () => {
  const s = storage()
  s.map.set(saveKey(1), JSON.stringify({v: 1, room: 2, weapon: 'great', gear: {coat: 'jacket'}, surface: 'wood',
    p: {key: true, cleared: [1], visited: [0, 1, 2], bells: 0, lamps: [], pins: []}}))
  const legacy = readSave(s, c)
  assert.equal(legacy.room, 2)
  assert.equal(legacy.weapon, 'great')
  assert.equal(legacy.p.madness, c.madness.initial)
  assert.equal(legacy.p.cursed, false)
  assert.deepEqual(legacy.p.visited, [0, 1, 2])
  assert.deepEqual(legacy.build.gear, {coat: 'jacket'})

  s.map.set(saveKey(), JSON.stringify({room: 0, gear: {}, surface: 'stone'}))
  const bare = readSave(s, c)
  assert.deepEqual(bare.p, {...progress(), visited: [0], madness: c.madness.initial, cursed: false})
  assert.deepEqual(bare.p.visited, [0])
})

test('cleared 含终战房间不会造成无 Boss 死局', () => {
  const s = storage()
  const w = world(5, {...BASE, cleared: [1, 2, 3, 5], visited: [0, 1, 2, 3, 4, 5]})
  assert.equal(w.knight, null, '胜利后的世界确实没有 Boss')
  assert.equal(writeSave(s, w), true)
  assert.deepEqual(stored(s).p.cleared, [1, 2, 3])
  assert.deepEqual(w.progress.cleared, [1, 2, 3, 5], '写入不得回改世界')

  const loaded = readSave(s, c)
  assert.equal(loaded.room, 5)
  assert.deepEqual(loaded.p.cleared, [1, 2, 3])
  const again = enter(c, loaded.p, loaded.room, loaded.weapon, loaded.build)
  assert.equal(again.knight?.type, 'boss', '读档后终战必须重新生成 Boss')
  assert.equal(again.result, null)
})

test('非法跳关被退回到有出口的可达房间', () => {
  const s = storage()
  const jump = (room, p) => {
    s.map.set(saveKey(), JSON.stringify({v: 2, room, weapon: 'blade', gear: {}, surface: 'stone', p}))
    return readSave(s, c)
  }
  const far = jump(7, {})
  assert.notEqual(far.room, 7, '没敲钟没翼印进不了书库')
  // 退回的是「可达的最深非 Boss 房」：24 间房下全新进度最深走到墓园右侧的猎人遗骸（8）
  assert.equal(far.room, 8)
  assert.ok(gates(far.room, far.p).some(g => !g.lock && Number.isInteger(g.to)), '退回的房间必须有出口')

  const boss = jump(5, {key: true, wing: true, cleared: [1, 3]})
  assert.equal(boss.room, 17, '没放吊桥进不了断誓大厅')

  const keep = jump(3, {cleared: [1, 3]})
  assert.equal(keep.room, 3)
  assert.equal(keep.p.key, true, '清过墓园必须补回铜钥')
  assert.equal(keep.p.wing, true, '清过高塔必须补回翼印')

  const deep = jump(7, {key: true, wing: true, bells: 3, cleared: [1, 3]})
  assert.equal(deep.room, 7)
})

test('魂灯去重后才给守护，图钉只留去过的房间', () => {
  const s = storage()
  s.map.set(saveKey(), JSON.stringify({v: 2, room: 5, weapon: 'blade', gear: {}, surface: 'stone',
    p: {...BASE, lamps: [1, 1, 3, 4, 3], pins: ['1', '7', 'x', 2], visited: [0, 1, 2]}}))
  const loaded = readSave(s, c)
  assert.deepEqual(loaded.p.lamps, [1, 3, 4])
  assert.deepEqual(loaded.p.pins, ['1', '2'])
  assert.equal(enter(c, loaded.p, 5, loaded.weapon, loaded.build).ward, true)

  s.map.set(saveKey(), JSON.stringify({v: 2, room: 5, weapon: 'blade', gear: {}, surface: 'stone',
    p: {...BASE, lamps: [1, 1, 1]}}))
  const dup = readSave(s, c)
  assert.deepEqual(dup.p.lamps, [1])
  assert.equal(enter(c, dup.p, 5, dup.weapon, dup.build).ward, false)
})

test('三条支线捷径开关随存档保留，无 visited 的旧档按开关补足迹', () => {
  const s = storage()
  const w = world(13, {...BASE, bells: 3, archive: true, catacomb: true, belfry: true, stacks: true, lamps: [13]})
  assert.equal(writeSave(s, w), true)
  const loaded = readSave(s, c)
  for (const flag of ['archive', 'catacomb', 'belfry', 'stacks']) assert.equal(loaded.p[flag], true, flag + ' 读档后丢失')
  assert.ok(gates(13, loaded.p).some(g => g.to === 10 && !g.lock), '骨窖吊闸读档后必须仍通向墓穴入口')

  s.map.set(saveKey(), JSON.stringify({v: 2, room: 13, weapon: 'blade', gear: {}, surface: 'stone',
    p: {key: true, wing: true, bridge: true, cleared: [1, 2, 3], bells: 3, archive: true, catacomb: true, belfry: true, stacks: true}}))
  const old = readSave(s, c)
  assert.equal(old.room, 13, '拉过吊闸的人就该能站在骨窖里')
  for (const id of [10, 13, 17, 20, 22]) assert.ok(old.p.visited.includes(id), '开关 ' + id + ' 房没被记为到过')
})

test('读档结果能直接进入并推进世界', () => {
  const s = storage()
  assert.equal(writeSave(s, world(1, {key: true})), true)
  const loaded = readSave(s, c)
  const w = enter(c, loaded.p, loaded.room, loaded.weapon, loaded.build)
  assert.equal(w.knight.type, 'hound')
  assert.equal(w.progress, loaded.p)
  for (let i = 0; i < 30; i++) assert.equal(stepRoom(w, {}, c), w)
  assert.equal(w.room, 1)
  assert.equal(w.result, null)
  assert.deepEqual(readSave(s, c).p, loaded.p, '推进世界不会改动已存的档')
})

test('clearSave 只清本游戏槽位', () => {
  const s = storage()
  assert.equal(writeSave(s, world(1, {key: true})), true)
  assert.equal(writeSave(s, world(3, BASE)), true)
  s.map.set(saveKey(1), '{"v":1,"room":0,"p":{}}')
  s.map.set('other_game.save.v1', 'keep')
  assert.equal(clearSave(s), true)
  assert.equal(s.map.has(saveKey()), false)
  assert.equal(s.map.has(backupKey()), false)
  assert.equal(s.map.has(saveKey(1)), false)
  assert.equal(s.map.get('other_game.save.v1'), 'keep')
  assert.equal(readSave(s, c), null)
})

test('重新开局后旧备份不复活', () => {
  const s = storage()
  assert.equal(writeSave(s, world(1, {key: true})), true)
  assert.equal(writeSave(s, world(3, BASE)), true)
  assert.equal(clearSave(s), true)
  assert.equal(writeSave(s, world(0)), true)
  assert.equal(s.map.has(backupKey()), false)
  const fresh = readSave(s, c)
  assert.equal(fresh.room, 0)
  assert.deepEqual(fresh.p.cleared, [])

  s.map.set(saveKey(), '{broken')
  assert.equal(readSave(s, c), null, '上一局的进度不会冒出来')
})

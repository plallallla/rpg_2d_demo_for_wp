import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DEFAULT_TABLE,KINDS,moveTable,weaponTable,validateTable,runMove,actTick} from '../src/adventure/moves.mjs'
import {moveName,moveVeil,moveCount,createEnemy,updateEnemy} from '../src/adventure/enemy.mjs'
import {FOES,recordFight,analyse} from '../src/adventure/field-data.mjs'

const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const mirror=JSON.parse(readFileSync(new URL('../data/moves.json',import.meta.url)))
const clone=o=>JSON.parse(JSON.stringify(o))
const withMoves=edit=>{const c2=clone(c);edit(c2.moves);return c2}

test('招式表结构：默认表与数据都通过校验，缺字段 / 坏值 / 多余字段一律拒绝',()=>{
  assert.equal(validateTable(DEFAULT_TABLE),DEFAULT_TABLE)
  assert.equal(validateTable(c.moves),c.moves)
  const bad=(edit,re)=>assert.throws(()=>validateTable(withMoves(edit).moves),re)
  bad(t=>{t.enemies.hound[0].kind='teleport'},/未知 kind/)
  bad(t=>{delete t.enemies.hound[0].step},/参数 step/)
  bad(t=>{t.enemies.hound[0].bottom=-1},/参数 bottom/)
  bad(t=>{t.enemies.hound[0].veil=3},/veil 必须是 0\/1\/2/)
  bad(t=>{t.enemies.hound[0].weight=0},/weight/)
  bad(t=>{t.enemies.hound[0].act=0},/\bact\b/)
  bad(t=>{t.enemies.hound[0].whoosh=1},/多余字段/)
  bad(t=>{t.enemies.hound[1].id='pounce'},/id 重复/)
  bad(t=>{t.enemies.hound.forEach(m=>m.veil=1)},/没有常驻招/)
  bad(t=>{t.enemies.hound[1].after='nope'},/after 指向不存在/)
  bad(t=>{t.enemies.hound[1].chain=1.5},/chain 应在/)
  bad(t=>{t.enemies.seer[2].vx=[3.4,2.6]},/vx 与 ticks 长度不一致/)
  bad(t=>{t.enemies.seer[1].ticks=[1,99]},/ticks 超出生效期/)
  bad(t=>{t.weapons.blade.chain=[[6,4,9]]},/chain\/heavy/)
  bad(t=>{t.weapons.blade.charge=[40,20]},/charge/)
  bad(t=>{delete t.weapons.blade},/weapons\.blade/)
  bad(t=>{t.enemies.hound=[]},/招式列表为空/)
  // 缺 enemies / weapons 整块也算坏表
  assert.throws(()=>validateTable({weapons:{}}),/缺少 enemies/)
  assert.throws(()=>validateTable(null),/不是对象/)
})

test('行为种类覆盖：每条招式的 kind 都有实现，每个种类都被至少一条招式用到',()=>{
  const used=new Set()
  for(const type of Object.keys(c.moves.enemies))for(const m of moveTable(c,type)){   // P2：图鉴 15 种敌人（原 FOES 4 种）
    assert.equal(typeof KINDS[m.kind],'function',type+'.'+m.id+' 缺实现')
    used.add(m.kind)
  }
  assert.deepEqual([...used].sort(),Object.keys(KINDS).sort())
  assert.equal(Object.keys(KINDS).length,12)   // P2 新增 dive / hop
})

test('缺 c 时回退到模块内默认表，未知敌人给空表，未知武器回退快刀',()=>{
  assert.equal(moveTable(null,'hound'),DEFAULT_TABLE.enemies.hound)
  assert.equal(moveTable({},'hound'),DEFAULT_TABLE.enemies.hound)
  assert.equal(moveTable({moves:null},'boss'),DEFAULT_TABLE.enemies.boss)
  assert.equal(moveTable(c,'nope').length,0)
  assert.equal(weaponTable(null,'great'),DEFAULT_TABLE.weapons.great)
  assert.equal(weaponTable({},'nope'),DEFAULT_TABLE.weapons.blade)
  // 传了 c 就以数据为准（按引用，不拷贝）
  assert.equal(moveTable(c,'seer'),c.moves.enemies.seer)
  assert.equal(weaponTable(c,'spear'),c.moves.weapons.spear)
})

test('moveName / moveVeil / moveCount 签名与取值不变',()=>{
  assert.deepEqual(FOES.map(moveCount),[3,3,3,4])
  assert.equal(moveCount('nope'),0)
  assert.equal(moveName('hound',0),'扑咬')
  assert.equal(moveName('nope',4),'第5招')
  assert.equal(moveName('hound',99),'第100招')
  assert.equal(moveVeil('hound',2),2)
  assert.equal(moveVeil('nope',0),0)
  assert.equal(moveName('boss',3),'回声刃')
})

test('data/moves.json 与 demo-v1.json 的 moves 块、模块默认表三份完全一致',()=>{
  assert.deepEqual(mirror,c.moves)
  assert.deepEqual(DEFAULT_TABLE,c.moves)
  // 每种敌人最后一招是沉沦强化招（图鉴合同）
  for(const type of FOES)assert.equal(moveVeil(type,moveCount(type)-1),2)
})

test('录制结果由数据驱动：改表里的数值，逐帧录制随之改变',()=>{
  const fight=(cfg,o)=>analyse(recordFight(cfg,o))
  // 参考录制：清醒的猎犬只会扑咬，720 帧内出手 4 次、被打掉 40 血
  const base=fight(c,{type:'hound',script:'observe',ticks:720,madness:0})
  assert.equal(base.totals.attacks,4)
  assert.equal(base.totals.taken,40)
  assert.deepEqual(base.moves.map(m=>m.name),['扑咬'])
  assert.equal(base.moves[0].count,4)
  // 沉沦：扑咬×3 + 回身咬×1 + 嚎叫×1
  const sunk=fight(c,{type:'hound',script:'observe',ticks:720,madness:90})
  assert.deepEqual(sunk.moves.map(m=>m.name+':'+m.count),['扑咬:3','回身咬（疯狂 1）:1','嚎叫（疯狂 2）:1'])
  // 守卫保持间距时 720 帧清醒不出手；远程 Boss 必用跃斩
  assert.equal(fight(c,{type:'guard',script:'spacing',ticks:720,madness:0}).totals.attacks,0)
  assert.deepEqual(fight(c,{type:'boss',script:'observe',ticks:1500,madness:90}).moves.map(m=>m.name+':'+m.count),
    ['跃斩:4','突刺:3','横斩（疯狂 1）:1','回声刃（疯狂 2）:1'])

  // 只改数据：扑咬伤害 10 → 1，同一个录制少掉 36 点伤害
  const soft=fight(withMoves(t=>{t.enemies.hound[0].dmg=1}),{type:'hound',script:'observe',ticks:720,madness:0})
  assert.equal(soft.totals.taken,4)
  assert.equal(soft.totals.attacks,4)
  // 只改数据：扑咬前摇加倍，录制出的预警长度跟着翻倍
  const slow=fight(withMoves(t=>{t.enemies.hound[0].wind*=2}),{type:'hound',script:'observe',ticks:720,madness:0})
  assert.equal(slow.moves[0].wind,52)
  assert.equal(base.moves[0].wind,26)
  // 只改数据：武器表的伤害同样进战斗。快刀连段 / 重击伤害改成 1，Boss 就打不死
  const duel={type:'boss',script:'assault',ticks:720,madness:0}
  const won=fight(c,duel)
  assert.equal(won.result,'won')
  assert.equal(won.totals.dealt,210)
  const weak=fight(withMoves(t=>{t.weapons.blade.chain=t.weapons.blade.chain.map(r=>[...r.slice(0,3),1]);
    t.weapons.blade.heavy=[11,6,15,1]}),duel)
  assert.equal(weak.result,'running')
  assert.equal(weak.totals.dealt,150)
})

test('行为种类逐帧等价：跃斩落地帧结束生效期，actTick 指向生效首帧',()=>{
  const leap=moveTable(c,'boss')[1]
  assert.equal(leap.kind,'leap')
  const start=101                                   // 生效期首帧（上一帧把 until 设成 100+act）
  const w={tick:start,hero:{x:0,y:450,grounded:true,hp:100},events:[],dangerBox:null}
  const e={type:'boss',move:1,x:400,y:450,dir:-1,facing:-1,vy:-leap.vy,phase:1,shots:[],wave:null,
    until:start-1+leap.act}
  assert.equal(actTick(e,leap),start)
  runMove(e,w,leap)                                  // 仍在空中
  assert.ok(e.y<450&&e.until===start-1+leap.act)
  let guard=0
  while(e.y<450&&guard++<600){w.tick++;runMove(e,w,leap)}
  assert.equal(e.y,450)
  assert.equal(e.until,w.tick,'落地帧立刻进入收招')
  assert.ok(w.events.includes('swing'))
})

test('招式表在运行时被读取：updateEnemy 从 w.physics 取招式数值',()=>{
  const c2=withMoves(t=>{t.enemies.hound[0].wind=9})
  const e=createEnemy('hound')
  const w={knight:e,physics:c2,veil:{index:0},tick:0,hero:{x:600,y:450,grounded:true,hp:100},events:[],dangerBox:null}
  e.state='idle';e.until=0;e.cd=0
  updateEnemy(w)
  assert.equal(e.state,'wind')
  // 预警长度跟着数据走（扑咬 wind 26 → 9）
  assert.equal(e.until,9)
  assert.equal(moveTable(w.physics,'hound'),c2.moves.enemies.hound)
  const e0=createEnemy('hound')
  const w0={...w,knight:e0,physics:c}
  e0.state='idle';e0.until=0;e0.cd=0
  updateEnemy(w0)
  assert.equal(e0.state,'wind')
  assert.equal(e0.until,moveTable(c,'hound')[0].wind)
})

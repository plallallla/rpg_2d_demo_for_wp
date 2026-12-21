import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initKnight,planKnight} from '../src/sim/knight.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))

// 自建夹具：只复现 step 里 planKnight → tick++ 的顺序，英雄静止，不接 combat。
function fixture(hero={}){
  const w={tick:0,result:null,
    hero:{x:260,y:450,vx:0,vy:0,grounded:true,facing:1,hp:c.player.maxHp,invulnerableUntil:0,
      action:{kind:'idle',start:0,id:0,hitIds:new Set()},...hero},
    player:{dashReadyAt:0,dashEnd:0,airDashUsed:false,coyoteUntil:0,bufferedUntil:{jump:0,dash:0}}}
  initKnight(w,c)
  return w
}
const run=(w,n,ev=[])=>{
  for(let i=0;i<n;i++){
    planKnight(w,c,ev)
    w.tick++
  }
  return ev
}
const ofType=(ev,type)=>ev.filter(e=>e.type===type)

test('出生不追击、不预警',()=>{
  const w=fixture(),ev=run(w,300)
  assert.equal(w.knight.x,680)
  assert.equal(w.knight.y,450)
  assert.equal(w.knight.hp,120)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.ai.awake,false)
  assert.equal(ev.length,0)
})

test('水平距离 320 唤醒、321 仍静止',()=>{
  const far=fixture({x:359})
  run(far,60)
  assert.equal(far.ai.awake,false)
  assert.equal(far.knight.x,680)

  const near=fixture({x:360})
  run(near,1)
  assert.equal(near.ai.awake,true)
  assert.equal(near.ai.readyAt,36)
  assert.equal(near.knight.x,678.25)
  assert.equal(near.knight.facing,-1)
})

test('唤醒后至少 36 步才出第一招',()=>{
  const w=fixture({x:620})
  run(w,36)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.knight.x,680)
  assert.equal(w.knight.vx,0)
  run(w,1)
  const a=w.knight.action
  assert.equal(a.kind,'attack')
  assert.equal(a.start,36)
  assert.equal(a.moveId,'cleave')
  assert.equal(a.id,1)
  assert.equal(a.hitIds.size,0)
})

test('第一击前有完整预警，每次举剑只发一次',()=>{
  const w=fixture({x:620}),ev=run(w,133)
  const warn=ofType(ev,'Telegraph'),blade=ofType(ev,'BladeActive')
  assert.equal(warn.length,1)
  assert.equal(blade.length,1)
  assert.deepEqual(warn[0],{type:'Telegraph',tick:54,moveId:'cleave'})
  assert.deepEqual(blade[0],{type:'BladeActive',tick:72,source:'knight',moveId:'cleave'})
  assert.ok(ev.indexOf(warn[0])<ev.indexOf(blade[0]))
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.knight.x,680)
})

test('后摇结束当步回 idle，之后才重新追击',()=>{
  const w=fixture({x:620})
  run(w,132)
  assert.equal(w.knight.action.kind,'attack')
  run(w,1)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.knight.x,680)
  run(w,1)
  assert.equal(w.knight.action.kind,'attack')
  assert.equal(w.knight.action.moveId,'cleave')
})

test('按重劈、重劈、推撞循环',()=>{
  const w=fixture({x:620}),ev=run(w,600)
  const blade=ofType(ev,'BladeActive')
  assert.deepEqual(blade.map(e=>e.moveId),['cleave','cleave','shove','cleave','cleave','shove'])
  assert.deepEqual(blade.map(e=>e.tick),[72,169,272,365,462,565])
  assert.equal(ofType(ev,'Telegraph').length,6)
  assert.equal(w.ai.patternIndex,6)
})

test('举剑后锁向、停步，收招完才转身追',()=>{
  const w=fixture({x:620})
  run(w,37)
  assert.equal(w.knight.action.kind,'attack')
  w.hero.x=900
  run(w,50)
  assert.equal(w.knight.action.kind,'attack')
  assert.equal(w.knight.x,680)
  assert.equal(w.knight.facing,-1)
  assert.equal(w.knight.vx,0)
  run(w,50)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.knight.facing,1)
  assert.equal(w.knight.x,687)
})

test('推撞的提示与生效时间点',()=>{
  const w=fixture({x:620})
  w.ai.patternIndex=2
  const ev=run(w,134)
  assert.deepEqual(ofType(ev,'Telegraph')[0],{type:'Telegraph',tick:54,moveId:'shove'})
  assert.deepEqual(ofType(ev,'BladeActive')[0],{type:'BladeActive',tick:78,source:'knight',moveId:'shove'})
  assert.equal(w.knight.action.kind,'attack')
  run(w,1)
  assert.equal(w.knight.action.kind,'idle')
})

test('距离 86 站定出招，87 先追一步',()=>{
  const near=fixture({x:594})
  run(near,1)
  assert.equal(near.knight.x,680)
  run(near,36)
  assert.equal(near.knight.action.kind,'attack')

  const far=fixture({x:593})
  run(far,1)
  assert.equal(far.knight.x,678.25)
  run(far,36)
  assert.equal(far.knight.action.kind,'attack')
  assert.equal(far.knight.action.start,36)
})

test('垂直重叠才出招：脚下 369 可以，368 不行',()=>{
  const low=fixture({x:620,y:369})
  run(low,37)
  assert.equal(low.knight.action.kind,'attack')

  const high=fixture({x:620,y:368})
  const ev=run(high,200)
  assert.equal(high.knight.action.kind,'idle')
  assert.equal(high.knight.x,620)
  assert.equal(ev.length,0)
})

test('主角站台上时骑士停在台下，不出招',()=>{
  const w=fixture({x:500,y:324}),ev=run(w,400)
  assert.equal(w.knight.x,500)
  assert.equal(w.knight.y,450)
  assert.equal(w.knight.grounded,true)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(ev.length,0)
})

test('追击速度 105 与右墙',()=>{
  const w=fixture({x:500,y:450})
  run(w,10)
  assert.equal(w.knight.x,662.5)
  assert.equal(w.knight.vx,-105)
  assert.equal(w.knight.action.kind,'idle')

  const wall=fixture({x:944,y:324})
  run(wall,200)
  assert.equal(wall.knight.x,940)
  assert.equal(wall.knight.vx,0)
  assert.equal(wall.knight.facing,1)
})

test('背对时先转身再追',()=>{
  const w=fixture({x:900,y:324})
  run(w,1)
  assert.equal(w.knight.facing,1)
  assert.equal(w.knight.x,681.75)
  w.hero.x=100
  run(w,1)
  assert.equal(w.knight.facing,-1)
  assert.equal(w.knight.x,680)
})

test('HP 归零转 dead，中断招式且不再行动',()=>{
  const w=fixture({x:620})
  run(w,40)
  assert.equal(w.knight.action.kind,'attack')
  w.knight.hp=0
  const ev=run(w,100)
  assert.equal(w.knight.action.kind,'dead')
  assert.equal(ev.length,0)
  assert.equal(w.knight.x,680)
  run(w,100)
  assert.equal(w.knight.action.kind,'dead')
  assert.equal(w.knight.x,680)
})

test('终局后不再更新',()=>{
  const w=fixture({x:620})
  w.result='won'
  const ev=run(w,100)
  assert.equal(w.knight.x,680)
  assert.equal(w.knight.action.kind,'idle')
  assert.equal(w.ai.awake,false)
  assert.equal(ev.length,0)
})

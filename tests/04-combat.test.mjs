import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveBuild} from '../src/sim/build.mjs'
import {stepMotion} from '../src/sim/motion.mjs'
import {initCombat,prepareHero,resolveCombat} from '../src/sim/combat.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const LIGHT=4,HEAVY=8,DASH=2
// 自建夹具：骑士动作由测试直接摆放，不依赖 AI 与装配；步序按合同 prepareHero → motion → combat
const make=(o={})=>{
  const [hx,hy]=c.room.playerFeet,[kx,ky]=c.room.knightFeet
  const w={tick:0,build:resolveBuild(c,c.build.presets.猎人,'stone'),
    hero:{x:hx,y:hy,vx:0,vy:0,grounded:true,facing:1,hp:c.player.maxHp,invulnerableUntil:0},
    player:{dashReadyAt:0,dashEnd:0,airDashUsed:false,coyoteUntil:0,bufferedUntil:{jump:0,dash:0}},
    knight:{x:kx,y:ky,vx:0,vy:0,grounded:true,facing:-1,hp:c.knight.maxHp,invulnerableUntil:0,
      action:{kind:'idle',start:0,id:0,hitIds:new Set()}}}
  initCombat(w,c)
  Object.assign(w.hero,o.hero||{})
  Object.assign(w.knight,o.knight||{})
  return w
}
const step=(w,i={})=>{
  const events=[],raw={axis:0,held:0,pressed:0,released:0,...i}
  stepMotion(w,prepareHero(w,raw,c,events),c,events)
  resolveCombat(w,c,events)
  w.tick++
  return events
}
const until=(w,n,i={})=>{const ev=[];while(w.tick<n)ev.push(...step(w,i));return ev}
const press=(w,n,i={})=>[...until(w,n),...step(w,i)]
const hits=ev=>ev.filter(e=>e.type==='Hit').map(e=>`${e.target}:${e.moveId}:${e.amount}`)
const blades=ev=>ev.filter(e=>e.type==='BladeActive').map(e=>[e.tick,e.source,e.moveId])
const knightSwing=(w,id='cleave',age=36)=>{
  w.knight.action={kind:'attack',start:w.tick-age,id:1,moveId:id,hitIds:new Set()}
}

test('light segment hits once at windup end, then returns to idle',()=>{
  const w=make({hero:{x:600}})
  press(w,0,{pressed:LIGHT})
  assert.equal(w.hero.action.moveId,'light1')
  until(w,5)
  const ev=step(w)
  assert.deepEqual(blades(ev),[[5,'hero','light1']])
  assert.deepEqual(hits(ev),['knight:light1:8'])
  until(w,19)
  assert.deepEqual(hits(step(w)),[])
  assert.equal(w.hero.action.kind,'idle')
  assert.equal(w.hero.action.start,19)
  assert.equal(w.knight.hp,112)
})

test('chain: buffer only in last 7 recovery ticks, wraps to light1, no auto-continue',()=>{
  const w=make({hero:{x:600}})
  press(w,0,{pressed:LIGHT})
  press(w,6,{pressed:LIGHT})           // 有效期按下不缓冲
  until(w,19)
  step(w)
  assert.equal(w.hero.action.kind,'idle')
  press(w,20,{pressed:LIGHT})          // light1 start=20
  press(w,32,{pressed:LIGHT})          // age 12，窗口 12..18
  until(w,39)
  step(w)                              // 结束当步启动下一段
  assert.equal(w.hero.action.moveId,'light2')
  assert.equal(w.hero.action.start,39)
  until(w,44)
  assert.deepEqual(hits(step(w)),['knight:light2:10'])
  press(w,51,{pressed:LIGHT})
  until(w,58)
  step(w)
  assert.equal(w.hero.action.moveId,'light3')
  until(w,65)
  assert.deepEqual(hits(step(w)),['knight:light3:14'])
  press(w,76,{pressed:LIGHT})          // 第三段末预输入回到第一段
  until(w,83)
  step(w)
  assert.equal(w.hero.action.moveId,'light1')
  // 8+8+10+14，第三段预输入的 light1 尚未生效
  assert.equal(w.knight.hp,120-8-8-10-14)
  // 一直按住不松不续刀
  const w2=make({hero:{x:600}})
  press(w2,0,{pressed:LIGHT})
  until(w2,20,{held:LIGHT})
  assert.equal(w2.hero.action.kind,'idle')
  assert.equal(w2.knight.hp,112)
})

test('reach, facing and vertical overlap decide the hit',()=>{
  for(const [x,f,ok] of [[588,1,true],[587,1,false],[600,-1,false],[600,1,true]]){
    const w=make({hero:{x,facing:f}})
    press(w,0,{pressed:LIGHT})
    until(w,5)
    assert.equal(hits(step(w)).length,ok?1:0,`x=${x} facing=${f}`)
  }
  // 主角在左台、骑士在台下：垂直无交集
  const high=make({hero:{x:100,y:324},knight:{x:100,y:450}})
  press(high,0,{pressed:LIGHT})
  until(high,5)
  assert.equal(hits(step(high)).length,0)
  const low=make({hero:{x:100,y:324},knight:{x:100,y:399}})
  press(low,0,{pressed:LIGHT})
  until(low,5)
  assert.deepEqual(hits(step(low)),['knight:light1:8'])
})

test('attack locks facing through windup and active, free in recovery',()=>{
  const w=make({hero:{x:600}})
  press(w,0,{pressed:LIGHT})
  until(w,2,{axis:-1})
  assert.equal(w.hero.facing,1)
  until(w,5)
  assert.equal(hits(step(w)).length,1)
  until(w,9,{axis:-1})
  assert.equal(w.hero.facing,1)
  step(w,{axis:-1})
  assert.equal(w.hero.facing,-1)
})

test('heavy: tap 16, full charge 30, ground only, dash cancels charge',()=>{
  const w=make({hero:{x:600}})
  press(w,0,{pressed:HEAVY,held:HEAVY})
  assert.equal(w.hero.action.kind,'charge')
  assert.deepEqual(hits(until(w,10,{held:HEAVY})),[])
  step(w,{released:HEAVY})
  assert.equal(w.hero.action.kind,'attack')
  assert.equal(w.hero.action.charged,false)
  until(w,20)
  assert.deepEqual(hits(step(w)),['knight:heavy:16'])
  const full=make({hero:{x:600}})
  press(full,0,{pressed:HEAVY,held:HEAVY})
  assert.deepEqual(hits(until(full,36,{held:HEAVY})),[])
  step(full,{held:HEAVY})               // 满 36 步自动释放
  assert.equal(full.hero.action.charged,true)
  until(full,46)
  assert.deepEqual(hits(step(full)),['knight:heavy:30'])
  const hp=full.knight.hp
  until(full,80,{held:HEAVY})           // 继续按住不重放
  assert.equal(full.hero.action.kind,'idle')
  assert.equal(full.knight.hp,hp)
  const air=make({hero:{x:600,y:440,grounded:false}})
  step(air,{pressed:HEAVY,held:HEAVY})
  assert.equal(air.hero.action.kind,'idle')
  const cancel=make({hero:{x:600}})
  step(cancel,{pressed:HEAVY})
  const ev=step(cancel,{pressed:DASH})
  assert.ok(ev.some(e=>e.type==='Dash'))
  assert.equal(cancel.hero.action.kind,'idle')
})

test('knight hit hurts hero for 12 ticks, interrupts and grants 39 ticks immunity',()=>{
  const w=make({hero:{x:600}})
  knightSwing(w)                          // 本步生效
  const ev=step(w,{pressed:LIGHT})        // 主角前摇未到，被先手打断
  assert.deepEqual(hits(ev),['hero:cleave:18'])
  assert.equal(w.hero.hp,82)
  assert.equal(w.hero.action.kind,'hurt')
  assert.equal(w.hero.invulnerableUntil,39)
  assert.equal(w.lastDamageMove,'cleave')
  const blocked=until(w,12,{pressed:LIGHT})
  assert.equal(w.hero.action.kind,'hurt')
  assert.deepEqual(hits(blocked),[])
  step(w)
  assert.equal(w.hero.action.kind,'idle')
  // 无敌 39 步内不受伤；到期后新的一段招式仍可命中
  knightSwing(w,'shove',42)
  assert.deepEqual(hits(step(w)),[])
  assert.equal(w.hero.hp,82)
  until(w,39)
  knightSwing(w,'shove',42)
  assert.deepEqual(hits(step(w)),['hero:shove:14'])
  assert.equal(w.hero.hp,68)
  assert.equal(w.lastDamageMove,'shove')
})

test('dash i-frames block the hit and consume that swing',()=>{
  const w=make({hero:{x:600}})
  knightSwing(w)
  const ev=step(w,{pressed:DASH})
  assert.ok(ev.some(e=>e.type==='Dash'))
  assert.deepEqual(hits(ev),[])
  assert.equal(w.hero.hp,100)
  assert.ok(w.knight.action.hitIds.has('hero'))
  assert.deepEqual(hits(until(w,6)),[])
  assert.equal(w.hero.hp,100)
})

test('both hits land the same step; outcome decided once, no updates after',()=>{
  const both=make({hero:{x:600,hp:8},knight:{hp:8}})
  knightSwing(both,'cleave',31)           // 与 light1 同在 tick 5 生效
  press(both,0,{pressed:LIGHT})
  until(both,5)
  const ev=step(both)
  assert.deepEqual(hits(ev).sort(),['hero:cleave:18','knight:light1:8'])
  assert.equal(both.result,'lost')        // 双方同死判负
  assert.deepEqual(ev.filter(e=>e.type==='Ended').map(e=>e.result),['lost'])
  assert.equal(both.hero.action.kind,'dead')
  const after=until(both,40,{pressed:LIGHT})
  assert.deepEqual(hits(after),[])
  assert.equal(after.filter(e=>e.type==='Ended').length,0)
  assert.equal(both.hero.hp,0)
  const win=make({hero:{x:600},knight:{hp:8}})
  press(win,0,{pressed:LIGHT})
  until(win,5)
  const ev2=step(win)
  assert.equal(win.result,'won')
  assert.deepEqual(ev2.filter(e=>e.type==='Ended').map(e=>e.result),['won'])
  assert.equal(win.hero.hp,100)
  assert.deepEqual(hits(until(win,40)),[])
})

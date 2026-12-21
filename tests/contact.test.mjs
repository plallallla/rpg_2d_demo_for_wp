import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter,stepRoom} from '../src/adventure/game.mjs'
import {progress} from '../src/adventure/route.mjs'
import {body,intersects,aim} from '../src/adventure/contact.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
function duel(distance=70){
  const w=enter(c,progress(),2)
  w.hero.x=w.knight.x-distance
  return w
}
function step(w,pressed=0,axis=0){
  stepRoom(w,{pressed,held:pressed,axis,released:0},c)
}
test('walking cannot cross a living guard, dash can',()=>{
  const w=duel()
  for(let i=0;i<30;i++){
    step(w,0,1)
    assert.ok(w.hero.x<w.knight.x)
    assert.ok(!intersects(body(w.hero),body(w.knight)))
  }
  step(w,2,1)
  for(let i=0;i<9;i++)step(w,0,1)
  assert.ok(w.hero.x>w.knight.x)
})
test('active swing can connect after first frame but does not hit twice',()=>{
  const w=duel(200),e=w.knight
  step(w,4)
  while(w.tick<=6)step(w)
  assert.equal(e.hp,e.maxHp)
  e.x=w.hero.x+80
  step(w)
  const hp=e.hp
  assert.ok(hp<e.maxHp)
  for(let i=0;i<9;i++)step(w)
  assert.equal(hp,e.hp)
})
test('counter timing and feedback match the actual guard attack',()=>{
  for(const [left,open] of [[14,false],[13,true],[1,true],[0,false]]){
    const w=duel(),e=w.knight
    Object.assign(e,{state:'wind',until:left})
    step(w)
    assert.equal(aim(w)==='弹反',open)
    step(w,16)
    assert.equal(w.events.includes('parry'),open)
    assert.equal(w.ammo,5)
  }
})
test('vertical separation, facing, range and ammunition deny parry',()=>{
  for(const setup of [w=>w.hero.y-=120,w=>w.hero.facing=-1,w=>w.hero.x-=240,w=>w.ammo=0]){
    const w=duel()
    w.knight.parryOpen=true
    setup(w)
    assert.notEqual(aim(w),'弹反')
    step(w,16)
    assert.ok(!w.events.includes('parry'))
  }
})
test('hit stop preserves one execute input and freezes timers',()=>{
  const w=duel()
  w.knight.parryOpen=true
  step(w,16)
  const t=w.tick
  step(w,4)
  assert.equal(w.tick,t)
  let count=0
  for(let n=0;n<60;n++){step(w);if(w.events.includes('execute'))count++}
  assert.equal(count,1)
})

test('winch extends the walkable floor after the drawbridge finishes lowering',()=>{
  const p=progress()
  p.wing=true
  const w=enter(c,p,0)
  Object.assign(w.hero,{x:480,y:196})
  step(w,128)
  assert.equal(w.physics.room.oneWay[0].right,595)
  for(let i=0;i<24;i++)step(w)
  w.hero.x=636
  step(w)
  assert.equal(w.hero.y,196)
  w.hero.x=670
  step(w)
  assert.equal(w.hero.grounded,false)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter,stepRoom} from '../src/adventure/game.mjs'
import {progress,travel,gates,reward,shrine} from '../src/adventure/route.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const input=(pressed=0,held=0,axis=0,released=0)=>({pressed,held,axis,released})

test('魂灯均可用跳跃点亮，点亮不重复，三盏仅抵挡终战第一击',()=>{
  const p=progress()
  assert.equal(enter(c,p,5).ward,false)
  for(const room of [1,3,4]){
    if(room!==4)reward(room,p)
    const a=shrine(room),w=enter(c,p,room)
    w.hero.x=a.x
    // A single jump reaches the first shrine, the later ones require the wing.
    for(let t=0;t<105;t++)stepRoom(w,input(t===0||t===24?1:0,1),c)
    assert.equal(w.hero.y,a.y)
    assert.equal(w.hero.grounded,true)
    stepRoom(w,input(128),c)
    assert.ok(w.events.includes('pickup'))
    stepRoom(w,input(128),c)
    // 已点亮的魂灯不再重复点亮，但作为存档点可以休息
    assert.ok(!w.events.includes('pickup'))
    assert.ok(w.events.includes('rest'))
    assert.equal(enter(c,p,5).ward,room===4)
  }
  assert.deepEqual(p.lamps,[1,3,4])
  const w=enter(c,p,5)
  w.knight.quakeAt=1
  for(let i=0;i<55;i++)stepRoom(w,input(),c)
  assert.equal(w.hero.hp,100)
  assert.equal(w.ward,false)
  w.knight.quakeAt=w.tick
  stepRoom(w,input(),c)
  assert.equal(w.hero.hp,78)
})

test('钥匙、能力与绞盘分别阻挡早到，捷径双向',()=>{
  const p=progress()
  const go=(id,to)=>travel(id,p,gates(id,p).find(g=>g.to===to))
  assert.equal(go(0,2),0)
  assert.equal(go(2,4),2)
  assert.equal(go(0,4),0)
  reward(1,p)
  assert.equal(go(0,2),2)
  reward(3,p)
  assert.equal(go(2,4),4)
  assert.equal(go(4,5),4)
  assert.equal(go(4,0),0)
  go(0,'lever')
  assert.equal(go(0,4),4)
  assert.equal(go(4,5),5)
})

test('实跳：单跳上不去，二段跳能落在机关上',()=>{
  for(const wing of [false,true]){
    const p=progress()
    p.wing=wing
    let w=enter(c,p,0)
    w.hero.x=480
    for(let t=0;t<90;t++)w=stepRoom(w,input(t===0||t===24?1:0,1),c)
    assert.equal(w.hero.y,wing?196:450)
    stepRoom(w,input(128),c)
    assert.equal(p.bridge,wing)
  }
})

test('房间清场前封锁，死亡重试，清场后奖励和通行',()=>{
  const p=progress()
  let w=enter(c,p,1)
  w.hero.x=880
  w=stepRoom(w,input(128),c)
  assert.equal(w.room,1)
  w.knight.hp=0
  w=stepRoom(w,input(),c)
  assert.equal(p.key,true)
  w=stepRoom(w,input(128),c)
  assert.equal(w.room,0)
  assert.equal(enter(c,p,1).knight,null)
  assert.equal(enter(c,p,5).knight.phase,1)
})

test('Boss 半血转阶段、胜利只在终章',()=>{
  let w=enter(c,progress(),5)
  w.knight.hp=99
  stepRoom(w,input(),c)
  assert.equal(w.knight.phase,2)
  w.knight.hp=0
  stepRoom(w,input(),c)
  assert.equal(w.result,'won')
})

test('凝视者一轮只发一枚弹，枪反硬直取消下一轮',()=>{
  const w=enter(c,progress(),3)
  let max=0
  for(let t=0;t<140;t++){
    stepRoom(w,input(),c)
    max=Math.max(max,w.knight.shots.length)
  }
  assert.equal(max,1)
  w.knight.state='wind'
  w.knight.parryOpen=true
  w.knight.stunUntil=w.tick+60
  stepRoom(w,input(),c)
  assert.equal(w.knight.parryOpen,false)
  assert.equal(w.knight.state,'idle')
})

test('面向近敌 Q 反制扣弹，J 只处决一次',()=>{
  const w=enter(c,progress(),2)
  w.hero.x=w.knight.x-65
  w.knight.parryOpen=true
  w.ammo=3
  stepRoom(w,input(16),c)
  assert.equal(w.ammo,2)
  assert.ok(w.events.includes('parry'))
  for(let i=0;i<55;i++)stepRoom(w,input(i===10?4:0),c)
  assert.equal(w.ammo,4)
  assert.equal(w.knight.hp,w.knight.maxHp-65)
})

test('三种武器均能实战通过全部遭遇，包含 Boss 二阶段',()=>{
  for(const weapon of ['blade','great','spear'])for(const room of [1,2,3,5]){
    const w=enter(c,progress(),room,weapon)
    let second=false
    while(w.tick<1800&&w.knight&&!w.result){
      if(w.knight.phase===2)second=true
      const dx=w.knight.x-w.hero.x
      stepRoom(w,input(w.tick%7===0?4:0,0,Math.abs(dx)>60?Math.sign(dx):0),c)
    }
    assert.equal(w.knight,null,weapon+' room '+room)
    if(room===5)assert.ok(second&&w.result==='won')
  }
})

test('从入口只用方向、跳跃、轻击、交互，按钟桥捷径路线通关',()=>{
  let w=enter(c,progress(),0)
  const send=i=>{w=stepRoom(w,i,c)}
  function door(x,to,high=false){
    for(let i=0;i<240&&Math.abs(w.hero.x-x)>6;i++)send(input(0,0,Math.sign(x-w.hero.x)))
    for(let i=0;i<14;i++)send(input())
    if(high)for(let t=0;t<90;t++)send(input(t===0||t===24?1:0,1))
    for(let i=0;i<40&&!w.hero.grounded;i++)send(input())
    // The lowered bridge extends the take-off edge; correct aerial drift after landing.
    for(let i=0;i<80&&Math.abs(w.hero.x-x)>24;i++)send(input(0,0,Math.sign(x-w.hero.x)))
    send(input(128))
    for(let i=0;i<12&&w.room!==to;i++)send(input())
    assert.equal(w.room,to)
    while(w.knight&&w.tick<1500&&!w.result){
      const d=w.knight.x-w.hero.x
      send(input(w.tick%7?0:4,0,Math.abs(d)>60?Math.sign(d):0))
    }
    assert.equal(w.knight,null)
  }
  door(80,1);door(880,0);door(880,2);door(880,3);door(80,2)
  door(480,4,true);door(405,0);door(480,0,true)
  assert.equal(w.progress.bridge,true)
  door(695,4);door(880,5)
  assert.equal(w.result,'won')
})

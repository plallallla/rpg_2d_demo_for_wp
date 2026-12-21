import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter,stepRoom} from '../src/adventure/game.mjs'
import {progress,travel,gates,reward,togglePin} from '../src/adventure/route.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const input=(pressed=0,held=0,axis=0,released=0)=>({pressed,held,axis,released})
const go=(id,p,to)=>travel(id,p,gates(id,p).find(g=>g.to===to))

// 只用真实输入推进：axis 行走、跳跃键单跳/二段跳、F(128) 交互，不改进度假装完成。
function driver(w){
  const send=i=>{w=stepRoom(w,i,c)}
  const settle=()=>{for(let i=0;i<60&&(i<14||!w.hero.grounded);i++)send(input())}
  const walk=x=>{for(let i=0;i<240&&Math.abs(w.hero.x-x)>6;i++)send(input(0,0,Math.sign(x-w.hero.x)));settle()}
  const leap=double=>{for(let t=0;t<110;t++)send(input(t===0||(double&&t===24)?1:0,1))}
  const use=()=>{send(input(128));return w.events}
  return {get w(){return w},get room(){return w.room},send,walk,leap,use,
    ring:(x,double)=>{walk(x);leap(double);return use()},
    door:x=>{walk(x);use();settle()}}
}

test('铜钥：猎犬未杀时水窖门锁死，实战击杀后按 F 进入沉钟水窖',()=>{
  const p=progress()
  assert.equal(go(1,p,6),1)
  const d=driver(enter(c,p,1))
  while(d.w.knight&&d.w.tick<1500&&!d.w.result){
    const e=d.w.knight.x-d.w.hero.x
    d.send(input(d.w.tick%7?0:4,0,Math.abs(e)>60?Math.sign(e):0))
  }
  assert.equal(d.w.knight,null)
  assert.equal(p.key,true)
  assert.equal(go(1,p,6),6)
  d.door(80)
  assert.equal(d.room,6)
  assert.deepEqual(p.visited,[1,6])
})

test('三口钟须按低→中→高，敲错归零；无翼印从地面直跳够不到高钟，也进不了书库',()=>{
  const p=progress()
  const d=driver(enter(c,p,6))
  assert.deepEqual(d.ring(200),['low'])
  assert.equal(p.bells,1)
  assert.deepEqual(d.use(),['wrong'])
  assert.equal(p.bells,0)
  d.ring(200)
  assert.deepEqual(d.ring(760),['mid'])
  assert.deepEqual(d.ring(480,true),[])
  assert.equal(d.w.hero.y,450)
  assert.equal(p.bells,2)
  d.door(80)
  assert.equal(d.room,6)
  assert.equal(d.w.feedback,'需敲响三钟')
})

test('翼印：二段跳敲高钟进书库；取书前捷径双向锁死，取书后 7↔3 互通',()=>{
  const p=progress()
  reward(1,p)
  reward(3,p)
  assert.equal(go(6,{...progress(),bells:3},7),6)
  assert.equal(go(3,p,7),3)
  const d=driver(enter(c,p,6))
  assert.deepEqual(d.ring(480,true),['wrong'])
  d.ring(200)
  d.ring(760)
  assert.deepEqual(d.ring(480,true),['high'])
  assert.equal(d.w.hero.y,205)
  assert.equal(p.bells,3)
  d.door(80)
  assert.equal(d.room,7)
  d.door(880)
  assert.equal(d.room,7)
  assert.equal(d.w.feedback,'先取回声抄本')
  d.walk(705)
  d.leap(true)
  assert.equal(d.w.hero.y,210)
  assert.deepEqual(d.use(),['archive'])
  assert.equal(p.archive,true)
  assert.deepEqual(d.use(),[])
  d.door(880)
  assert.equal(d.room,3)
  assert.equal(go(3,p,7),7)
  d.door(880)
  assert.equal(d.room,7)
  assert.deepEqual(p.visited,[6,7,3])
})

test('抄本让首次有效 Q 枪反免弹，且只免一次；无抄本每次扣弹',()=>{
  for(const archive of [false,true]){
    const p=progress()
    p.archive=archive
    const w=enter(c,p,3)
    const ammo=[]
    for(let n=0;n<2;n++){
      let ok=false
      // 走近凝视者，等它蓄势进入金环窗口才按 Q，保证是有效枪反。
      for(let t=0;t<400&&!ok;t++){
        const e=w.knight,dx=e.x-w.hero.x
        stepRoom(w,input(e.parryOpen&&Math.abs(dx)<200?16:0,0,Math.abs(dx)<100?0:Math.sign(dx)),c)
        ok=w.events.includes('parry')
      }
      assert.ok(ok,'第 '+(n+1)+' 次枪反成功')
      ammo.push(w.ammo)
    }
    assert.deepEqual(ammo,archive?[6,5]:[5,4])
  }
})

test('地图：visited 只记录进入过的房间且不重复，togglePin 仅对已访问房间开关',()=>{
  const p=progress()
  togglePin(p,6)
  assert.deepEqual(p.pins,[])
  enter(c,p,6)
  enter(c,p,7)
  enter(c,p,6)
  assert.deepEqual(p.visited,[6,7])
  togglePin(p,6)
  assert.deepEqual(p.pins,['6'])
  togglePin(p,7)
  assert.deepEqual(p.pins,['6','7'])
  togglePin(p,6)
  assert.deepEqual(p.pins,['7'])
  togglePin(p,3)
  assert.deepEqual(p.pins,['7'])
})

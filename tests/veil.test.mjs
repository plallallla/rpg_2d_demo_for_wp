import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter,stepRoom} from '../src/adventure/game.mjs'
import {progress,hiddenProp,platforms,shrine} from '../src/adventure/route.mjs'
import {updateEnemy} from '../src/adventure/enemy.mjs'
import {hurtHero} from '../src/adventure/contact.mjs'
import {stageIndex,gain,syncVeil,witness,advanceVeil,onShot,cfg,PEEK,SUNK} from '../src/adventure/veil.mjs'
import {writeSave,readSave,saveKey} from '../src/adventure/save.mjs'
import {paintGame} from '../src/adventure/presentation.mjs'

const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const input=(pressed=0,held=0,axis=0)=>({pressed,held,axis,released:0})
const m=cfg(c)
const mad=(room,madness,extra={})=>{const p={...progress(),madness,...extra};return enter(c,p,room)}
const run=(w,ticks,make)=>{for(let t=0;t<ticks&&!w.result;t++)stepRoom(w,make?make(t):input(),c)}

test('阶段阈值：清醒 0–24 / 低语 25–49 / 窥视 50–74 / 沉沦 75–99，100 触发见证',()=>{
  for(const [value,index] of [[0,0],[24,0],[25,1],[49,1],[50,2],[74,2],[75,3],[99,3]])assert.equal(stageIndex(value,c),index,'madness '+value)
  const w=mad(0,0)
  gain(w,100,'test',c)
  assert.equal(w.progress.madness,m.witness.dropTo)
  assert.ok(w.events.includes('witness'))
  assert.ok(w.events.includes('veil-up'))
})

test('增减表：开枪 +2、强化射击 +5、枪反 +1、处决 −12/−15、精英击杀 −5、镇定 −20',()=>{
  const w=mad(0,0)
  for(const [kind,amount] of [['shot',2],['special',5],['failed',6],['parry',1]]){
    w.progress.madness=0;syncVeil(w,c)
    onShot(w,c,kind)
    assert.equal(w.progress.madness,amount,kind)
  }
  // 枪反成功：面向近敌按 Q
  const parry=mad(2,10)
  parry.hero.x=parry.knight.x-65;parry.knight.parryOpen=true;parry.ammo=3
  stepRoom(parry,input(16),c)
  assert.equal(parry.progress.madness,11)
  // 处决猎犬 −12；处决精英 −15
  for(const [room,expected] of [[1,-12],[2,-15]]){
    const x=mad(room,40)
    x.knight.stunUntil=x.tick+60;x.knight.executeUntil=x.tick+60
    x.hero.x=x.knight.x-60;x.hero.y=x.knight.y
    stepRoom(x,input(4),c)
    for(let t=0;t<16;t++)stepRoom(x,input(),c)
    assert.equal(x.progress.madness,40+expected,'room '+room)
  }
  // 精英非处决击杀 −5，猎犬击杀 0
  for(const [room,expected] of [[1,40],[3,35]]){
    const x=mad(room,40)
    x.knight.hp=1;x.hero.x=x.knight.x-60;x.hero.y=x.knight.y;x.knight.stunUntil=0
    stepRoom(x,input(4),c)
    for(let t=0;t<12&&x.knight;t++)stepRoom(x,input(),c)
    assert.equal(x.knight,null,'room '+room)
    assert.equal(x.progress.madness,expected,'room '+room)
  }
  const s=mad(0,60,{sedatives:2})
  assert.equal(s.progress.sedatives,2)
  stepRoom(s,input(1024),c)
  assert.equal(s.progress.madness,40);assert.equal(s.progress.sedatives,1);assert.ok(s.events.includes('sedative'))
  stepRoom(s,input(1024),c)
  stepRoom(s,input(1024),c)
  assert.equal(s.progress.madness,20,'没有镇定剂就不再降')
})

test('枪反失败 +6，窥视起额外硬直；沉沦枪反成功触发回声反击',()=>{
  const w=mad(3,50)
  w.knight.state='wind';w.knight.until=w.tick+30;w.knight.parryOpen=false
  w.hero.x=w.knight.x-120
  stepRoom(w,input(16),c)
  assert.equal(w.progress.madness,56)
  assert.ok(w.wp.cd>=m.gun.failRecovery)
  const s=mad(2,80)
  s.hero.x=s.knight.x-65;s.knight.parryOpen=true
  const hp=s.knight.hp
  stepRoom(s,input(16),c)
  assert.equal(s.progress.madness,81)
  run(s,40)
  assert.equal(s.knight.hp,hp-m.gun.echoDamage)
  assert.ok(s.events.includes('echo')||s.echoHit)
})

test('窥视起近战命中每次最多 −1 并带冷却',()=>{
  const w=mad(5,60)
  w.hero.x=w.knight.x-50;w.hero.y=w.knight.y
  run(w,200,t=>input(t%7===0?4:0,0,0))
  assert.ok(w.progress.madness<=60-2&&w.progress.madness>=60-3,'madness '+w.progress.madness)
})

test('凝视：按住 V 每秒 +5，上限 74，移动或空中不打断累计',()=>{
  const w=mad(0,0)
  run(w,60,t=>input(0,512))
  assert.equal(w.progress.madness,5)
  run(w,24,t=>input(0,512|64))
  assert.equal(w.progress.madness,5,'移动时不凝视')
  const p=mad(0,72)
  run(p,60,t=>input(0,512))
  assert.equal(p.progress.madness,m.gaze.cap)
})

test('倍率：低语枪伤 +5%、窥视枪反窗口 +15%、沉沦受伤 +15%、脆弱 +20%、处决降疯 ×0.75',()=>{
  assert.equal(mad(0,24).veil.gun,1)
  assert.equal(mad(0,25).veil.gun,1.05)
  assert.equal(mad(0,49).veil.parryWindow,1)
  assert.equal(mad(0,50).veil.parryWindow,1.15)
  assert.equal(mad(0,74).veil.taken,1)
  assert.equal(mad(0,75).veil.taken,1.15)
  assert.equal(mad(0,80,{curses:['frail']}).veil.taken,1.38)
  const w=mad(0,80)
  const hp=w.hero.hp
  hurtHero(w,10,1,w.hero.x+10)
  assert.equal(hp-w.hero.hp,Math.round(10*1.15))
  w.hero.hp=100;w.hero.invulnerableUntil=0
  w.progress.curses.push('frail');syncVeil(w,c)
  hurtHero(w,10,1,w.hero.x+10)
  assert.equal(100-w.hero.hp,14)
  // 处决降疯：沉沦 80 → 处决精英 −11
  const x=mad(2,80)
  x.knight.stunUntil=x.tick+60;x.knight.executeUntil=x.tick+60
  x.hero.x=x.knight.x-60;x.hero.y=x.knight.y
  stepRoom(x,input(4),c)
  for(let t=0;t<16;t++)stepRoom(x,input(),c)
  assert.equal(x.progress.madness,80+Math.round(-15*.75))
})

test('见证：三秒无敌、装填并强化下一枪、回落 60、诅咒依次叠加不重复',()=>{
  const w=mad(0,98,{curses:[]})
  w.ammo=1
  onShot(w,c,'shot')
  assert.equal(w.progress.madness,60)
  assert.equal(w.ammo,6)
  assert.ok(w.witnessUntil>w.tick&&w.empowerShot)
  assert.deepEqual(w.progress.curses,['numb'])
  assert.ok(w.events.includes('witness'))
  const hp=w.hero.hp
  assert.equal(hurtHero(w,10,1,w.hero.x+10),false,'爆发期无敌')
  w.witnessUntil=0
  assert.equal(hurtHero(w,10,1,w.hero.x+10),true)
  witness(w,c);witness(w,c);witness(w,c)
  assert.deepEqual(w.progress.curses,['numb','lure','frail'])
  assert.equal(w.witnessCurse,null,'全部诅咒已持有时不再堆叠')
  // 强化射击：伤害 ×3 且不再消耗下一枪的强化
  const s=mad(2,30)
  s.empowerShot=true;syncVeil(s,c)
  s.hero.x=s.knight.x-100
  stepRoom(s,input(16),c)
  assert.equal(s.empowerShot,false)
  assert.equal(s.progress.madness,35)
  for(let t=0;t<6;t++)stepRoom(s,input(),c)
  assert.equal(s.knight.maxHp-s.knight.hp,Math.round(3*1.05*3))
})

test('枪声引敌诅咒：开枪后回声从远处逼近并造成真实伤害；沉沦两侧夹击',()=>{
  const w=mad(0,20,{curses:['lure']})
  stepRoom(w,input(16),c)
  assert.equal(w.echoes.length,1)
  const hp=w.hero.hp
  run(w,120)
  assert.equal(hp-w.hero.hp,m.curses.lure.damage)
  const s=mad(0,80,{curses:['lure']})
  stepRoom(s,input(16),c)
  assert.equal(s.echoes.length,2)
})

test('麻木诅咒：镇定剂效果减半',()=>{
  const w=mad(0,60,{sedatives:1,curses:['numb']})
  stepRoom(w,input(1024),c)
  assert.equal(w.progress.madness,50)
})

test('隐藏石台只在窥视起出现，凝视跨越 50 时当帧重建碰撞',()=>{
  const w=mad(0,49)
  assert.equal(w.physics.room.oneWay.length,platforms(0).length)
  run(w,12,t=>input(0,512))
  assert.equal(w.progress.madness,50)
  assert.equal(w.physics.room.oneWay.length,platforms(0).length+1)
  for(let room=0;room<8;room++){
    const shown=mad(room,50).physics.room.oneWay.length,base=platforms(room).length
    assert.equal(shown-base,hiddenProp(room)?1:0,'room '+room)
  }
})

test('敌人与 Boss 招式随阶段解锁：清醒只用常驻招，窥视 +1，沉沦 +2',()=>{
  const seen=(room,madness,ticks=2400)=>{
    const w=mad(room,madness),e=w.knight,moves=new Set()
    for(let t=0;t<ticks;t++){updateEnemy(w);moves.add(e.move);w.tick++;e.hp=e.maxHp}
    return [...moves].sort()
  }
  assert.deepEqual(seen(1,0),[0]);assert.deepEqual(seen(1,50),[0,1]);assert.deepEqual(seen(1,75),[0,1,2])
  assert.deepEqual(seen(2,0),[0]);assert.deepEqual(seen(2,50),[0,1]);assert.deepEqual(seen(2,75),[0,1,2])
  assert.deepEqual(seen(3,0),[0]);assert.deepEqual(seen(3,50),[0,1]);assert.deepEqual(seen(3,75),[0,1,2])
  assert.deepEqual(seen(5,0),[0,1]);assert.deepEqual(seen(5,50),[0,1,2]);assert.deepEqual(seen(5,75),[0,1,2,3])
  // 凝视者：沉沦一轮最多三枚弹
  const w=mad(3,80)
  let max=0
  for(let t=0;t<2400;t++){updateEnemy(w);max=Math.max(max,w.knight.shots.length);w.tick++;w.hero.hp=100}
  assert.equal(max,3)
  // 同一种子完全可重复
  const a=mad(5,75),b=mad(5,75)
  const seq=w=>{const out=[];for(let t=0;t<600;t++){updateEnemy(w);out.push(w.knight.move+'@'+w.knight.state);w.tick++}return out.join()}
  assert.equal(seq(a),seq(b))
})

test('存档：诅咒、镇定剂、真名与拾取往返；旧档 cursed:true 补最轻诅咒；坏 id 丢弃',()=>{
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  const p={...progress(),madness:77,curses:['frail'],sedatives:3,truenames:['boss'],pickups:[0]}
  assert.equal(writeSave(storage,mad(0,77,{...p})),true)
  const back=readSave(storage,c).p
  assert.deepEqual([back.madness,back.curses,back.sedatives,back.truenames,back.pickups,back.cursed],[77,['frail'],3,['boss'],[0],true])
  store.set(saveKey(),JSON.stringify({v:2,room:1,p:{cursed:true},weapon:'blade'}))
  assert.deepEqual(readSave(storage,c).p.curses,['numb'])
  store.set(saveKey(),JSON.stringify({v:2,room:1,p:{curses:['frail','bogus','frail'],sedatives:99,truenames:['nope'],pickups:[5,0,0]},weapon:'blade'}))
  const fixed=readSave(storage,c).p
  assert.deepEqual([fixed.curses,fixed.sedatives,fixed.truenames,fixed.pickups],[['frail'],9,[],[0]])
})

test('窥视起隐藏互动：读真名铭文记录真名，镇定剂每房只拾取一次',()=>{
  const w=mad(1,50)
  const prop=hiddenProp(1)
  assert.equal(prop.kind,'inscription')
  w.knight=null
  w.hero.x=prop.x;w.hero.y=prop.y
  stepRoom(w,input(128),c)
  assert.deepEqual(w.progress.truenames,['hound'])
  assert.equal(w.cardFoe,'hound')
  assert.ok(w.events.includes('archive'))
  const s=mad(0,50)
  const sed=hiddenProp(0)
  s.hero.x=sed.x;s.hero.y=sed.y
  stepRoom(s,input(128),c)
  assert.equal(s.progress.sedatives,1)
  stepRoom(s,input(128),c)
  assert.equal(s.progress.sedatives,1)
  const low=mad(0,49)
  low.hero.x=sed.x;low.hero.y=sed.y
  stepRoom(low,input(128),c)
  assert.equal(low.progress.sedatives,0,'清醒时看不到隐藏互动')
})

test('存档点休息：回满生命、疯狂降至 35、清除诅咒；低于 35 不再降',()=>{
  for(const [from,expected,index] of [[80,35,1],[36,35,1],[20,20,0]]){
    const p={...progress(),madness:from,curses:['frail','lure'],sedatives:1}
    const w=enter(c,p,4)
    w.hero.hp=30
    const a=shrine(4)
    w.hero.x=a.x;w.hero.y=a.y;w.hero.grounded=true
    for(let t=0;t<3;t++)stepRoom(w,input(t===0?128:0),c)
    assert.equal(w.hero.hp,100)
    assert.equal(w.progress.madness,expected)
    assert.deepEqual(w.progress.curses,[])
    assert.equal(w.progress.cursed,false)
    assert.equal(w.veil.index,index)
    assert.equal(w.progress.sedatives,1,'休息不清镇定剂')
  }
})

test('表现层：各阶段、见证、诅咒、回声、隐藏互动、真名卡都能绘制，几何有限且 Canvas 状态平衡',()=>{
  const text=[]
  let depth=0
  const ctx=new Proxy({canvas:{width:960,height:540},globalAlpha:1,save(){depth++},restore(){depth--;assert.ok(depth>=0)},
    fillText(str){text.push(String(str))}},
    {get:(o,k)=>o[k]??((...args)=>{
      if(args.some(a=>typeof a==='number'&&!Number.isFinite(a)))throw Error(k+' nonfinite')
      if(k==='arc')assert.ok(args[2]>=0)
      return {addColorStop(){},width:60}
    })})
  const paint=w=>{paintGame(ctx,w);assert.equal(depth,0)}
  // 四阶段 × 全部房间
  for(const value of [0,30,60,85])for(let room=0;room<8;room++){
    text.length=0
    paint(mad(room,value))
    assert.ok(text.some(s=>s.includes('疯狂 '+value)),'HUD '+value)
  }
  // 见证爆发、三诅咒、回声来袭、真名卡、凝视、隐藏互动
  const w=mad(1,60,{sedatives:1,curses:['numb','lure','frail'],truenames:['hound']})
  w.knight=null
  const prop=hiddenProp(1)
  w.hero.x=prop.x;w.hero.y=prop.y
  stepRoom(w,input(128|512,512),c)
  onShot(w,c,'shot')
  assert.equal(w.echoes.length,1)
  witness(w,c)
  paint(w)
  for(const needle of ['见证','诅咒 · 麻木','诅咒 · 枪声引敌','诅咒 · 脆弱','噬钟犬','读真名铭文','凝视','强化'])
    assert.ok(text.some(s=>s.includes(needle)),needle)
  stepRoom(w,input(1024),c)
  paint(w)
  assert.ok(text.some(s=>s.includes('镇定剂')))
  const s=mad(4,80,{sedatives:2})
  const a=shrine(4)
  s.hero.x=a.x;s.hero.y=a.y
  stepRoom(s,input(128),c)
  paint(s)
  assert.ok(text.some(s=>s.includes('休息')))
  assert.deepEqual(s.progress.curses,[])
})

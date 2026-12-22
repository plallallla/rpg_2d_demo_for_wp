import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createTrial,step,choose,waveInfo,UPGRADES,available,damageMul,maxHp,speedMul,comboMult,waveBonus,
  pause,resume,togglePause,summary,readBest,writeBest,BEST_KEY,TYPES,ARENAS,COMBO_WINDOW} from '../src/adventure/trials.mjs'
import {resolveBuild} from '../src/sim/build.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const input=(pressed=0,held=0,axis=0,released=0)=>({pressed,held,axis,released})
const baseSpeed=resolveBuild(c,c.build.presets.猎人,'stone').speed
// 直接把当前波敌人打空（硬直期间世界冻结，需多推几帧），再（可选）指定一项奖励进入下一波。
function pick(run,id){
  if(run.phase==='fight'){run.world.knight.hp=0;for(let t=0;t<12&&run.phase==='fight';t++)step(run,input(),c)}
  assert.equal(run.phase,'offer')
  run.offer=[id]
  return choose(run,c,id)
}

test('敌种四波一周期轮换，Boss 波在钟楼大厅，血量与出手间隔随波次渐进',()=>{
  assert.deepEqual(TYPES,['hound','guard','seer','boss'])
  assert.deepEqual([1,2,3,4,5,8,9].map(w=>waveInfo(w).type),['hound','guard','seer','boss','hound','boss','hound'])
  assert.deepEqual([1,2,3,4].map(w=>waveInfo(w).room),ARENAS)
  assert.equal(waveInfo(1).cycle,1)
  assert.equal(waveInfo(4).cycle,1)
  assert.equal(waveInfo(5).cycle,2)
  assert.equal(waveInfo(1).hpMul,1)
  assert.equal(waveInfo(5).hpMul,2)
  assert.ok(waveInfo(9).grace<waveInfo(1).grace)
  assert.equal(waveInfo(1).name,'灰烬猎犬')
  const run=createTrial(c,{seed:7})
  assert.equal(run.phase,'fight')
  assert.equal(run.wave,1)
  assert.equal(run.world.room,1)
  assert.equal(run.world.knight.type,'hound')
  assert.equal(run.world.knight.hp,42)
  assert.equal(run.world.hero.hp,100)
  assert.equal(run.score,0)
  assert.equal(run.paused,false)
})

test('过关清空旧世界进入三选一，三项互异且未满；Boss 波后继续下一周期',()=>{
  const run=createTrial(c,{seed:3})
  const first=run.world
  run.world.knight.hp=0
  step(run,input(),c)
  assert.equal(run.phase,'offer')
  assert.equal(run.world,null)
  assert.equal(run.wave,2)
  assert.equal(run.offer.length,3)
  assert.equal(new Set(run.offer).size,3)
  for(const id of run.offer)assert.ok(run.upgrades[id]<UPGRADES[id].max,id)
  assert.equal(run.score,waveBonus(waveInfo(1),0))
  assert.equal(run.score,150)
  assert.equal(choose(run,c,'nope'),false)
  assert.equal(run.phase,'offer')
  const taken=run.offer[0]
  assert.equal(choose(run,c,taken),true)
  assert.equal(run.phase,'fight')
  assert.equal(run.world.room,2)
  assert.equal(run.world.knight.type,'guard')
  assert.notEqual(run.world,first)
  assert.equal(run.upgrades[taken],1)
  assert.deepEqual(run.offer,[])
  assert.equal(choose(run,c,taken),false)
  for(let w=2;w<=3;w++){run.world.knight.hp=0;step(run,input(),c);choose(run,c,run.offer[0])}
  assert.equal(run.wave,4)
  assert.equal(run.world.room,5)
  assert.equal(run.world.knight.type,'boss')
  run.world.knight.hp=0
  step(run,input(),c)
  assert.equal(run.phase,'offer')
  assert.equal(run.kills,4)
  assert.equal(run.world,null)
  choose(run,c,run.offer[0])
  assert.equal(run.wave,5)
  assert.equal(run.world.room,1)
  assert.equal(run.world.knight.type,'hound')
  assert.equal(run.world.knight.hp,Math.round(42*2))
  assert.deepEqual(run.log.map(l=>l.type),['hound','guard','seer','boss'])
  assert.ok(run.log.every(l=>l.taken===0&&l.bonus===waveBonus(waveInfo(l.wave),0)))
})

test('伤害增益有上限并真实加伤：+60% 时快刀首击 9 → 14',()=>{
  const firstHit=run=>{
    const w=run.world
    w.hero.x=w.knight.x-65
    const hp=w.knight.hp
    for(let t=0;t<9;t++)step(run,input(t===0?4:0),c)
    return hp-w.knight.hp
  }
  const plain=createTrial(c,{seed:1}),boosted=createTrial(c,{seed:1})
  assert.equal(damageMul(plain),1)
  boosted.upgrades.edge=5
  assert.equal(damageMul(boosted),1.6)
  assert.equal(firstHit(plain),9)
  assert.equal(firstHit(boosted),14)
  assert.equal(plain.combo,1)
  assert.equal(plain.score,10)
  assert.equal(boosted.score,10)
  assert.equal(available(boosted).includes('edge'),false)
  assert.equal(available(plain).includes('edge'),true)
})

test('生命/速度增益封顶；翼印、魂灯、抄本在波内生效',()=>{
  const run=createTrial(c,{seed:2,hp:60})
  pick(run,'body')
  assert.equal(maxHp(run),120)
  assert.equal(run.hp,80)
  assert.equal(run.world.hero.hp,80)
  pick(run,'body');pick(run,'body')
  assert.equal(maxHp(run),160)
  assert.equal(run.hp,120)
  assert.equal(available(run).includes('body'),false)
  pick(run,'mended')
  assert.equal(run.hp,160)
  assert.equal(available(run).includes('mended'),false)
  for(let i=0;i<3;i++)pick(run,'swift')
  assert.equal(speedMul(run),1.24)
  assert.equal(run.world.build.speed,baseSpeed*1.24)
  assert.equal(available(run).includes('swift'),false)
  pick(run,'wing')
  let w=run.world
  assert.equal(w.progress.wing,true)
  step(run,input(1,1),c)
  for(let i=0;i<10;i++)step(run,input(0,1),c)
  assert.equal(w.hero.grounded,false)
  step(run,input(1,1),c)
  assert.equal(w.airJump,true)
  assert.ok(w.takeoff)
  pick(run,'ward')
  w=run.world
  assert.equal(w.ward,true)
  Object.assign(w.knight,{state:'wind',until:w.tick,warn:1,dir:-1,facing:-1,cd:99999})
  w.hero.x=w.knight.x-30
  step(run,input(),c)
  step(run,input(),c)
  assert.ok(w.events.includes('ward'),JSON.stringify(w.events))
  assert.equal(w.ward,false)
  assert.equal(w.hero.hp,160)
  assert.equal(run.hitsTaken,0)
  pick(run,'tome')
  w=run.world
  assert.equal(w.progress.archive,true)
  w.hero.x=w.knight.x-65
  w.knight.parryOpen=true
  w.ammo=3
  const before=run.score
  step(run,input(16),c)
  assert.ok(w.events.includes('parry'))
  assert.equal(w.ammo,3)
  assert.equal(run.score,before+25)
})

test('奖励全部满且满血时跳过选单，直接开下一波',()=>{
  const run=createTrial(c,{seed:4})
  for(const id of Object.keys(UPGRADES))run.upgrades[id]=UPGRADES[id].max===Infinity?0:UPGRADES[id].max
  run.hp=maxHp(run)
  run.world.hero.hp=maxHp(run)
  assert.deepEqual(available(run),[])
  run.world.knight.hp=0
  step(run,input(),c)
  assert.equal(run.phase,'fight')
  assert.equal(run.wave,2)
  assert.deepEqual(run.offer,[])
  assert.equal(run.world.hero.hp,160)
  assert.equal(run.world.build.speed,baseSpeed*1.24)
  assert.equal(run.world.ward,true)
})

test('暂停时不推进，恢复后继续；同种子完全可重复；重开清零',()=>{
  const a=createTrial(c,{seed:11}),b=createTrial(c,{seed:11})
  const run=a,x0=run.world.hero.x
  for(let i=0;i<30;i++){step(run,input(0,0,1),c);step(b,input(0,0,1),c)}
  assert.ok(run.world.hero.x>x0)
  assert.equal(run.world.tick,30)
  const x1=run.world.hero.x,tick=run.world.tick,score=run.score,hp=run.world.knight.hp
  pause(run)
  assert.equal(run.paused,true)
  for(let i=0;i<30;i++)step(run,input(0,0,1,4),c)
  assert.equal(run.world.hero.x,x1)
  assert.equal(run.world.tick,tick)
  assert.equal(run.score,score)
  assert.equal(run.world.knight.hp,hp)
  resume(run)
  step(run,input(),c);step(b,input(),c)
  assert.equal(run.world.tick,tick+1)
  togglePause(run)
  assert.equal(run.paused,true)
  togglePause(run)
  assert.equal(run.paused,false)
  const bot=(r,i)=>step(r,input(i%7?0:4,0,i%3?0:1),c)
  // 40 帧内已命中多次但尚未击杀，比较世界状态；之后再显式击杀比较奖励
  for(let i=0;i<40;i++){bot(a,i);bot(b,i)}
  assert.equal(a.phase,'fight')
  assert.ok(a.maxCombo>=1&&a.world.knight.hp<a.world.knight.maxHp)
  assert.deepEqual(summary(a),summary(b))
  assert.equal(a.world.hero.x,b.world.hero.x)
  assert.equal(a.world.knight.hp,b.world.knight.hp)
  a.world.knight.hp=0;b.world.knight.hp=0
  step(a,input(),c);step(b,input(),c)
  assert.deepEqual(a.offer,b.offer)
  const other=createTrial(c,{seed:12})
  other.world.knight.hp=0
  step(other,input(),c)
  assert.notEqual(a.rng,other.rng)
  const fresh=createTrial(c,{seed:11})
  assert.equal(fresh.wave,1)
  assert.equal(fresh.score,0)
  assert.equal(fresh.kills,0)
  assert.equal(fresh.phase,'fight')
  assert.deepEqual(fresh.upgrades,{edge:0,body:0,swift:0,mended:0,wing:0,ward:0,tome:0})
})

test('受击清空连击并计为受伤，连击超时归零；生命归零进入失败态且不再推进',()=>{
  assert.deepEqual([0,4,5,9,10,20].map(comboMult),[1,1,2,2,3,5])
  assert.equal(waveBonus(waveInfo(1),0),150)
  assert.equal(waveBonus(waveInfo(1),2),100)
  assert.equal(waveBonus(waveInfo(4),0),525)
  assert.equal(waveBonus(waveInfo(4),1),350)
  const run=createTrial(c,{seed:5})
  const w=run.world
  w.hero.x=w.knight.x-65
  for(let t=0;t<9;t++)step(run,input(t===0?4:0),c)
  assert.equal(run.combo,1)
  w.knight.cd=99999
  const left=run.comboLeft
  assert.ok(left>0&&left<=COMBO_WINDOW)
  for(let i=0;i<left-1;i++)step(run,input(),c)
  assert.equal(run.combo,1)
  step(run,input(),c)
  assert.equal(run.combo,0)
  Object.assign(w.knight,{state:'wind',until:w.tick,warn:1,dir:-1,facing:-1})
  w.hero.x=w.knight.x-30
  step(run,input(),c)
  step(run,input(),c)
  assert.ok(w.events.includes('hurt'),JSON.stringify(w.events))
  assert.equal(run.hitsTaken,1)
  assert.ok(w.hero.hp<100)
  // 受击硬直期间世界冻结，按键不会生效；等硬直结束再出手
  for(let t=0;w.stop>0;t++)step(run,input(),c)
  w.hero.x=w.knight.x-65
  for(let t=0;t<9;t++)step(run,input(t===0?4:0),c)
  assert.equal(run.combo,1)
  w.hero.hp=0
  step(run,input(),c)
  assert.equal(run.phase,'dead')
  assert.equal(run.hp,0)
  assert.equal(run.combo,0)
  assert.equal(w.result,'lost')
  const snap=summary(run)
  step(run,input(4,1,1),c)
  assert.deepEqual(summary(run),snap)
  assert.equal(choose(run,c,'edge'),false)
  assert.equal(pause(run).paused,false)
  assert.equal(snap.wave,1)
})

test('换武器在波间保留',()=>{
  const run=createTrial(c,{seed:8})
  assert.equal(run.weapon,'blade')
  step(run,input(256),c)
  assert.equal(run.weapon,'great')
  pick(run,'edge')
  assert.equal(run.world.weapon,'great')
  assert.equal(run.weapon,'great')
})

test('最佳纪录独立存取，损坏数据回退，不触碰冒险存档',()=>{
  const store=new Map()
  const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))}
  assert.deepEqual(readBest(storage),{score:0,wave:0,maxCombo:0})
  assert.deepEqual(readBest(undefined),{score:0,wave:0,maxCombo:0})
  writeBest(storage,{score:1200,wave:6.7,maxCombo:17,extra:1})
  assert.deepEqual(readBest(storage),{score:1200,wave:6,maxCombo:17})
  assert.deepEqual([...store.keys()],[BEST_KEY])
  store.set(BEST_KEY,'{bad json')
  assert.deepEqual(readBest(storage),{score:0,wave:0,maxCombo:0})
  store.set(BEST_KEY,'null')
  assert.deepEqual(readBest(storage),{score:0,wave:0,maxCombo:0})
  store.set(BEST_KEY,'{"score":-5,"wave":3}')
  assert.deepEqual(readBest(storage),{score:0,wave:0,maxCombo:0})
  const p=createTrial(c,{seed:1}).world.progress
  assert.equal(p.key,false)
  assert.equal(p.wing,false)
  assert.equal(p.archive,false)
  assert.equal(p.bridge,false)
  assert.deepEqual(p.lamps,[])
  assert.deepEqual(p.cleared,[])
  assert.deepEqual(p.visited,[1])
})

test('实战：方向、轻击与起跳闪避可通过前两波，波间按血量选奖励',()=>{
  const run=createTrial(c,{seed:21})
  for(let wave=1;wave<=2;wave++){
    let ticks=0
    while(run.phase==='fight'&&ticks<2400){
      const w=run.world,e=w.knight,d=e.x-w.hero.x
      const dodge=e.state==='wind'&&e.until-w.tick<=24&&w.hero.grounded
      const pressed=dodge?1:w.tick%7===0?4:0
      step(run,input(pressed,pressed&1,Math.abs(d)>60?Math.sign(d):0),c)
      ticks++
    }
    assert.equal(run.phase,'offer','wave '+wave)
    assert.equal(run.kills,wave)
    assert.ok(run.maxCombo>=1)
    assert.ok(run.hp>0)
    const want=run.hp<70?['mended','body','edge']:['body','edge','swift']
    choose(run,c,want.find(id=>run.offer.includes(id))??run.offer[0])
  }
  assert.equal(run.wave,3)
  assert.equal(run.world.knight.type,'seer')
  assert.ok(run.score>300)
  assert.deepEqual(run.log.map(l=>l.type),['hound','guard'])
})

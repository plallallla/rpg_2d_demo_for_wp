// 钟楼试炼：无尽闯关纯模拟。复用冒险模式的 enter/stepRoom，每波一个新世界，旧世界随波次丢弃。
import {enter,stepRoom} from './game.mjs'
import {progress,names} from './route.mjs'
import {createEnemy} from './enemy.mjs'
import {isBoss} from './ai.mjs'
import {resolveBuild} from '../sim/build.mjs'

export const TYPES=['hound','guard','seer','boss']
export const ARENAS=[1,2,3,5]
const CYCLE=TYPES.length
export const COMBO_WINDOW=240
export const HIT_SCORE=10,PARRY_SCORE=25,EXEC_SCORE=40
export const BEST_KEY='abyss.trials.best'

// 三选一奖励：stacks 为上限；增益由此封顶，不随波次无限叠加。
export const UPGRADES={
  edge:{name:'磨刃',desc:'近战与处决伤害 +12%',max:5},
  body:{name:'淬体',desc:'生命上限 +20，并立即回复 20',max:3},
  swift:{name:'疾行',desc:'移动速度 +8%',max:3},
  mended:{name:'歇息',desc:'立即回复 40% 生命',max:Infinity},
  wing:{name:'翼印',desc:'空中可再跳一次',max:1},
  ward:{name:'魂灯',desc:'每波抵挡一次伤害',max:1},
  tome:{name:'抄本',desc:'每波首次枪反不耗弹',max:1}
}
const STEP={edge:.12,body:20,swift:.08}

export const waveInfo=wave=>{
  const slot=(wave-1)%CYCLE,cycle=Math.floor((wave-1)/CYCLE)+1,type=TYPES[slot]
  return {wave,cycle,slot,type,room:ARENAS[slot],boss:isBoss(type),name:names[type],
    hpMul:1+.25*(wave-1),grace:Math.max(18,55-4*(wave-1))}
}
export const damageMul=run=>1+STEP.edge*run.upgrades.edge
export const maxHp=run=>100+STEP.body*run.upgrades.body
export const speedMul=run=>1+STEP.swift*run.upgrades.swift
export const comboMult=combo=>Math.min(5,1+Math.floor(combo/5))
export const waveBonus=(info,taken)=>{const b=(100+25*(info.wave-1))*(info.boss?2:1);return b+(taken?0:Math.round(b/2))}

function buildFor(c,run){
  const base=resolveBuild(c,c.build.presets.猎人,'stone')
  return {...base,speed:base.speed*speedMul(run)}
}
function random(run){
  run.rng=(run.rng*1664525+1013904223)>>>0
  return run.rng/4294967296
}
export function available(run){
  const hp=maxHp(run)
  return Object.keys(UPGRADES).filter(id=>{
    const u=UPGRADES[id]
    if(run.upgrades[id]>=u.max)return false
    return id!=='mended'||run.hp<hp
  })
}
function rollOffer(run){
  const pool=available(run)
  for(let i=pool.length-1;i>0;i--){
    const j=Math.floor(random(run)*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]
  }
  return pool.slice(0,3)
}

export function startWave(run,c){
  const info=waveInfo(run.wave)
  const w=enter(c,progress(),info.room,run.weapon,buildFor(c,run))
  const e=createEnemy(info.type)
  e.hp=e.maxHp=Math.round(e.hp*info.hpMul)
  e.cd=info.grace
  w.knight=e
  w.hero.hp=Math.min(maxHp(run),run.hp)
  w.ward=run.upgrades.ward>0
  w.progress.wing=run.upgrades.wing>0
  w.progress.archive=run.upgrades.tome>0
  run.world=w
  run.hp=w.hero.hp
  run.hitsTaken=0
  run.phase='fight'
  return run
}

export function createTrial(c,{seed=1,weapon='blade',wave=1,hp}={}){
  const run={seed,rng:seed>>>0,wave,phase:'fight',paused:false,score:0,combo:0,comboLeft:0,maxCombo:0,
    hitsTaken:0,kills:0,weapon,hp:hp??100,offer:[],log:[],world:null,
    upgrades:{edge:0,body:0,swift:0,mended:0,wing:0,ward:0,tome:0}}
  return startWave(run,c)
}

function clear(run,c){
  const w=run.world,info=waveInfo(run.wave)
  const bonus=waveBonus(info,run.hitsTaken)
  run.hp=w.hero.hp
  run.score+=bonus
  run.kills++
  run.comboLeft=COMBO_WINDOW
  run.log.push({wave:run.wave,type:info.type,ticks:w.tick,taken:run.hitsTaken,bonus})
  run.lastBonus=bonus
  run.world=null
  run.wave++
  run.offer=rollOffer(run)
  if(!run.offer.length)return startWave(run,c)
  run.phase='offer'
  return run
}

// 只在 fight 阶段推进；暂停、选奖励、死亡时世界保持不动。
export function step(run,input,c){
  if(run.phase!=='fight'||run.paused)return run
  const w=run.world,e=w.knight,before=e?e.hp:0,mul=damageMul(run)
  stepRoom(w,input,c)
  run.weapon=w.weapon
  run.hp=w.hero.hp
  w.rewardAt=-1e9
  if(w.knight&&w.knight.hp>0&&mul>1&&w.knight.hp<before){
    const bonus=Math.round((before-w.knight.hp)*(mul-1))
    if(bonus>0){
      w.knight.hp-=bonus
      if(w.damage&&w.damage.at===w.tick)w.damage.amount+=bonus
    }
  }
  const dealt=before-Math.max(0,w.knight?w.knight.hp:0)
  if(dealt>0){
    run.combo++
    run.maxCombo=Math.max(run.maxCombo,run.combo)
    run.comboLeft=COMBO_WINDOW
    run.score+=HIT_SCORE*comboMult(run.combo)
  }
  if(w.events.includes('parry'))run.score+=PARRY_SCORE
  if(w.events.includes('execute'))run.score+=EXEC_SCORE
  if(w.events.includes('hurt')){
    run.combo=0
    run.comboLeft=0
    run.hitsTaken++
  }
  if(run.comboLeft>0&&--run.comboLeft===0)run.combo=0
  if(w.result==='lost'||w.hero.hp<=0){
    run.phase='dead'
    run.hp=0
    run.combo=0
  }else if(!w.knight)clear(run,c)
  return run
}

export function choose(run,c,id){
  if(run.phase!=='offer'||!run.offer.includes(id))return false
  run.upgrades[id]++
  if(id==='body')run.hp=Math.min(maxHp(run),run.hp+STEP.body)
  if(id==='mended')run.hp=Math.min(maxHp(run),run.hp+Math.round(maxHp(run)*.4))
  run.offer=[]
  startWave(run,c)
  return true
}

export const pause=run=>{if(run.phase==='fight')run.paused=true;return run}
export const resume=run=>{run.paused=false;return run}
export const togglePause=run=>run.paused?resume(run):pause(run)

export function summary(run){
  return {wave:run.wave,score:run.score,combo:run.combo,maxCombo:run.maxCombo,hp:run.hp,maxHp:maxHp(run),
    kills:run.kills,phase:run.phase,paused:run.paused,weapon:run.weapon,upgrades:{...run.upgrades}}
}

export function readBest(storage){
  try{
    const raw=storage?.getItem(BEST_KEY)
    const b=JSON.parse(raw)
    if(b&&Number.isFinite(b.score)&&b.score>0)return {score:b.score,wave:b.wave|0,maxCombo:b.maxCombo|0}
  }catch{}
  return {score:0,wave:0,maxCombo:0}
}
export function writeBest(storage,record){
  try{storage?.setItem(BEST_KEY,JSON.stringify({score:record.score,wave:record.wave|0,maxCombo:record.maxCombo|0}))}
  catch{}
  return record
}

// 疯狂与侵蚀（GDD §3）：阶段、增减、见证、诅咒、凝视与回声。
// 只依赖 contact.mjs；敌人 / 武器 / HUD 通过 w.veil 读取倍率，避免循环引用。
import {hurtHero} from './contact.mjs'

export const LUCID=0,WHISPER=1,PEEK=2,SUNK=3

export const DEFAULTS={
  initial:25,cap:100,
  stages:[{id:'lucid',name:'清醒',min:0},{id:'whisper',name:'低语',min:25},{id:'peek',name:'窥视',min:50},{id:'sunk',name:'沉沦',min:75}],
  shot:2,special:5,failedParry:6,parry:1,execute:-12,eliteExecute:-15,eliteKill:-5,sedative:-20,
  meleeHit:-1,meleeCooldown:90,gaze:{perSecond:5,cap:74},rest:{to:35},
  gun:{whisperDamage:.05,parryWindow:.15,sunkDamageTaken:.15,executeRelief:.75,echoDamage:12,failRecovery:8},
  witness:{burstTicks:180,damageMul:1.5,dropTo:60,shotMul:3},
  curses:{frail:.2,lure:{damage:8,life:120,speed:2.8},numb:.5}
}
export const cfg=c=>c?.madness??DEFAULTS

// 诅咒按强度分级：连续见证优先叠加未持有的诅咒，而不是堆叠同一惩罚。
export const CURSES=[
  {id:'numb',name:'麻木',desc:'镇定剂效果减半'},
  {id:'lure',name:'枪声引敌',desc:'每次枪声之后，回声会从背后追猎你'},
  {id:'frail',name:'脆弱',desc:'受到的伤害 +20%'}
]
export const curseName=id=>CURSES.find(c=>c.id===id)?.name??id
const has=(p,id)=>Array.isArray(p.curses)&&p.curses.includes(id)

export const stageIndex=(m,c)=>{
  const st=cfg(c).stages
  let i=0
  for(let k=1;k<st.length;k++)if(m>=st[k].min)i=k
  return i
}

// 所有倍率在此预先算好：contact.hurtHero 读 taken，weapon 读 gun / dealt，enemy 读 parryWindow。
export function syncVeil(w,c){
  const m=cfg(c),p=w.progress,index=stageIndex(p.madness,c)
  w.veil={
    index,id:m.stages[index].id,name:m.stages[index].name,cap:m.cap,next:m.stages[index+1]?.min??m.cap,
    taken:(index>=SUNK?1+m.gun.sunkDamageTaken:1)*(has(p,'frail')?1+m.curses.frail:1),
    gun:(index>=WHISPER?1+m.gun.whisperDamage:1)*(w.empowerShot?m.witness.shotMul:1),
    dealt:w.witnessUntil>w.tick?m.witness.damageMul:1,
    parryWindow:index>=PEEK?1+m.gun.parryWindow:1
  }
  return w.veil
}

export function gain(w,amount,reason,c){
  const m=cfg(c),p=w.progress,from=Number(p.madness)||0
  const to=Math.max(0,Math.min(m.cap,from+amount))
  if(to===from)return from
  const prev=stageIndex(from,c)
  p.madness=to
  w.veilGain={from,to,at:w.tick,reason}
  syncVeil(w,c)
  if(w.veil.index!==prev){
    w.stageAt=w.tick
    w.stageFrom=m.stages[prev].name
    w.stageDir=w.veil.index>prev?1:-1
    w.events.push(w.veil.index>prev?'veil-up':'veil-down')
  }
  if(to>=m.cap)witness(w,c)
  return to
}

// 见证：三秒爆发 + 无敌，装填并强化下一枪，疯狂回落，附加一个未持有的诅咒。
export function witness(w,c){
  const m=cfg(c),p=w.progress
  p.madness=m.witness.dropTo
  w.witnessAt=w.tick
  w.witnessUntil=w.tick+m.witness.burstTicks
  w.ammo=c?.pistol?.capacity??6
  w.empowerShot=true
  const next=CURSES.find(x=>!has(p,x.id))
  w.witnessCurse=next?.id??null
  if(next){p.curses.push(next.id);p.cursed=true}
  syncVeil(w,c)
  w.events.push('witness')
}

export function onShot(w,c,kind){
  const m=cfg(c)
  if(kind==='parry'){
    gain(w,m.parry,'parry',c)
    if(w.veil.index>=SUNK)w.echoAt=w.tick+20
  }else if(kind==='failed'){
    gain(w,m.failedParry,'枪反失败',c)
    if(w.veil.index>=PEEK&&w.wp)w.wp.cd+=m.gun.failRecovery
  }else gain(w,kind==='special'?m.special:m.shot,kind==='special'?'强化射击':'开枪',c)
  if(has(w.progress,'lure'))spawnEchoes(w,c)
}

export function onExecute(w,c,elite){
  const m=cfg(c),relief=elite?m.eliteExecute:m.execute
  gain(w,Math.round(relief*(w.veil.index>=SUNK?m.gun.executeRelief:1)),'处决',c)
}

export function onKill(w,c,elite,executed){
  if(elite&&!executed)gain(w,cfg(c).eliteKill,'击杀',c)
}

export function onMeleeHit(w,c){
  const m=cfg(c)
  if(w.veil.index<PEEK||w.tick<(w.veilMeleeAt??-1e9)+m.meleeCooldown)return
  w.veilMeleeAt=w.tick
  gain(w,m.meleeHit,'近战命中',c)
}

export function useSedative(w,c){
  const p=w.progress
  if(p.sedatives<=0||w.hero.hp<=0||w.result)return false
  p.sedatives--
  const m=cfg(c),drop=Math.round(m.sedative*(has(p,'numb')?1-m.curses.numb:1))
  gain(w,drop,'镇定剂',c)
  w.sedativeAt=w.tick
  w.sedativeDrop=drop
  w.events.push('sedative')
  return true
}

// 存档点休息：回满生命，疯狂降至 35（不会更低），清除全部诅咒。
export function rest(w,c){
  const m=cfg(c),p=w.progress
  w.hero.hp=c?.player?.maxHp??100
  w.restFrom=p.madness
  p.madness=Math.min(p.madness,m.rest.to)
  p.curses=[]
  p.cursed=false
  w.restAt=w.tick
  syncVeil(w,c)
  w.events.push('rest')
}

function spawnEchoes(w,c){
  const h=w.hero,lure=cfg(c).curses.lure
  // 回声从远处一侧逼近；沉沦后两侧夹击。全部可见、可躲，不造成无法解释的伤害。
  const side=h.x<480?1:-1
  const born=w.veil.index>=SUNK?[side,-side]:[side]
  w.echoes=w.echoes||[]
  for(const s of born){
    const x=Math.max(24,Math.min(936,h.x+s*280))
    w.echoes.push({x,y:h.y-40,vx:-s*lure.speed,dmg:lure.damage,life:lure.life})
  }
}

// 每帧推进：凝视、回声来袭、枪反回声反击、见证爆发结束。
export function advanceVeil(w,input,c){
  const m=cfg(c),h=w.hero,s=w.wp,p=w.progress
  if(w.witnessUntil&&w.tick>=w.witnessUntil){
    w.witnessUntil=0
    w.echoes=[]
  }
  syncVeil(w,c)
  const idle=(!s||s.act==='idle'&&s.cd<=0)&&h.grounded&&!h.dashing&&!(input?.held&96)
  if((input?.held&512)&&idle&&h.hp>0&&!w.result){
    w.gaze=(w.gaze||0)+1
    if(w.gaze>=Math.round(60/m.gaze.perSecond)){
      w.gaze=0
      if(p.madness<m.gaze.cap)gain(w,Math.min(1,m.gaze.cap-p.madness),'凝视',c)
    }
  }else w.gaze=0
  if(w.echoAt!==undefined&&w.tick>=w.echoAt){
    w.echoAt=undefined
    const e=w.knight
    if(e&&e.hp>0){
      e.hp-=m.gun.echoDamage
      w.echoHit={x:e.x,y:e.y,at:w.tick}
      w.events.push('echo')
    }
  }
  if(w.echoes?.length){
    w.echoes=w.echoes.filter(q=>{
      q.x+=q.vx
      q.y+=(h.y-40-q.y)*.04
      q.life--
      if(Math.abs(q.x-h.x)<16&&Math.abs(q.y-(h.y-38))<46){hurtHero(w,q.dmg,2,q.x);return false}
      return q.life>0&&q.x>-30&&q.x<990
    })
  }
}

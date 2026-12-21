const move=(c,id)=>c.knight.moves.find(m=>m.id===id)
const overlapY=(k,h,c)=>k.y-c.knight.body[1]<h.y&&h.y-c.player.body[1]<k.y

export function initKnight(w,c){
  const [x,y]=c.room.knightFeet
  w.knight={x,y,vx:0,vy:0,grounded:true,facing:w.hero.x<x?-1:1,hp:c.knight.maxHp,
    invulnerableUntil:0,action:{kind:'idle',start:0,id:0,hitIds:new Set()}}
  w.ai={awake:false,readyAt:0,patternIndex:0,nextActionId:0}
}

// 只产出骑士的移动与出招，不扣血；伤害与终局由 combat 结算。
export function planKnight(w,c,events){
  const k=w.knight,ai=w.ai,a=k.action
  if(k.hp<=0){
    if(a.kind!=='dead')k.action={kind:'dead',start:w.tick,id:++ai.nextActionId,hitIds:new Set()}
    k.vx=0
    return
  }
  if(w.result)return
  k.vx=0
  if(a.kind==='dead')return
  if(a.kind==='attack'){
    const m=move(c,a.moveId),age=w.tick-a.start
    if(!a.telegraphed&&age>=m.windup-m.anticipateTicks){
      a.telegraphed=true
      events.push({type:'Telegraph',tick:w.tick,moveId:m.id})
    }
    if(!a.bladed&&age>=m.windup){
      a.bladed=true
      events.push({type:'BladeActive',tick:w.tick,source:'knight',moveId:m.id})
    }
    if(age>=m.windup+m.active+m.recovery)
      k.action={kind:'idle',start:w.tick,id:++ai.nextActionId,hitIds:new Set()}
    return
  }
  if(a.kind!=='idle')return
  const dx=w.hero.x-k.x
  if(!ai.awake){
    if(Math.abs(dx)>c.knight.wakeDistance)return
    ai.awake=true
    ai.readyAt=w.tick+c.knight.firstDelayTicks
  }
  if(dx)k.facing=dx<0?-1:1
  if(Math.abs(dx)<=c.knight.attackDistance&&overlapY(k,w.hero,c)){
    if(w.tick<ai.readyAt)return
    k.action={kind:'attack',start:w.tick,id:++ai.nextActionId,hitIds:new Set(),
      moveId:c.knight.pattern[ai.patternIndex%c.knight.pattern.length],telegraphed:false,bladed:false}
    ai.patternIndex++
    return
  }
  const half=c.knight.body[0]/2,step=c.knight.speed/c.tickHz
  k.vx=Math.max(-step,Math.min(step,dx))*c.tickHz
  k.x=Math.max(half,Math.min(c.room.size[0]-half,k.x+k.vx/c.tickHz))
  if(k.x===half||k.x===c.room.size[0]-half)k.vx=0
}

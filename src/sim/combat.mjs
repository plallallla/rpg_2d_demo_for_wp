// 主角近战：三连、蓄力重击、受击硬直；双方伤害结算与终局。位置与物理全部由 motion 负责。
const JUMP=1,DASH=2,LIGHT=4,HEAVY=8
const heavyId=c=>c.blade.heavy.id
const moveOf=(c,id)=>id===heavyId(c)?c.blade.heavy:c.blade.chain.find(m=>m.id===id)
const endOf=m=>m.windup+m.active+m.recovery
// 双方脚点 y 向下，身体区间 [y-height, y] 需有正交集
const overlapY=(a,ha,b,hb)=>a.y-hb<b.y&&b.y-ha<a.y
// 水平正好重合视作在前方
const inReach=(s,t,m)=>(t.x-s.x)*s.facing>=0&&Math.abs(t.x-s.x)<=m.reach
const isActive=(age,m)=>age>=m.windup&&age<m.windup+m.active

export function initCombat(w,c){
  w.result=null
  w.lastDamageMove=null
  w.player.nextActionId=0
  w.hero.invulnerableUntil??=0
  w.hero.action={kind:'idle',start:0,id:0,hitIds:new Set()}
}

function setAction(w,kind,extra){
  const id=++w.player.nextActionId
  w.hero.action={kind,start:w.tick,id,hitIds:new Set(),...extra}
  return w.hero.action
}

// 每步先于 stepMotion 调用，返回交给移动物理的输入；只增删动作位，不改物理参数。
export function prepareHero(w,input,c,events){
  const h=w.hero,p=w.player,b=p.bufferedUntil,out={...input}
  // 不接新动作：清边沿也清待执行缓冲
  const lock=()=>{out.pressed&=~(JUMP|DASH|LIGHT|HEAVY);b.jump=b.dash=0}
  if(h.hp<=0){
    if(h.action.kind!=='dead')setAction(w,'dead')
    lock()
    return out
  }
  let a=h.action
  if(a.kind==='hurt'){
    if(w.tick-a.start<c.player.hurtTicks){lock();return out}
    a=setAction(w,'idle')
  }
  const swing=(moveId,charged)=>setAction(w,'attack',{moveId,charged,facing:out.axis||h.facing})
  if(a.kind==='charge'){
    const full=w.tick-a.start>=c.blade.chargeMaxTicks
    // 松开或满蓄只释放一次；继续按住不重放
    if(out.released&HEAVY||full)swing(heavyId(c),full)
    else out.pressed&=~(JUMP|LIGHT|HEAVY)
    return out
  }
  if(a.kind==='attack'){
    const m=moveOf(c,a.moveId),end=endOf(m),age=w.tick-a.start
    if(age>=m.windup&&!a.bladed){
      a.bladed=true
      events.push({type:'BladeActive',tick:w.tick,source:'hero',moveId:m.id})
    }
    if(age>=end){
      const list=c.blade.chain,i=list.findIndex(x=>x.id===a.moveId)
      if(a.next&&i>=0)swing(list[(i+1)%list.length].id,false)
      else setAction(w,'idle')
      return out
    }
    // 仅后摇末 bufferTicks 步接收下一段预输入，连按只记一次
    if(out.pressed&LIGHT&&age>=end-c.player.bufferTicks)a.next=true
    // 有效期锁定：不可冲刺取消
    if(age<m.windup+m.active){out.pressed&=~DASH;b.dash=0}
    out.pressed&=~(LIGHT|HEAVY)
    return out
  }
  if(a.kind!=='idle')return out
  // 同帧优先级：冲刺 > 重击 > 轻击（跳跃交给 motion）
  if(p.dashEnd>w.tick||out.pressed&DASH){out.pressed&=~(LIGHT|HEAVY);return out}
  if(out.pressed&HEAVY){
    out.pressed&=~HEAVY
    if(h.grounded){
      setAction(w,'charge',{moveId:heavyId(c)})
      out.pressed&=~(JUMP|LIGHT)
    }
  }else if(out.pressed&LIGHT)swing(c.blade.chain[0].id,false)
  return out
}

export function collectHits(w,c){
  const reqs=[],h=w.hero,k=w.knight,a=h.action,ka=k.action
  if(a.kind==='attack'&&k.hp>0){
    const m=moveOf(c,a.moveId)
    if(isActive(w.tick-a.start,m)&&!a.hitIds.has('knight')&&inReach(h,k,m)&&overlapY(h,c.player.body[1],k,c.knight.body[1])){
      // 同一段同目标只碰一次；受击保护拦截后也不留到后面再生效
      a.hitIds.add('knight')
      if(w.tick>=k.invulnerableUntil)
        reqs.push({source:'hero',target:'knight',actionId:a.id,moveId:m.id,amount:a.charged?m.chargedDamage:m.damage})
    }
  }
  if(ka.kind==='attack'&&h.hp>0){
    const m=c.knight.moves.find(x=>x.id===ka.moveId)
    if(m&&isActive(w.tick-ka.start,m)&&!ka.hitIds.has('hero')&&inReach(k,h,m)&&overlapY(k,c.knight.body[1],h,c.player.body[1])){
      ka.hitIds.add('hero')
      if(w.tick>=h.invulnerableUntil)
        reqs.push({source:'knight',target:'hero',actionId:ka.id,moveId:m.id,amount:m.damage})
    }
  }
  return reqs
}

// 唯一扣血入口
export function applyDamage(w,r,c,events){
  const t=r.target==='hero'?w.hero:w.knight
  t.hp=Math.max(0,t.hp-r.amount)
  events.push({type:'Hit',tick:w.tick,target:r.target,source:r.source,moveId:r.moveId,amount:r.amount})
  if(r.target==='knight')return
  w.lastDamageMove=r.moveId
  w.hero.invulnerableUntil=Math.max(w.hero.invulnerableUntil,w.tick+c.player.invulnerableTicks)
  setAction(w,t.hp<=0?'dead':'hurt')
}

export function resolveOutcome(w,c,events){
  if(w.result)return
  const result=w.hero.hp<=0?'lost':w.knight.hp<=0?'won':null
  if(!result)return
  w.result=result
  events.push({type:'Ended',tick:w.tick,result})
}

// 每步在 stepMotion 之后调用：先处理冲刺取消与锁朝向，再按本步几何位置统一结算。
export function resolveCombat(w,c,events){
  if(w.result)return
  const h=w.hero,a=h.action
  if(w.player.dashEnd>w.tick&&(a.kind==='charge'||a.kind==='attack'))setAction(w,'idle')
  else if(a.kind==='attack'&&w.tick-a.start<moveOf(c,a.moveId).windup+moveOf(c,a.moveId).active&&a.facing)h.facing=a.facing
  for(const r of collectHits(w,c))applyDamage(w,r,c,events)
  resolveOutcome(w,c,events)
}

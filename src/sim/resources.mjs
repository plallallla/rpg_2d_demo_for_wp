// 资源结算：近战回弹与处决恢复。只消费已确认的命中/处决事实，不做命中判定、不改动作、不判输赢。
//
// 接线方式（本卡只定义，不接线）：
//   1. createWorld 末尾、initCombat 之后调用 initResources(w,c)；R 重开走 createWorld 自然清零。
//   2. combat.applyDamage 对 source==='hero'、target==='knight' 的请求扣血后调用
//      creditMeleeHit(w,r,c,events)。受击保护拦截的请求不进 applyDamage，天然不计；
//      枪击的 moveId 不是刀招式，会被忽略。
//   3. 处决最后一步：先 applyDamage(65)，再 applyExecuteReward(w,action.id,c,events)；击杀也调用。
//   4. 顺序按 v1.md §3.4：伤害 → resolveOutcome 定终局 → 奖励事件 → tick++。
//   5. HUD 持续状态读 w.player.ammo / hitCredit / madness；Refund、ExecuteReward 事件只给一次性数字。

const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v
const isBladeMove=(c,id)=>id===c.blade.heavy.id||c.blade.chain.some(m=>m.id===id)
// 返回实际增加量；满弹不溢出
const addAmmo=(w,n,c)=>{
  const p=w.player,before=p.ammo
  p.ammo=clamp(before+n,0,c.pistol.capacity)
  return p.ammo-before
}

export function initResources(w,c){
  const p=w.player
  p.ammo=c.pistol.startAmmo
  p.madness=c.madness.initial
  p.hitCredit=0
  // 已发过奖励的主角动作 ID；ID 全局递增，重复或过期的 ID 一律忽略
  p.rewardedActionId=0
  w.stats??={}
  w.stats.refunds=0
}

// 一次已确认的刀击命中：每 hitsPerRound 次补 1 弹，连段末段额外补 finisherBonusRounds 弹。返回实际补弹数。
export function creditMeleeHit(w,r,c,events){
  const p=w.player
  if(r.source!=='hero'||r.target!=='knight'||!isBladeMove(c,r.moveId))return 0
  if(r.actionId<=p.rewardedActionId)return 0
  p.rewardedActionId=r.actionId
  p.hitCredit++
  let rounds=0
  // 满弹也消耗已完成的进度
  if(p.hitCredit>=c.blade.hitsPerRound){p.hitCredit-=c.blade.hitsPerRound;rounds++}
  if(r.moveId===c.blade.chain[c.blade.chain.length-1].id)rounds+=c.blade.finisherBonusRounds
  const gained=addAmmo(w,rounds,c)
  if(gained>0){
    w.stats.refunds+=gained
    events.push({type:'Refund',tick:w.tick,amount:gained,ammo:p.ammo,hitCredit:p.hitCredit})
  }
  return gained
}

// 处决最后一步调用一次，击杀也结算；返回实际增量，重复或过期 ID 返回 null。
export function applyExecuteReward(w,actionId,c,events){
  const p=w.player,h=w.hero
  if(actionId<=p.rewardedActionId)return null
  p.rewardedActionId=actionId
  const ammo=addAmmo(w,c.execute.rounds,c)
  const madnessBefore=p.madness
  p.madness=clamp(madnessBefore+c.madness.eliteExecute,0,c.madness.cap)
  // 满血不溢出，HP=0 不被奖励复活
  const heal=Math.round(c.player.maxHp*c.execute.healPercent/100),hpBefore=h.hp
  if(hpBefore>0)h.hp=clamp(hpBefore+heal,0,c.player.maxHp)
  const reward={tick:w.tick,ammo,madness:p.madness-madnessBefore,hp:h.hp-hpBefore}
  events.push({type:'ExecuteReward',...reward})
  return reward
}

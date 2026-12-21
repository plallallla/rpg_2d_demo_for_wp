// 枪反纯判定：按 empty → miss → shot → blocked → early/parry/late 次序分类，返回结算后的弹药、疯狂与射击锁步。
// 枪击伤害、停顿、counter 与硬直重叠都由调用方处理；这里不改传入对象，不碰 World。
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))

// input.move 是敌方招式 ID 或 null；config 为 demo-v1.json 根对象
export function resolveShot(input,c){
  const p=c.pistol,md=c.madness
  const ammo=clamp(input.ammo,0,p.capacity)
  // 空弹只提示：不扣资源、不锁动作
  if(ammo<=0)return {kind:'empty',ammo,madness:clamp(input.madness,0,md.cap),lockTicks:0}
  const m=input.move?c.knight.moves.find(x=>x.id===input.move):null
  let kind='shot'
  // 短铳命中范围：面向敌人、身体垂直有交集、水平在射程内
  if(!input.facing||!input.overlapY||input.distance>p.reach)kind='miss'
  else if(m&&input.distance<=p.parryReach){
    // 时间点由配置推导：开窗 W−parryTicks，有效 [W,W+A)，收招期无前摇/有效招式
    if(input.age>=m.windup+m.active)kind='shot'
    else if(m.parryTicks<=0)kind='blocked'
    else if(input.age<m.windup-m.parryTicks)kind='early'
    else if(input.age<m.windup)kind='parry'
    else kind='late'
  }
  // 除 empty 外每发只扣 1 弹
  const spent=ammo-1
  if(kind==='parry')return {kind,ammo:spent,madness:clamp(input.madness+md.parry,0,md.cap),lockTicks:0}
  // early/late/blocked 是失败的枪反；shot/miss 只是普通开枪
  const failed=kind==='early'||kind==='late'||kind==='blocked'
  return {kind,ammo:spent,madness:clamp(input.madness+(failed?md.failedParry:md.shot),0,md.cap),lockTicks:failed?p.failureTicks:p.recoveryTicks}
}

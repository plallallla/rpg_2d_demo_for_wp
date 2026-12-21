// 脚点锚定的实体框；战斗和调试均使用逻辑像素。
const sizes={hound:[25,43],guard:[22,83],seer:[16,78],boss:[24,94]}
export function body(actor){
  const [r,height]=sizes[actor.type]||[16,76]
  return {left:actor.x-r,right:actor.x+r,top:actor.y-height,bottom:actor.y}
}
export function intersects(a,b){
  return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom
}
export function strike(actor,dir,reach,top=75,bottom=7){
  return {left:actor.x+(dir<0?-reach:0),right:actor.x+(dir>0?reach:0),
    top:actor.y-top,bottom:actor.y-bottom}
}

// 先退让移动的一方；只有主动冲刺或跳过头顶能换边。
export function separate(w,moving){
  const h=w.hero,e=w.knight
  if(!e||h.dashing||!intersects(body(h),body(e)))return
  const dir=h.x<=e.x?1:-1
  const gap=16+sizes[e.type][0]
  if(moving==='hero'||e.state==='act'){
    h.x=Math.max(16,Math.min(944,e.x-dir*gap))
    if(h.vx*dir>0)h.vx=0
    if(Math.abs(e.x-h.x)<gap)e.x=h.x+dir*gap
  }else{
    e.x=Math.max(26,Math.min(934,h.x+dir*gap))
    if(Math.abs(e.x-h.x)<gap)h.x=e.x-dir*gap
  }
}
export function aim(w){
  const h=w.hero,e=w.knight
  if(!w.ammo)return '空仓 · 近战补弹'
  if(!e)return '射击'
  if((e.x-h.x)*h.facing<0)return '背向目标'
  if(Math.abs(e.x-h.x)>230)return '超出射程'
  if(!intersects(strike(h,h.facing,230,50,30),body(e)))return '高度不符'
  if(e.parryOpen)return '弹反'
  if(e.state==='wind')return '过早'
  if(e.state==='act')return '过晚'
  return '射击'
}
export function advice(w){
  const e=w.knight,s=w.wp
  if(!e)return null
  if(e.executeUntil>w.tick)return Math.abs(w.hero.x-e.x)>100?'靠近敌人 · J 处决':'J · 处决'
  if(w.tick<w.feedbackUntil)return w.feedback
  if(e.state==='wind'){
    const msg=aim(w)
    if(msg==='过早')return '蓄势 · 等待金环'
    if(msg!=='弹反')return msg
    if(s&&(s.act==='charge'||s.cd>0||(s.dat&&s.t+1<s.dat[0]+s.dat[1])))return '动作中 · 注意闪避'
    return 'Q · 现在弹反'
  }
  return null
}
export function debugBoxes(ctx,w){
  function box(b,c){
    if(!b)return
    ctx.strokeStyle=c;ctx.lineWidth=1.5
    ctx.strokeRect(b.left,b.top,b.right-b.left,b.bottom-b.top)
  }
  ctx.save()
  box(body(w.hero),'#79fff1')
  if(w.knight)box(body(w.knight),'#ff959b')
  box(w.attackBox,'#fff184')
  box(w.dangerBox,'#ff4d29')
  ctx.fillStyle='#faf0d0';ctx.font='13px monospace';ctx.textAlign='center'
  const e=w.knight
  ctx.fillText('tick '+w.tick+' | '+(w.wp?.act||'idle')+' | '+(e?e.state+' '+Math.max(0,e.until-w.tick)+'f · '+aim(w):'explore'),480,92)
  ctx.restore()
}

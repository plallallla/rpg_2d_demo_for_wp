export function draw(ctx,w,{config:c,manifest:m,images:im},debug,battle){
  const {room:r,player:p}=c,h=w.hero,k=w.knight,t=w.tick
  const [W,H]=r.size
  ctx.setTransform(ctx.canvas.width/W,0,0,ctx.canvas.height/H,0,0)
  function rect(x,y,a,b,color){
    ctx.fillStyle=color
    ctx.fillRect(x,y,a,b)
  }
  function text(s,x,y,color='#c8e6ed'){
    ctx.fillStyle=color
    ctx.font='14px system-ui'
    ctx.fillText(s,x,y)
  }
  rect(0,0,W,H,'#101729')
  if(im[r.background])ctx.drawImage(im[r.background],0,0)
  const shade=ctx.createLinearGradient(0,0,0,H)
  shade.addColorStop(0,'#050c1ad9')
  shade.addColorStop(.48,'#10233924')
  shade.addColorStop(1,'#061023a8')
  rect(0,0,W,H,shade)
  for(let i=1;i<72;i++){
    const x=i*283%W+6*Math.sin(t/55+i)
    rect(x,430-(i*137+t*(.12+i%4*.08))%380,2,2,'#8fe8e28c')
  }
  const material=w.build.surface
  const tint={stone:'#94dad9',wood:'#d7a476',ice:'#aceaff'}[material]
  for(const {left:x,right,y} of r.oneWay){
    rect(x,y,right-x,16,'#111629')
    rect(x,y,right-x,3,tint)
    rect(x+5,y+7,right-x-10,1,'#61798d')
    for(const u of [x+16,right-16]){
      rect(u-6,y+10,12,15,'#111629')
      rect(u-1,y+8,2,29,'#aa956e')
    }
  }
  for(let x=0;x<W;x+=64)rect(x,r.floorY,62,6,material==='stone'?'#65788a':tint)
  rect(0,r.floorY,W,1,'#d3c39d')
  const a=h.action,kind=a.kind,age=t-a.start
  const move=[...c.blade.chain,c.blade.heavy].find(mv=>mv.id===a.moveId)
  const active=!!move&&kind==='attack'&&age>=move.windup&&age<move.windup+move.active
  const charge=kind==='charge'?Math.min(1,age/c.blade.chargeMaxTicks):0
  const strike=kind==='attack'||kind==='charge'
  const pose=kind==='hurt'||kind==='dead'?'hero_hurt':h.dashing||strike?'hero_strike':!h.grounded?'hero_run1':Math.abs(h.vx)>1?'hero_run'+(1+Math.floor(t/6)%2):'hero_idle'
  const {feet,hand}=m.images[pose],blade=c.blade.image
  const [px,py]=m.images[blade].pivot
  // 刀角跟随配置时段：前摇举刀、有效帧挥出、后摇收回，保证刀身与判定一致
  function bladeAngle(){
    if(kind==='charge')return -.75-1.5*charge+(charge>=1?Math.sin(t*1.1)*.06:0)
    if(!move)return h.dashing?0:-.75
    if(age<move.windup)return -.75-1.25*Math.min(1,age/move.windup)
    if(active)return -2+2.9*((age-move.windup+1)/move.active)
    return .9-1.65*Math.min(1,(age-move.windup-move.active)/move.recovery)
  }
  const flash=kind==='hurt'&&age<6
  ctx.save()
  ctx.translate(h.x,h.y)
  ctx.scale(h.facing,1)
  if(h.dashing){
    for(let j=1;j<5;j++)rect(-j*26,-24-j*10,j*22,2,'#78efe7aa')
  }
  if(kind==='dead')ctx.rotate(-1.4*Math.min(1,age/12))
  if(im[pose]){
    if(flash)ctx.filter='brightness(2.6)'
    ctx.drawImage(im[pose],-feet[0],-feet[1])
    ctx.filter='none'
  }else {rect(-12,-75,24,75,flash?'white':'#dde6ee');rect(6,-65,7,4,'#088')}
  ctx.translate(hand[0]-feet[0],hand[1]-feet[1])
  ctx.rotate(bladeAngle())
  if(im[blade])ctx.drawImage(im[blade],-px,-py)
  ctx.restore()
  if(kind==='charge'){
    rect(h.x-26,h.y-104,52,5,'#43536f')
    rect(h.x-26,h.y-104,52*charge,5,charge>=1?'#ffd36b':'#71efe2')
    if(charge>=1)text('重击就绪',h.x-28,h.y-112,'#ffd36b')
  }
  const cd=Math.max(w.player.dashReadyAt-t,0)
  text('冲刺  /  '+(cd||w.player.airDashUsed?'恢复中':'就绪'),28,37)
  rect(28,49,118,3,'#43556f')
  rect(28,49,w.player.airDashUsed?0:118*(1-cd/p.dash.cooldownTicks),3,'#71efe2')
  text('精良 · 快刀',850,38,m.colors.fine)
  const km=k.action.kind==='attack'?c.knight.moves.find(mv=>mv.id===k.action.moveId):null
  const danger=!!km&&t-k.action.start<km.windup+km.active
  const hint=w.result?(w.result==='won'?'骑士倒下 · R 再来一次':'按 R 重新挑战')
    :kind==='charge'?'松开 右键 / K 释放重击 · Shift 冲刺可取消'
    :danger?'骑士'+(km.id==='shove'?'推撞':'重劈')+' · 后撤或 Shift 冲刺躲开'
    :Math.abs(k.x-h.x)>c.knight.wakeDistance?'靠近骑士开始决斗 · J/左键 三连 · K/右键 蓄力重击'
    :'J 连按打出三段快刀 · 骑士收招时贴近反击'
  text('◆　'+hint,32,503)
  const b=w.build
  text('G  '+c.build.surfaces[material][0]+'    /    '+b.weight.toFixed(1)+' kg    /    抓地 ×'+b.grip.toFixed(2)+'    /    速度 '+Math.round(Math.abs(h.vx)),570,503,tint)
  if(debug){
    text('tick '+t+'   '+kind+(a.moveId?' '+a.moveId:'')+' #'+a.id+' age '+age+'   x '+h.x.toFixed(1)+'   y '+h.y.toFixed(1)+'   vx '+h.vx+'   vy '+h.vy,300,36)
    rect(h.x-3,h.y-3,6,6,'orange')
    if(active){
      ctx.strokeStyle='#ff9a3c'
      ctx.lineWidth=1
      ctx.strokeRect(Math.min(h.x,h.x+h.facing*move.reach),h.y-p.body[1],move.reach,p.body[1])
    }
    text('knight  hp '+k.hp+'   '+k.action.kind+(k.action.moveId?' '+k.action.moveId:'')+' age '+(t-k.action.start)+'   x '+k.x.toFixed(1),300,52,'#9fb3c8')
    rect(k.x-3,k.y-3,6,6,'orange')
  }
  battle.draw(ctx,w)
}

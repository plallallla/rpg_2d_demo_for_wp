export function stepMotion({hero:h,player:s,tick:t,build},i,{room,player:p,tickHz:hz},events){
  const b=s.bufferedUntil
  if(i.pressed&1)b.jump=t+p.bufferTicks
  if(i.pressed&2)b.dash=t+p.bufferTicks
  if(t>=s.dashEnd && i.axis)h.facing=i.axis
  if(t<b.dash && t>=s.dashReadyAt && !s.airDashUsed){
    b.dash=0
    s.dashEnd=t+p.dash.ticks
    s.dashReadyAt=t+p.dash.cooldownTicks
    s.airDashUsed=!h.grounded
    h.invulnerableUntil=t+p.dash.invulnerableTicks
    events.push({type:'Dash',tick:t})
  }
  const wasGrounded=h.grounded
  function jump(){
    b.jump=s.coyoteUntil=0
    h.grounded=false
    h.vy=-(i.held&1?p.jumpSpeed:p.jumpCutSpeed)
  }
  h.dashing=t<s.dashEnd
  if(h.dashing){
    h.vx=h.vy=0
    h.x+=h.facing*p.dash.distance/p.dash.ticks
  }else{
    if(t<b.jump && (h.grounded||t<s.coyoteUntil))jump()
    // Strong initial push, ease into cruising speed. Reversal brakes
    // harder than coasting, but only until the old momentum is gone.
    const ratio=Math.min(1,Math.abs(h.vx)/build.speed)
    const reversing=i.axis*h.vx<0
    let rate
    if(!h.grounded)rate=i.axis?build.air:build.drag
    else if(!i.axis)rate=build.brake*(.76+.48*ratio)
    else if(reversing)rate=build.turn
    else rate=build.drive*(1.34-.72*ratio)
    const target=reversing && h.grounded?0:i.axis*build.speed
    const dv=rate/hz
    h.vx+=Math.max(-dv,Math.min(dv,target-h.vx))
    h.x+=h.vx/hz
    if(i.released&1)h.vy=Math.max(h.vy,-p.jumpCutSpeed)
    h.vy+=p.gravity/hz
  }
  const half=p.body[0]/2
  h.x=Math.max(half,Math.min(room.size[0]-half,h.x))
  if((h.x===half && h.vx<0)||(h.x===room.size[0]-half && h.vx>0))h.vx=0
  let floor=room.floorY
  for(const a of room.oneWay){
    if(h.x>=a.left && h.x<=a.right && h.y<=a.y)floor=Math.min(floor,a.y)
  }
  h.y+=h.vy/hz
  h.grounded=h.y>=floor
  if(h.grounded){
    h.y=floor
    h.vy=0
    s.airDashUsed=false
    if(!h.dashing && t<b.jump)jump()
  }else if(wasGrounded && h.vy>=0)s.coyoteUntil=t+1+p.coyoteTicks
}

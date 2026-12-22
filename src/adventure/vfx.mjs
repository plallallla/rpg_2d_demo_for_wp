// Combat visuals use fixed-step ages and capture world coordinates at emission.
// No timers, random values, or hit tests in the rendering path.
import {bloom} from './art.mjs'
export const tint={blade:'#67ebff',great:'#cb93ff',spear:'#ffcd67',chain:'#dfe9ff',fists:'#ff9fcf'}
const tau=Math.PI*2
const out=t=>1-(1-t)**3
const roll=i=>(Math.sin(i*457.1)*921.1%1+1)%1

function streak(ctx,x,y,angle,length,r,color){
  const dx=Math.cos(angle),dy=Math.sin(angle)
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.moveTo(x-dx*length*.23,y-dy*length*.23)
  ctx.lineTo(x-dy*r,y+dx*r)
  ctx.lineTo(x+dx*length,y+dy*length)
  ctx.lineTo(x+dy*r,y-dx*r)
  ctx.closePath();ctx.fill()
}

function burst(ctx,time,count,range,color){
  const a=out(time)
  for(let i=0;i<count;i++){
    const angle=i*2.4,dist=range*a*(.24+.87*roll(i+13))
    streak(ctx,Math.cos(angle)*dist,Math.sin(angle)*dist+time*time*15,
      angle,3+range*(1-time)*.28*roll(i+1),1.7-time,i%3?color:'#fffce9')
  }
}

function crescent(ctx,r,thick,color,arc){
  ctx.beginPath()
  for(let j=0;j<=32;j++){
    const t=j/32,angle=-1.56+arc*t
    ctx.lineTo(r*Math.cos(angle),r*Math.sin(angle))
  }
  for(let j=32;j>=0;j--){
    const t=j/32,angle=-1.56+arc*t,inner=r-thick*Math.sin(Math.PI*t)
    ctx.lineTo(inner*Math.cos(angle),inner*Math.sin(angle))
  }
  ctx.closePath();ctx.fillStyle=color;ctx.fill()
}

export function weaponLight(ctx,q){
  const u=q.t/q.life,a=out(u),color=tint[q.weapon]||'#ffdf98'
  ctx.save()
  ctx.translate(q.x,q.y)
  ctx.scale(q.a,1)
  ctx.globalCompositeOperation='lighter'
  ctx.globalAlpha=(1-u)**1.35
  if(q.k==='slash'){
    const reach=q.r
    if(q.weapon==='spear'){
      const dist=reach*(.78+a*.3)
      streak(ctx,dist*.25,0,0,dist*.82,5,color)
      streak(ctx,dist*.32,0,0,dist*.71,2.3,'#fff9b1')
      for(const s of [-1,1])streak(ctx,dist*.5,s*9,0,dist*.35,1,color)
      bloom(ctx,dist,0,17,color,.55)
    }else{
      const heavy=q.weapon==='great'||q.charged
      const radius=reach*(.75+.29*a)
      ctx.scale(1,(q.reverse?-1:1)*.72)
      ctx.rotate(-.55+a*.69)
      const span=2.67*Math.min(1,u*4+.3)
      crescent(ctx,radius,heavy?27:16,color+'82',span)
      crescent(ctx,radius,heavy?9:6,'#caffff',span)
      crescent(ctx,radius+5,2,color,span*.91)
      if(heavy)crescent(ctx,radius-18,4,color,span*.85)
      bloom(ctx,radius*.83,-4,radius*.36,color,.28)
    }
  }else if(q.k==='ring'||q.k==='burst'){
    const big=q.k==='burst',r=q.r*(.4+a)
    ctx.lineWidth=1.7;ctx.strokeStyle='#ffe899'
    for(let i=0;i<2;i++){
      ctx.beginPath();ctx.arc(0,0,r-i*5,0,tau);ctx.stroke()
    }
    for(let i=0;i<4;i++)streak(ctx,0,0,i*Math.PI/2+(big?-.7:0),r*(i%2?1:1.9),6,'#fff4c4')
    burst(ctx,u,18,q.r*1.51,'#ffe083')
    bloom(ctx,0,0,r,'#ffc452',.46)
  }else{
    const flash=q.k==='muzzle'
    if(flash)streak(ctx,0,0,0,80*(1-u),6,'#ffcb67')
    burst(ctx,u,flash?10:16,q.r*1.7,'#ffbf69')
    bloom(ctx,0,0,q.r*1.45,'#ff9540',.7)
    streak(ctx,0,0,-.94,q.r*(1-u)*1.5,3,'#fff9ca')
  }
  ctx.restore()
}

// Glints, landing dust and the enemy's attack trace are below the actors.
export function underlay(ctx,w){
  const h=w.hero,e=w.knight,t=w.tick
  ctx.save()
  if(e){
    const x=e.x,y=e.y
    bloom(ctx,x,y-38,70,e.phase===2?'#fb492d':'#961b34',.21)
    if(e.state==='act'){
      ctx.save()
      ctx.translate(x,y-38)
      ctx.scale(e.dir,1)
      ctx.globalCompositeOperation='lighter'
      if(e.type==='guard'){
        ctx.scale(1,.78)
        crescent(ctx,92,18,'#ff663aa8',2.05)
        crescent(ctx,94,3,'#ffddb2',2.05)
      }else if(e.type!=='seer'){
        for(let i=0;i<4;i++)
          streak(ctx,12,i*7-10,Math.PI,54+roll(i)*65,1.6,'#ff684496')
      }
      ctx.restore()
    }
    for(const s of e.shots)bloom(ctx,s.x,s.y,26,'#ed4fff',.65)
    if(e.wave)bloom(ctx,e.wave.x,445,29,'#ff5a2e',.72)
    if(t-e.quakeAt>=0&&t-e.quakeAt<16){
      ctx.save()
      const age=(t-e.quakeAt)/16
      ctx.globalAlpha=1-age
      for(let j=0;j<42;j++)streak(ctx,j*24,450,-1.57,14+roll(j)*66*out(age),5,'#ffac63')
      ctx.restore()
    }
  }
  if(w.wp?.act==='charge'){
    const power=Math.min(1,w.wp.t/w.wp.chargeTicks)
    const color=tint[w.weapon]
    bloom(ctx,h.x,h.y-45,72,color,.25*power)
    for(let j=0;j<12;j++){
      const r=(j*7+t*2)%62,a=j*2.4
      streak(ctx,h.x+r*Math.cos(a),h.y-44+r*Math.sin(a),a,7,1,color)
    }
    if(power===1){
      ctx.strokeStyle=color;ctx.lineWidth=1.3
      ctx.beginPath();ctx.ellipse(h.x,h.y,35,5,0,0,tau);ctx.stroke()
    }
  }
  if(w.ward){
    ctx.strokeStyle='#70fee9aa'
    ctx.beginPath();ctx.ellipse(h.x,h.y-40,31,46,0,0,tau);ctx.stroke()
  }
  if(t-w.wardBreak<22){
    ctx.save();ctx.translate(h.x,h.y-38)
    ctx.globalAlpha=1-(t-w.wardBreak)/22
    burst(ctx,(t-w.wardBreak)/22,28,80,'#6affff');ctx.restore()
  }
  for(const puff of [w.touchdown,w.takeoff,w.rush,w.ashes]){
    if(!puff||t-puff.at>puff.life)continue
    const u=(t-puff.at)/puff.life
    ctx.save()
    ctx.translate(puff.x,puff.y)
    ctx.globalAlpha=1-u
    ctx.globalCompositeOperation='lighter'
    if(puff===w.rush){
      ctx.scale(puff.dir,1)
      for(let i=0;i<9;i++)streak(ctx,Math.min(97,160*u)*roll(i),-10-roll(i+4)*47,0,45+28*roll(i*7),1.5,'#74d9ff88')
    }else if(puff===w.takeoff){
      for(const sign of [-1,1]){
        for(let j=0;j<6;j++){
          const x=sign*(4+out(u)*16),a=-1+j*.23
          streak(ctx,x,-9+u*9+j*2,sign===1?a:Math.PI-a,(62-j*6)*out(u),3.7,'#a3ffed')
        }
      }
    }else if(puff===w.ashes){
      for(let i=0;i<34;i++){
        const x=(roll(i+6)-.5)*(35+80*u),y=-roll(i)*64-85*u*roll(i+2)
        streak(ctx,x,y,-1.42,3+roll(i*3)*9,1.9,i%3?'#f57754':'#ffda99')
      }
    }else{
      for(let j=0;j<14;j++){
        const s=j%2?1:-1
        streak(ctx,s*(6+roll(j)*44*out(u)),-Math.sin(u*Math.PI)*roll(j*2)*13, s>0?-.2:3.34,12,1.5,'#e2e1cb99')
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

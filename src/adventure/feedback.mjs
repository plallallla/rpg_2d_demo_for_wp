import {body,debugBoxes} from './contact.mjs'
import {bloom} from './art.mjs'

const palette={blade:'#5ad8ff',great:'#d69cfa',spear:'#ffc56b'}
const names={blade:'快刀',great:'重剑',spear:'长枪'}
function label(ctx,str,x,y,color,size=14){
  ctx.font='600 '+size+'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
  ctx.textAlign='center'
  ctx.lineWidth=4;ctx.strokeStyle='#09121b'
  ctx.strokeText(str,x,y)
  ctx.fillStyle=color;ctx.fillText(str,x,y)
}
export function effects(ctx,w,debug){
  const t=w.tick,h=w.hero,e=w.knight,d=w.damage
  ctx.save()
  if(t-w.hurtAt<12){
    ctx.globalAlpha=.32*(1-(t-w.hurtAt)/12)
    ctx.strokeStyle='#fc4a56';ctx.lineWidth=24;ctx.strokeRect(0,0,960,480)
    ctx.globalAlpha=1
  }
  if(d&&t-d.at<24){
    const age=t-d.at
    ctx.globalAlpha=Math.min(1,(24-age)/10)
    const dx=e?.state==='wind'?-e.facing*40:0
    label(ctx,'-'+d.amount,d.x+dx,(e?body(e).top:d.y-75)-15-age*1.3,'#ffedbb',d.amount>15?22:16)
    ctx.globalAlpha=1
  }
  // Draw last over weapon trails. The outer ring fills towards the parry window.
  if(e?.state==='wind'){
    const x=e.x,y=body(e).top-(e.type==='guard'?49:32),color=e.parryOpen?'#ffe79a':'#ff8a67'
    if(e.parryOpen)bloom(ctx,x,y,37,'#ffc200',.45)
    ctx.fillStyle='#0b0e19ee';ctx.strokeStyle=color;ctx.lineWidth=1.5
    ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();ctx.stroke()
    ctx.lineWidth=2.5
    ctx.beginPath();ctx.arc(x,y,16,-Math.PI/2,(e.warn*2-.5)*Math.PI);ctx.stroke()
    label(ctx,e.parryOpen?'Q':'!',x,y+5,color,15)
  }
  if(t-w.parryAt<18){
    const u=(t-w.parryAt)/18
    ctx.globalAlpha=1-u;ctx.strokeStyle='#ffeb9e';ctx.lineWidth=3
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,rad=45+u*76
      ctx.beginPath()
      ctx.moveTo(h.x+Math.cos(a)*rad,h.y-40+Math.sin(a)*rad)
      ctx.lineTo(h.x+Math.cos(a)*(rad+22),h.y-40+Math.sin(a)*(rad+22))
      ctx.stroke()
    }
    ctx.globalAlpha=1
  }
  if(t-w.swapAt<35)label(ctx,names[w.weapon],h.x,h.y-98,palette[w.weapon])
  if(t-w.rewardAt<110){
    const title={1:'获得 · 墓园铜钥',2:'回廊已解封',3:'获得 · 翼印    空中再按跳跃'}[w.room]
    if(title)label(ctx,title,480,247,'#ffe3a2',21)
  }
  if(debug)debugBoxes(ctx,w)
  ctx.restore()
}

export function belt(ctx,w){
  ctx.save()
  Object.keys(names).forEach((key,i)=>{
    const x=19+68*i,active=key===w.weapon
    ctx.fillStyle=active?'#263749':'#121f31'
    ctx.fillRect(x,486,62,31)
    ctx.fillStyle=active?palette[key]:'#8294ac'
    if(active)ctx.fillRect(x,516,62,2)
    ctx.font='13px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui';ctx.textAlign='center'
    ctx.fillText((i+1)+' '+names[key],x+31,506)
  })
  for(let i=0;i<6;i++){
    ctx.fillStyle=i<w.ammo?'#efc988':'#344457'
    ctx.fillRect(233+i*9,494,6,14)
  }
  ctx.restore()
}

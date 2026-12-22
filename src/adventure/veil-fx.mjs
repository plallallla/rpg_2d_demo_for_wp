// 疯狂系统的表现层：HUD 疯狂条、阶段/见证/休息横幅、真名卡、隐藏石台与互动点、回声光团、世界异象。
// 恐怖感来自"看见了不该看见的东西"，所以异象只贴边、不遮挡中心，UI 始终准确。
import {bloom} from './art.mjs'
import {body} from './contact.mjs'
import {curseName,cfg,PEEK,SUNK} from './veil.mjs'
import {names,trueNames,weaknesses,inscriptions,hiddenProp} from './route.mjs'

const TAU=Math.PI*2
export const STAGE=['#8fd3c8','#d8c27a','#c58cf0','#ff6a5c']
const NOTE=[
  '信息可靠 · 无枪械加成',
  '枪械伤害 +5%',
  '隐藏之物显现 · 敌人出现强化招式 · 枪反窗口 +15%',
  '受到伤害 +15% · 敌人新增攻击模式 · 枪反触发回声'
]
const FONT='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
function text(ctx,str,x,y,color,size=12,align='center',weight=500){
  ctx.fillStyle=color
  ctx.font=weight+' '+size+'px '+FONT
  ctx.textAlign=align
  ctx.fillText(str,x,y)
}
function outlined(ctx,str,x,y,color,size){
  ctx.font='600 '+size+'px '+FONT
  ctx.textAlign='center'
  ctx.lineWidth=4;ctx.strokeStyle='#0a0d18'
  ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y)
}
const fade=(w,at,life)=>Math.max(0,Math.min(1,(life-(w.tick-at))/20))

// 真名：窥视起看见，或读过铭文后一直记得
export const enemyTitle=(w,type)=>w.veil.index>=PEEK||w.progress.truenames.includes(type)?trueNames[type]:names[type]

// 世界底层：窥视起墙面血肉脉动；沉沦后远处出现轮廓与边缘暗角
export function veilBack(ctx,w,still){
  const i=w.veil.index
  if(i<PEEK)return
  const t=still?0:w.tick
  ctx.save()
  for(const x of [16,944])for(let k=0;k<4;k++)bloom(ctx,x,118+k*84,26+7*Math.sin(t*.05+k*1.7),'#a8324a',.17)
  if(i>=SUNK){
    ctx.globalAlpha=.24+.04*Math.sin(t*.03)
    ctx.fillStyle='#120614'
    for(const [x,h,ph] of [[150,210,0],[520,262,2],[820,190,4]]){
      const sway=Math.sin(t*.02+ph)*6
      ctx.beginPath();ctx.moveTo(x-26,450);ctx.quadraticCurveTo(x-10+sway,450-h*.6,x+sway,450-h)
      ctx.quadraticCurveTo(x+10+sway,450-h*.6,x+26,450);ctx.closePath();ctx.fill()
    }
    ctx.globalAlpha=1
    const g=ctx.createRadialGradient(480,270,250,480,270,560)
    g.addColorStop(0,'#1a041000');g.addColorStop(1,'#1a041055')
    ctx.fillStyle=g;ctx.fillRect(0,0,960,540)
  }
  ctx.restore()
}

// 隐藏石台与互动点：只在窥视起可见、可站
export function veilProps(ctx,w){
  if(w.veil.index<PEEK)return
  ctx.save()
  for(const a of w.physics.room.oneWay){
    if(!a.hidden)continue
    const width=a.right-a.left
    ctx.fillStyle='#c58cf026';ctx.fillRect(a.left,a.y,width,12)
    ctx.fillStyle='#c58cf077';ctx.fillRect(a.left,a.y,width,3)
    ctx.strokeStyle='#e4c6ffbb';ctx.lineWidth=1
    for(let x=a.left+10;x<a.right-12;x+=22){
      ctx.beginPath();ctx.moveTo(x,a.y+7);ctx.lineTo(x+6,a.y+11);ctx.lineTo(x+12,a.y+7);ctx.stroke()
    }
  }
  const secret=hiddenProp(w.room)
  const taken=secret?.kind==='sedative'&&w.progress.pickups.includes(w.room)
  if(secret&&!taken){
    const pulse=.6+.4*Math.sin(w.tick*.08)
    bloom(ctx,secret.x,secret.y-16,28,'#d49cff',.32*pulse)
    if(secret.kind==='sedative'){
      ctx.fillStyle='#9fe8dc';ctx.fillRect(secret.x-4,secret.y-22,8,14)
      ctx.fillStyle='#e9f7f4';ctx.fillRect(secret.x-3,secret.y-28,6,6)
    }else{
      ctx.fillStyle='#2a1d3a';ctx.fillRect(secret.x-11,secret.y-30,22,30)
      ctx.strokeStyle='#d49cff';ctx.lineWidth=1.2;ctx.strokeRect(secret.x-11,secret.y-30,22,30)
      ctx.fillStyle='#e4c6ff';ctx.fillRect(secret.x-6,secret.y-24,12,2);ctx.fillRect(secret.x-6,secret.y-18,12,2);ctx.fillRect(secret.x-6,secret.y-12,8,2)
    }
  }
  ctx.restore()
}

// 前景：回声光团、枪反回声反击、见证光环、凝视进度
export function veilFront(ctx,w){
  const h=w.hero
  ctx.save()
  for(const q of w.echoes??[]){
    ctx.globalAlpha=Math.min(1,q.life/20)
    bloom(ctx,q.x,q.y,24,'#ff6a5c',.5)
    ctx.fillStyle='#ffd6cf';ctx.beginPath();ctx.arc(q.x,q.y,5,0,TAU);ctx.fill()
    ctx.strokeStyle='#ff6a5c';ctx.lineWidth=2
    ctx.beginPath();ctx.arc(q.x,q.y,11+3*Math.sin(w.tick*.4),0,TAU);ctx.stroke()
  }
  ctx.globalAlpha=1
  if(w.echoHit&&w.tick-w.echoHit.at<16){
    const u=(w.tick-w.echoHit.at)/16,e=w.knight
    ctx.globalAlpha=1-u;ctx.strokeStyle='#d49cff';ctx.lineWidth=4-3*u
    const x=e?e.x:w.echoHit.x,y=e?e.y:w.echoHit.y
    ctx.beginPath();ctx.moveTo(x-40+80*u,y-70);ctx.lineTo(x+40-80*u,y-10);ctx.stroke()
  }
  if(w.witnessUntil>w.tick)bloom(ctx,h.x,h.y-38,64+10*Math.sin(w.tick*.3),'#ff6a5c',.36)
  if(w.gaze>0){
    ctx.strokeStyle='#c58cf0';ctx.lineWidth=2.5
    ctx.beginPath();ctx.arc(h.x,h.y-96,9,-Math.PI/2,-Math.PI/2+TAU*w.gaze/12);ctx.stroke()
    text(ctx,'凝视',h.x,h.y-112,'#e4c6ff',11)
  }
  ctx.restore()
}

// 事件横幅与卡片
export function veilNotes(ctx,w){
  const p=w.progress
  if(w.veilGain&&w.tick-w.veilGain.at<48){
    const g=w.veilGain,up=g.to>g.from,age=w.tick-g.at
    ctx.globalAlpha=Math.min(1,(48-age)/16)
    outlined(ctx,(up?'+':'−')+Math.abs(g.to-g.from)+' '+g.reason,w.hero.x,w.hero.y-128-age*.5,up?STAGE[w.veil.index]:'#8fd3c8',13)
    ctx.globalAlpha=1
  }
  if(w.stageAt!==undefined&&w.tick-w.stageAt<170){
    ctx.globalAlpha=fade(w,w.stageAt,170)
    text(ctx,'疯狂'+(w.stageDir>0?'升阶':'回落')+' · '+w.veil.name,480,150,STAGE[w.veil.index],26,'center',600)
    text(ctx,NOTE[w.veil.index],480,172,'#f1e8ff',13)
    ctx.globalAlpha=1
  }
  if(w.witnessAt!==undefined&&w.tick-w.witnessAt<200){
    ctx.globalAlpha=fade(w,w.witnessAt,200)
    text(ctx,'见　证',480,196,'#ff6a5c',34,'center',700)
    text(ctx,'短暂无敌 · 火力全开 · 已装填并强化下一枪',480,222,'#ffd9d4',14)
    if(w.witnessCurse)text(ctx,'诅咒 · '+curseName(w.witnessCurse),480,243,'#d49cff',13)
    ctx.globalAlpha=1
  }
  if(w.witnessUntil>w.tick){
    ctx.save();ctx.globalAlpha=.35+.25*Math.sin(w.tick*.4)
    ctx.strokeStyle='#ff6a5c';ctx.lineWidth=6;ctx.strokeRect(3,3,954,486)
    ctx.restore()
  }
  if(w.sedativeAt!==undefined&&w.tick-w.sedativeAt<70){
    ctx.globalAlpha=fade(w,w.sedativeAt,70)
    text(ctx,'镇定剂 · 疯狂 '+Math.min(0,w.sedativeDrop??-20),480,250,'#9fe8dc',16)
    ctx.globalAlpha=1
  }
  if(w.restAt!==undefined&&w.tick-w.restAt<120){
    ctx.globalAlpha=fade(w,w.restAt,120)
    text(ctx,'休息 · 生命回满 · 疯狂降至 '+Math.min(w.restFrom??0,35)+' · 诅咒清除',480,250,'#9effed',17)
    ctx.globalAlpha=1
  }
  if(w.cardAt!==undefined&&w.tick-w.cardAt<260){
    const foe=w.cardFoe,a=fade(w,w.cardAt,260)
    ctx.globalAlpha=a
    ctx.fillStyle='#0a0a16d9';ctx.fillRect(300,160,360,122)
    ctx.strokeStyle='#d49cff';ctx.lineWidth=1;ctx.strokeRect(300,160,360,122)
    text(ctx,trueNames[foe],480,188,'#e4c6ff',18,'center',600)
    text(ctx,'弱点 · '+weaknesses[foe],480,212,'#ffd257',13)
    text(ctx,inscriptions[foe],480,238,'#cfc3dc',13)
    text(ctx,p.truenames.includes(foe)?'真名已记入手札':'',480,264,'#8f8aa3',11)
    ctx.globalAlpha=1
  }
}

// 常驻 HUD：HP 条下方的疯狂条、阶段名、镇定剂数量、强化射击提示
export function veilHud(ctx,w){
  const p=w.progress,v=w.veil,ratio=p.madness/v.cap,x=35,width=186
  ctx.save()
  ctx.fillStyle='#030915d9';ctx.fillRect(x-1,63,width+2,7)
  ctx.strokeStyle='#dbc79c66';ctx.lineWidth=1;ctx.strokeRect(x-1,63,width+2,7)
  ctx.fillStyle=STAGE[v.index];ctx.fillRect(x,64,Math.max(0,ratio*width),5)
  if(v.index>=PEEK)bloom(ctx,x+ratio*width,66,9,STAGE[v.index],.45)
  for(const mark of [25,50,75]){
    ctx.fillStyle='#0a1020';ctx.fillRect(x+width*mark/100-.5,64,1,5)
  }
  text(ctx,'疯狂 '+Math.round(p.madness)+' · '+v.name,x,80,STAGE[v.index],11,'left',600)
  const doses='C 镇定 ×'+p.sedatives
  text(ctx,doses,x+width,80,p.sedatives?'#b7dcd9':'#55657a',11,'right')
  if(w.empowerShot)text(ctx,'下一枪 · 强化',x+width,94,'#ff6a5c',10,'right')
  if(w.witnessUntil>w.tick)text(ctx,'见证 · 无敌 '+Math.ceil((w.witnessUntil-w.tick)/60)+'s',x,94,'#ff6a5c',10,'left')
  for(const id of p.curses)text(ctx,'诅咒 · '+curseName(id),x,94+13*p.curses.indexOf(id),'#d49cff',10,'left')
  ctx.restore()
}

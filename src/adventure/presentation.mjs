import {drawPlate,stamp,bloom} from './art.mjs'
import {drawActor} from './poses.mjs'
import {drawScenery} from './scenery.mjs'
import {drawTerrain} from './terrain.mjs'
import {drawEnemy} from './enemy.mjs'
import {drawHero} from './weapon.mjs'
import {underlay} from './vfx.mjs'
import {advice} from './contact.mjs'
import {effects,belt} from './feedback.mjs'
import {rooms,gates,goal,platforms,shrine,branchTarget,hiddenProp,wardOf} from './route.mjs'
import {veilBack,veilProps,veilFront,veilNotes,veilHud,enemyTitle} from './veil-fx.mjs'
import {PEEK} from './veil.mjs'
import {foe,isBoss} from './ai.mjs'
import {close} from './game.mjs'

const gold='#ebd5a2'
const serif='Georgia,"Songti SC","STSong",serif'
function text(ctx,str,x,y,color=gold,size=14,align='center',family='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui' ){
  ctx.fillStyle=color
  ctx.font='500 '+size+'px '+family
  ctx.textAlign=align
  ctx.fillText(str,x,y)
}
function diamond(ctx,x,y,r,color,fill=false){
  ctx.beginPath()
  ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
  if(fill){ctx.fillStyle=color;ctx.fill()}
  else{ctx.strokeStyle=color;ctx.stroke()}
}
function strip(ctx,y,h,a,b){
  const g=ctx.createLinearGradient(0,y,0,y+h)
  g.addColorStop(0,a);g.addColorStop(1,b)
  ctx.fillStyle=g;ctx.fillRect(0,y,960,h)
}
function bar(ctx,x,ratio,color,enemy=false){
  ctx.save()
  ctx.translate(x,34)
  if(enemy)ctx.scale(-1,1)
  ctx.lineWidth=1
  ctx.strokeStyle='#dbc79c99'
  ctx.fillStyle='#030915d9'
  ctx.beginPath()
  ctx.moveTo(0,-6);ctx.lineTo(187,-6);ctx.lineTo(197,0)
  ctx.lineTo(187,6);ctx.lineTo(0,6);ctx.closePath();ctx.fill();ctx.stroke()
  ctx.fillStyle=color;ctx.fillRect(0,-3,Math.max(0,ratio)*186,6)
  ctx.fillStyle='#fffffc55';ctx.fillRect(0,-3,Math.max(0,ratio)*186,1.5)
  diamond(ctx,201,0,2,gold,true)
  diamond(ctx,0,0,16,'#0a1622',true)
  diamond(ctx,0,0,16,gold)
  diamond(ctx,0,0,11,color)
  diamond(ctx,0,0,5,color,true)
  ctx.restore()
}
function interfaceLayer(ctx,w){
  const e=w.knight,p=w.progress
  ctx.save()
  strip(ctx,0,91,'#020716de','#02071600')
  strip(ctx,454,40,'#03060e00','#03060eee')
  ctx.fillStyle='#03060eee';ctx.fillRect(0,494,960,46)
  bar(ctx,35,w.hero.hp/100,'#49cdbc')
  text(ctx,'猎人',57,21,'#fff2da',13,'left')
  text(ctx,Math.max(0,w.hero.hp)+' / 100',220,21,'#fffae6',12,'right')
  // 魂灯槽按本区 Boss 的 ward 表画：点亮几盏、还差几盏，一眼可见
  const ward=wardOf(w.room),lit=ward.filter(id=>p.lamps.includes(id)).length
  if(ward.length){
    for(let i=0;i<ward.length;i++)diamond(ctx,62+16*i,51,4.3,i<lit?'#8bfbe2':'#b7ad91',i<lit)
    text(ctx,w.ward?'魂灯庇护':'魂灯',62+16*ward.length+12,55,'#b7d5d3',11,'left')
  }
  if(e){
    bar(ctx,925,e.hp/e.maxHp,'#ef6664',true)
    // 敌名：路线表的 names / trueNames，未登记的新敌人回退到图鉴 name；Boss 显示阶段
    text(ctx,(enemyTitle(w,e.type)||foe(w.physics,e.type)?.name||e.type)+(isBoss(e.type,w.physics)?'    '+(e.phase===2?'Ⅱ':'Ⅰ'):''),902,21,w.veil.index>=PEEK?'#e4c6ff':'#ffe0cd',13,'right')
    text(ctx,Math.ceil(e.hp)+' / '+e.maxHp,740,21,'#eed4c0',12,'left')
  }
  ctx.shadowColor='#000';ctx.shadowBlur=6
  text(ctx,rooms[w.room].split('').join(' '),480,34,'#fff1d2',20,'center',serif)
  ctx.strokeStyle='#bfb08aaf'
  ctx.beginPath()
  for(const x of [380,536]){ctx.moveTo(x,28);ctx.lineTo(x+44,28)}
  ctx.stroke()
  for(const x of [372,588])diamond(ctx,x,28,3,gold,true)
  ctx.shadowBlur=0
  belt(ctx,w)
  veilHud(ctx,w)
  const near=!e&&gates(w.room,p).find(g=>close(w,g))
  const altar=shrine(w.room)
  const lamp=altar&&!e&&close(w,altar)&&!p.lamps.includes(w.room)
  const rest=altar&&!e&&close(w,altar)&&p.lamps.includes(w.room)
  const secret=!e&&w.veil.index>=PEEK?hiddenProp(w.room):null
  const hidden=secret&&close(w,secret)&&(secret.kind==='inscription'||!p.pickups.includes(w.room))?secret:null
  const object=branchTarget(w.room,p,a=>close(w,a))
  const instruction=object?'F  ·  '+object.label:lamp?'F  ·  点亮魂灯并休息':rest?'F  ·  休息 · 疯狂降至 35，清除诅咒':
    hidden?'F  ·  '+hidden.label:near?(near.lock||'F  ·  '+near.label):
    e?((e.armour??(e.type==='guard'||e.type==='boss'))?'正面有甲 · 蓄力或绕背':'近战补弹 · 留意金环'):'F  ·  交互'
  // 目标文案放右下第二行：左侧 484–518 是 8 格装备栏，居中会被盖住
  text(ctx,goal(w.room,p),933,528,'#faf1d5',12,'right')
  text(ctx,advice(w)||instruction,933,510,e?.parryOpen?'#ffe682':'#b7dcd9',14,'right')
  ctx.restore()
}

// Title plate: use the actual hunter and assets; do not spawn actors or run AI.
export function titleArt(ctx,w,art,t){
  const still={...w,tick:t,hero:{...w.hero,x:680,y:411,facing:-1}}
  if(!drawPlate(ctx,still,art,true))drawScenery(ctx,still)
  ctx.save()
  const scrim=ctx.createLinearGradient(0,0,710,60)
  scrim.addColorStop(0,'#020a15ef');scrim.addColorStop(.43,'#020b17ae')
  scrim.addColorStop(1,'#02091600')
  ctx.fillStyle=scrim;ctx.fillRect(0,0,960,540)
  ctx.fillStyle='#020712'
  ctx.beginPath();ctx.moveTo(577,431);ctx.lineTo(960,422);ctx.lineTo(960,540)
  ctx.lineTo(670,540);ctx.lineTo(649,507);ctx.lineTo(593,485);ctx.fill()
  if(!stamp(ctx,art,'ruins',867,411,660,118))ctx.fillRect(568,411,392,45)
  stamp(ctx,art,'monument',919,412,80)
  stamp(ctx,art,'shrine',850,411,51)
  bloom(ctx,850,370,79,'#50ffc3',.24+Math.sin(t*.07)*.04)
  if(art?.hunter){
    ctx.drawImage(art.hunter,536,154,396,264)
    bloom(ctx,597,361,20,'#64f3ff',.28+.22*Math.sin(t*.04))
  }else{
    ctx.translate(680,411);ctx.scale(1.73,1.73);ctx.translate(-680,-411)
    drawHero(ctx,still,drawActor)
  }
  ctx.restore()
  strip(ctx,443,97,'#05091300','#020610cc')
}
export function paintGame(ctx,w,art,{debug=false,still=false,hud=true}={}){
  ctx.save()
  if(!drawPlate(ctx,w,art,false,still))drawScenery(ctx,w)
  veilBack(ctx,w,still)
  const shake=still||debug?0:Math.min(3,w.stop||0)
  ctx.save()
  if(shake)ctx.translate(Math.sin(shake*8)*shake,Math.cos(shake*6)*shake*.55)
  drawTerrain(ctx,w,platforms(w.room),w.knight?[]:gates(w.room,w.progress),art)
  veilProps(ctx,w)
  underlay(ctx,w)
  if(w.knight)drawEnemy(ctx,w,art)
  drawHero(ctx,w,drawActor)
  veilFront(ctx,w)
  ctx.restore()
  if(!hud){ctx.restore();return}
  effects(ctx,w,debug)
  veilNotes(ctx,w)
  if(w.tick-w.litAt<90){
    const ward=wardOf(w.room),done=ward.filter(id=>w.progress.lamps.includes(id)).length
    text(ctx,!ward.length?'魂灯点亮':done>=ward.length?'魂灯齐明 · 本区首领可抵挡一次伤害':'魂灯点亮 · '+done+' / '+ward.length,480,242,'#ffedbf',20)
  }
  if(w.tick-w.wardBreak<52)text(ctx,'庇护 · 抵挡',480,285,'#98f7ed',18)
  if(w.tick-w.refundedAt<52)text(ctx,'回声抄本 · 返还一弹',480,266,'#ffe299',17)
  if(w.tick-w.copiedAt<125)text(ctx,'获得抄本 · 每房首次枪反返还一弹',480,263,'#fff0c8',18)
  if(w.ring&&w.tick-w.ring.at<63){
    const msg=w.ring.correct?w.progress.bells===3?'三钟齐鸣':w.ring.target.label+' · 回响':'音序中断 · 从低钟重来'
    text(ctx,msg,480,270,w.ring.correct?'#9effed':'#ffba89',17)
  }
  interfaceLayer(ctx,w)
  ctx.restore()
}

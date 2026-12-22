// 钟楼试炼表现层：场景复用冒险绘制，HUD 自绘（波次、分数、连击、增益、最佳）。
import {paintGame} from './presentation.mjs'
import {UPGRADES,waveInfo,comboMult,maxHp,COMBO_WINDOW} from './trials.mjs'

const gold='#ebd5a2',serif='Georgia,"Songti SC","STSong",serif'
const FONT='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
const ROMAN=['〇','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ','Ⅸ']
const roman=n=>ROMAN[Math.min(ROMAN.length-1,Math.max(0,n))]
function text(ctx,str,x,y,color=gold,size=13,align='center',family=FONT,weight=500){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+family;ctx.textAlign=align;ctx.fillText(str,x,y)
}
function diamond(ctx,x,y,r,color,fill=false){
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
  if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.stroke()}
}
function bar(ctx,x,ratio,color,enemy=false){
  const w=Math.max(0,Math.min(1,ratio))*186
  ctx.save();ctx.translate(x,34);if(enemy)ctx.scale(-1,1)
  ctx.lineWidth=1;ctx.strokeStyle='#dbc79c99';ctx.fillStyle='#030915d9'
  ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(187,-6);ctx.lineTo(197,0);ctx.lineTo(187,6);ctx.lineTo(0,6);ctx.closePath();ctx.fill();ctx.stroke()
  ctx.fillStyle=color;ctx.fillRect(0,-3,w,6)
  ctx.fillStyle='#fffffc55';ctx.fillRect(0,-3,w,1.5)
  diamond(ctx,201,0,2,gold,true);diamond(ctx,0,0,16,'#0a1622',true);diamond(ctx,0,0,16,gold);diamond(ctx,0,0,11,color);diamond(ctx,0,0,5,color,true)
  ctx.restore()
}

export function drawTrial(ctx,run,art,{debug=false,still=false,best=0}={}){
  if(!run.world)return
  paintGame(ctx,run.world,art,{debug,still,hud:false})
  trialHud(ctx,run,best)
}

export function trialHud(ctx,run,best=0){
  const w=run.world
  if(!w)return
  const info=waveInfo(run.wave),mult=comboMult(run.combo)
  ctx.save()
  const top=ctx.createLinearGradient(0,0,0,91);top.addColorStop(0,'#020716de');top.addColorStop(1,'#02071600')
  ctx.fillStyle=top;ctx.fillRect(0,0,960,91)
  const bottom=ctx.createLinearGradient(0,480,0,540);bottom.addColorStop(0,'#03060e00');bottom.addColorStop(1,'#03060ef2')
  ctx.fillStyle=bottom;ctx.fillRect(0,480,960,60)
  bar(ctx,35,Math.max(0,w.hero.hp)/maxHp(run),'#49cdbc')
  text(ctx,'猎人',57,21,'#fff2da',13,'left')
  text(ctx,Math.max(0,Math.ceil(w.hero.hp))+' / '+maxHp(run),220,21,'#fffae6',12,'right')
  if(w.knight){
    bar(ctx,925,w.knight.hp/w.knight.maxHp,'#ef6664',true)
    text(ctx,info.name+(info.boss?' · 首领':''),902,21,'#ffe0cd',13,'right')
    text(ctx,Math.ceil(w.knight.hp)+' / '+w.knight.maxHp,740,21,'#eed4c0',12,'left')
  }
  ctx.shadowColor='#000';ctx.shadowBlur=6
  text(ctx,'第 '+info.wave+' 波',480,32,'#fff1d2',20,'center',serif)
  text(ctx,'周期 '+roman(info.cycle)+' · '+(run.hitsTaken?'本波已受伤':'无伤通关 · 奖励 +50%'),480,50,'#b7dcd9',11)
  ctx.shadowBlur=0
  text(ctx,'分数 '+run.score,30,514,'#faf1d5',14,'left')
  text(ctx,'最佳 '+(best||'—'),150,514,'#8f9aa8',12,'left')
  text(ctx,run.combo?'连击 '+run.combo+' · ×'+mult:'连击 —',230,514,run.combo?'#ffe682':'#6f7b88',14,'left')
  if(run.comboLeft>0){ctx.fillStyle='#ffe682';ctx.fillRect(230,520,120*run.comboLeft/COMBO_WINDOW,2)}
  const chips=Object.keys(UPGRADES).filter(id=>run.upgrades[id]>0).map(id=>UPGRADES[id].name+' '+roman(run.upgrades[id]))
  text(ctx,chips.length?chips.join(' · '):'清波后三选一强化',930,514,'#d1c5a7',12,'right')
  if(w.tick<150){
    ctx.globalAlpha=Math.min(1,(150-w.tick)/30)
    text(ctx,'第 '+info.wave+' 波 · '+info.name,480,150,'#fff1d2',28,'center',serif,600)
    text(ctx,info.boss?'首领波 · 奖励翻倍':info.cycle>1?'敌人更强 · 出手更快':'清空敌人 · 三选一强化',480,176,'#d0e1e0',13)
    ctx.globalAlpha=1
  }
  ctx.restore()
}

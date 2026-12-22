// Pause atlas: explored rooms only. An unexplored exit contributes a lock and a bearing, never a node.
import {rooms,gates,gateDefs,shrine,bells,bellsHome,lecternHome,mapPoints,shortcuts} from './route.mjs'
import {MAP} from './room-format.mjs'
import {lore} from './lore.mjs'
import {drawPlate,bloom} from './art.mjs'

const gold='#ebd5a2',bright='#fff3d6',teal='#8bfbe2',amber='#ffcf8a',dim='#94a8bc',rust='#e0a87e'
const serif='Georgia,"Songti SC","STSong",serif'
const body='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
// 节点坐标由 data/rooms.json 的 map [列,行] 算出：8 列 × 4 行铺满「区域全图」面板（34,84,532,352）。
const CELL_X=532/MAP.cols,CELL_Y=70,OX=34+CELL_X/2,OY=155
const spots=mapPoints.map(([c,r])=>[OX+CELL_X*c,OY+CELL_Y*r])
// 捷径（从另一侧开启的门）画青色虚线；成对无序。
const QUICK=new Set(shortcuts.map(([a,b])=>Math.min(a,b)+':'+Math.max(a,b)))
const side=g=>g.x<200?'左':g.x>800?'右':g.y<300?'上':'中'
const TAU=Math.PI*2
function text(ctx,str,x,y,color,size=12,align='left',family=body){
  ctx.fillStyle=color;ctx.font='500 '+size+'px '+family
  ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(str,x,y)
}
function diamond(ctx,x,y,r,stroke,fill){
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}
}
function rule(ctx,a,b,y,color='#bfb08a55'){
  ctx.strokeStyle=color;ctx.lineWidth=1
  ctx.beginPath();ctx.moveTo(a,y+.5);ctx.lineTo(b,y+.5);ctx.stroke()
}
function panel(ctx,x,y,w,h,cap){
  ctx.fillStyle='#040f1ce9';ctx.fillRect(x,y,w,h)
  ctx.strokeStyle='#bfb08a99';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1)
  ctx.strokeStyle='#bfb08a2b';ctx.strokeRect(x+4.5,y+4.5,w-9,h-9)
  for(const [cx,cy] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]])diamond(ctx,cx,cy,4.2,gold,'#061321')
  text(ctx,cap,x+16,y+23,gold,11.5,'left',serif)
}
function wrap(ctx,str,x,y,width,size,color,lead){
  ctx.font='500 '+size+'px '+body
  const out=[];let line=''
  for(const ch of String(str||''))if(line&&ctx.measureText(line+ch).width>width){out.push(line);line=ch}else line+=ch
  if(line)out.push(line)
  out.slice(0,3).forEach((l,i)=>text(ctx,l,x,y+i*lead,color,size))
  return y+Math.min(3,out.length)*lead
}
function header(ctx,p,known){
  ctx.save();ctx.shadowColor='#000';ctx.shadowBlur=9
  text(ctx,'深 渊 地 图',480,45,bright,21,'center',serif)
  ctx.restore()
  rule(ctx,330,404,38);rule(ctx,556,630,38)
  diamond(ctx,321,38,3,gold,true);diamond(ctx,639,38,3,gold,true)
  const marks=['已探索 '+known.length+' / '+rooms.length,'钟鸣 '+(p.bells||0)+' / '+bells.length,
    '抄本 '+(p.archive?'已得':'未得'),'标记 '+(p.pins||[]).length]
  text(ctx,marks.join('　·　'),480,70,dim,12,'center')
}
function node(ctx,id,o){
  const [x,y]=spots[id],current=o.current,sel=o.selected
  if(sel){
    bloom(ctx,x,y,38,'#f2d492',.2)
    ctx.strokeStyle=bright;ctx.lineWidth=1.4
    ctx.beginPath();ctx.arc(x,y,21,0,TAU);ctx.stroke()
    ctx.setLineDash([4,7]);ctx.beginPath();ctx.arc(x,y,26,0,TAU);ctx.stroke();ctx.setLineDash([])
  }
  if(current){
    ctx.strokeStyle=teal;ctx.lineWidth=1.3
    ctx.beginPath();ctx.arc(x,y,16,0,TAU);ctx.stroke()
  }
  if(o.pin){
    ctx.strokeStyle=ctx.fillStyle=amber;ctx.lineWidth=1.1
    ctx.beginPath();ctx.moveTo(x+11,y-7);ctx.lineTo(x+11,y-27);ctx.lineTo(x+22,y-23);ctx.lineTo(x+11,y-19)
    ctx.stroke();ctx.fill()
  }
  diamond(ctx,x,y,12.5,sel?bright:current?teal:gold,current?'#0b3a37':'#061321')
  text(ctx,id,x,y+3.6,current?teal:sel?bright:gold,10.5,'center')
  const name=rooms[id]||'',lit=o.lamps.includes(id)
  text(ctx,name,x,y+27,sel?'#ffeec9':'#cbd8e4',11,'center')
  if(shrine(id))diamond(ctx,x-ctx.measureText(name).width/2-9,y+23,3.6,lit?teal:'#8d8571',lit?teal:null)
}
function legend(ctx){
  const items=[
    ['已探索',c=>diamond(c,0,0,4.5,gold,'#061321')],
    ['选中',c=>{c.strokeStyle=bright;c.beginPath();c.arc(0,0,5.5,0,TAU);c.stroke()}],
    ['当前所在',c=>{c.strokeStyle=teal;c.beginPath();c.arc(0,0,5.5,0,TAU);c.stroke();diamond(c,0,0,2.8,teal,teal)}],
    ['已标记',c=>{c.fillStyle=amber;c.fillRect(-.5,-7,1,8);c.beginPath();c.moveTo(0,-7);c.lineTo(6,-4.5);c.lineTo(0,-2);c.closePath();c.fill()}],
    ['捷径',c=>{c.strokeStyle='#8bfbe2c4';c.setLineDash([3,3]);c.beginPath();c.moveTo(-7,0);c.lineTo(7,0);c.stroke()}]
  ]
  let x=52
  for(const [label,glyph] of items){
    ctx.save();ctx.translate(x,414);ctx.lineWidth=1.1;glyph(ctx);ctx.restore()
    x+=14
    text(ctx,label,x,418,dim,10.5)
    x+=ctx.measureText(label).width+27
  }
}
function chart(ctx,known,p,pins,w,sel){
  panel(ctx,34,84,532,352,'区 域 全 图')
  const drawn=new Set()
  for(const a of known)for(const g of gates(a,p)){
    const b=+g.to                                   // 'lever' is a winch in this room, never a room
    const key=Math.min(a,b)+':'+Math.max(a,b)
    if(!known.includes(b)||drawn.has(key))continue
    drawn.add(key)
    const [ax,ay]=spots[a],[bx,by]=spots[b],quick=QUICK.has(key)
    ctx.save()
    ctx.strokeStyle=quick?'#8bfbe2c4':'#bfb08a8c'
    ctx.lineWidth=quick?1.2:1
    if(quick)ctx.setLineDash([5,5])
    ctx.beginPath();ctx.moveTo(ax,ay)
    // 同行长边绕开中间节点，弧线向下鼓。
    if(Math.abs(ay-by)<10&&Math.abs(ax-bx)>100)ctx.bezierCurveTo(ax,ay+56,bx,by+56,bx,by)
    else ctx.lineTo(bx,by)
    ctx.stroke();ctx.restore()
  }
  for(const id of known)node(ctx,id,{selected:id===sel,current:id===w.room,
    pin:pins.includes(String(id)),lamps:p.lamps})
  legend(ctx)
}
function detail(ctx,id,known,p,w,pins){
  panel(ctx,584,84,342,352,'房 间 详 情')
  if(id===undefined)return
  const pinned=pins.includes(String(id)),lit=p.lamps.includes(id)
  text(ctx,rooms[id],602,142,bright,19,'left',serif)
  diamond(ctx,900,136,10,gold,null)
  text(ctx,id,900,139.6,gold,10.5,'center')
  let y=wrap(ctx,lore[id],602,168,298,12,'#b7c7d6',19)
  rule(ctx,602,908,Math.max(y+8,216))
  y=Math.max(y+8,216)+24
  const row=(k,v,c)=>{text(ctx,k,602,y,dim,11.5);text(ctx,v,908,y,c,11.5,'right');y+=20}
  if(id===w.room)row('位置','当前所在',teal)
  row('标记',pinned?'已标记 · P 取消':'未标记 · P 标记',pinned?amber:dim)
  if(shrine(id))row('魂灯',lit?'已点亮':'未点亮',lit?teal:dim)
  if(id===bellsHome)row('沉钟',(p.bells||0)+' / '+bells.length+' 钟齐鸣',(p.bells||0)>bells.length-1?teal:gold)
  if(id===lecternHome)row('抄本',p.archive?'回声抄本 · 捷径已开':'回声抄本 · 未取',p.archive?teal:dim)
  rule(ctx,602,908,y+2);y+=24
  text(ctx,'出 口',602,y,gold,11.5,'left',serif);y+=20
  const exits=gates(id,p).map(g=>{
    const def=gateDefs(id).find(d=>d.x===g.x&&d.to===g.to)
    if(g.to==='lever')return [side(g),g.label,def?.set&&p[def.set]?teal:rust]
    const to=+g.to
    if(known.includes(to))return [side(g),'→ '+rooms[to],'#c6d4e0']
    return g.lock?[side(g),g.lock,rust]:[side(g),'未探索',dim]
  })
  for(const [d,s,c] of exits.slice(0,4)){text(ctx,d,602,y,gold,11.5);text(ctx,s,634,y,c,11.5);y+=19}
  if(!exits.length)text(ctx,'无',602,y,dim,11.5)
}
function footer(ctx,known,p){
  const locks=[...new Set(known.flatMap(id=>gates(id,p).filter(g=>g.lock).map(g=>g.lock)))]
  text(ctx,'未解之锁',48,468,gold,11.5,'left',serif)
  text(ctx,locks.length?locks.slice(0,3).join('　'):'无 · 前路已开',106,468,locks.length?rust:teal,11.5)
  const keys=[['← →','切换房间'],['P','标记房间'],['Tab','收起地图']],gap=14
  ctx.font='500 12px '+body
  let x=480-keys.reduce((s,[k,v])=>s+ctx.measureText(k).width+7+ctx.measureText(v).width+gap,0)/2
  for(const [k,v] of keys){
    text(ctx,k,x,502,gold,12);x+=ctx.measureText(k).width+7
    text(ctx,v,x,502,dim,12);x+=ctx.measureText(v).width+gap
  }
}
export function drawAtlas(ctx,w,selection,art){
  const p=w.progress,known=[...(p.visited||[])].sort((a,b)=>a-b),pins=p.pins||[]
  const id=known.includes(selection)?selection:known[0]
  ctx.save()
  ctx.textBaseline='alphabetic'
  if(art)drawPlate(ctx,{...w,tick:0,hero:{...w.hero,x:480}},art,true,true)
  const veil=ctx.createLinearGradient(0,0,0,540)
  veil.addColorStop(0,'#020712ea');veil.addColorStop(.55,'#031120ee');veil.addColorStop(1,'#020712f5')
  ctx.fillStyle=veil;ctx.fillRect(0,0,960,540)
  header(ctx,p,known)
  chart(ctx,known,p,pins,w,id)
  detail(ctx,id,known,p,w,pins)
  footer(ctx,known,p)
  ctx.restore()
}

// Pause wardrobe: the whole loadout on one page. Slots, item pools and presets are read from the
// data tables, so the editor never hardcodes a slot, an item or a preset.
import {resolveBuild,family} from '../sim/build.mjs'

const gold='#ebd5a2',bright='#fff3d6',teal='#8bfbe2',amber='#ffcf8a',dim='#94a8bc',rust='#e0a87e'
const serif='Georgia,"Songti SC","STSong",serif'
const body='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
const WIDTH=960,HEIGHT=540,PANEL_Y=92,PANEL_H=378

const slotsOf=c=>Object.keys(c.build.slots)
const surfacesOf=c=>Object.keys(c.build.surfaces)
const presetsOf=c=>Object.keys(c.build.presets||{})
export function itemPool(c,slot){
  const own=family(slot)
  return Object.keys(c.build.items).filter(id=>c.build.items[id][0]===own)
}
// Index 0 is always the bare slot, so cycling can always reach "unequipped".
const cyclePool=(c,slot)=>[null,...itemPool(c,slot)]

function cleanGear(c,gear){
  const out={}
  for(const [slot,id] of Object.entries(gear||{})){
    const item=id&&c.build.items[id]
    if(item&&c.build.slots[slot]&&item[0]===family(slot))out[slot]=id
  }
  return out
}
function safeBuild(c,gear,surface){
  try{return resolveBuild(c,cleanGear(c,gear),surface)}catch{return null}
}
const num=v=>Number.isFinite(v)?v:null
const fixed=(v,d)=>num(v)===null?'—':v.toFixed(d)
const brief=(c,item)=>{
  const mods=Object.entries(item[3])
  if(!mods.length)return '无加成'
  const [key,value]=mods[0],unit=key==='capacity'?'kg':'%'
  return (c.build.stats[key]??key)+(value>0?'+':'')+value+unit+(mods.length>1?' 等':'')
}

export function openWardrobe(c,w){
  const surfaces=surfacesOf(c),at=w?.build?.surface
  const s={gear:cleanGear(c,w?.build?.gear),surface:surfaces.includes(at)?at:surfaces[0],
    index:0,preset:null,applied:null,preview:null}
  if(w?.build)s.applied={...w.build,gear:cleanGear(c,w.build.gear)}
  s.preview=safeBuild(c,s.gear,s.surface)
  return s
}

export function wardrobeChanged(s,c){
  const was=s.applied?.gear||{},slots=new Set([...Object.keys(was),...Object.keys(s.gear)])
  let count=0
  for(const slot of slots)if((was[slot]??null)!==(s.gear[slot]??null))count++
  return count
}

export function editWardrobe(s,code,c){
  if(!s||typeof code!=='string')return s
  const slots=slotsOf(c),at=Math.min(Math.max(s.index??0,0),Math.max(slots.length-1,0))
  if(code==='ArrowUp'||code==='ArrowDown'){
    if(slots.length)s.index=(at+(code==='ArrowDown'?1:-1)+slots.length)%slots.length
  }else if(code==='ArrowLeft'||code==='ArrowRight'){
    const slot=slots[at]
    if(slot){
      const pool=cyclePool(c,slot),from=Math.max(0,pool.indexOf(s.gear[slot]??null))
      const next=(from+(code==='ArrowRight'?1:-1)+pool.length)%pool.length
      if(pool[next])s.gear[slot]=pool[next]
      else delete s.gear[slot]
    }
  }else if(code==='Delete'||code==='Backspace'){
    if(slots[at])delete s.gear[slots[at]]
  }else if(/^Digit[1-9]$/.test(code)){
    const names=presetsOf(c),name=names[+code.slice(5)-1]
    if(name){s.gear=cleanGear(c,c.build.presets[name]);s.preset=name}
  }else return s
  s.preview=safeBuild(c,s.gear,s.surface)
  return s
}

export function commitWardrobe(s,c){
  const surfaces=surfacesOf(c)
  return resolveBuild(c,cleanGear(c,s.gear),surfaces.includes(s.surface)?s.surface:surfaces[0])
}

function text(ctx,str,x,y,color,size=12,align='left',font=body){
  ctx.fillStyle=color;ctx.font='500 '+size+'px '+font
  ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillText(String(str),x,y)
}
const tw=(ctx,str,size=12,font=body)=>{
  ctx.font='500 '+size+'px '+font
  return ctx.measureText(String(str)).width
}
function rule(ctx,a,b,y,color='#bfb08a55'){
  ctx.strokeStyle=color;ctx.lineWidth=1
  ctx.beginPath();ctx.moveTo(a,y+.5);ctx.lineTo(b,y+.5);ctx.stroke()
}
function diamond(ctx,x,y,r,stroke,fill){
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}
}
function panel(ctx,x,y,w,h,cap){
  ctx.fillStyle='#040f1ce9';ctx.fillRect(x,y,w,h)
  ctx.strokeStyle='#bfb08a99';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1)
  ctx.strokeStyle='#bfb08a2b';ctx.strokeRect(x+4.5,y+4.5,w-9,h-9)
  for(const [cx,cy] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]])diamond(ctx,cx,cy,4.2,gold,'#061321')
  text(ctx,cap,x+16,y+23,gold,11.5,'left',serif)
}
function veil(ctx){
  let fill='#031120f2'
  if(typeof ctx.createLinearGradient==='function'){
    const g=ctx.createLinearGradient(0,0,0,HEIGHT)
    g.addColorStop(0,'#020712ea');g.addColorStop(.55,'#031120ee');g.addColorStop(1,'#020712f5')
    fill=g
  }
  ctx.fillStyle=fill;ctx.fillRect(0,0,WIDTH,HEIGHT)
}
function header(ctx,s,c,preview){
  ctx.save();ctx.shadowColor='#000';ctx.shadowBlur=9
  text(ctx,'配 装 间',480,46,bright,21,'center',serif)
  ctx.restore()
  rule(ctx,336,420,39);rule(ctx,540,624,39)
  diamond(ctx,327,39,3,gold,true);diamond(ctx,633,39,3,gold,true)
  const changed=wardrobeChanged(s,c),surface=c.build.surfaces[s.surface]?.[0]??s.surface
  const marks=['重量 '+fixed(preview?.weight,1)+' / '+fixed(preview?.capacity,1)+' kg','表面 '+surface,
    '预设 '+(s.preset??'自定义'),changed?changed+' 处未应用':'与当前装束一致']
  if(c.economy)marks.push(c.economy.currency+' '+(s.bag?.currency??0))
  text(ctx,marks.join('　·　'),480,70,changed?amber:dim,12,'center')
}
function slotPanel(ctx,s,c,slots,index){
  panel(ctx,34,PANEL_Y,292,PANEL_H,'装 备 槽 位')
  const first=146,last=456,lead=slots.length>1?Math.min(24,(last-first)/(slots.length-1)):0
  slots.forEach((slot,i)=>{
    const y=first+i*lead,on=i===index,id=s.gear[slot],item=id&&c.build.items[id]
    if(on){
      ctx.fillStyle='#0d2440';ctx.fillRect(44,y-15,272,20)
      ctx.fillStyle=gold;ctx.fillRect(44,y-15,2,20)
    }
    text(ctx,c.build.slots[slot],50,y,on?bright:'#cbd8e4',11.5)
    text(ctx,item?item[1]:'—',306,y,item?(on?gold:'#a9bccd'):'#5d6f84',11.5,'right')
  })
}
function detailPanel(ctx,s,c,slots,index){
  panel(ctx,340,PANEL_Y,300,PANEL_H,'选 中 槽 位')
  const slot=slots[index]
  if(!slot){text(ctx,'数据中没有槽位',356,146,dim,12);return}
  const id=s.gear[slot]??null,item=id?c.build.items[id]:null,pool=cyclePool(c,slot)
  const at=Math.max(0,pool.indexOf(id))
  const twin=slots.filter(x=>family(x)===family(slot)).length>1?'同类槽位共用　':''
  text(ctx,c.build.slots[slot],356,146,gold,13,'left',serif)
  text(ctx,twin+(at+1)+' / '+pool.length,624,146,dim,11,'right')
  text(ctx,item?item[1]:'未 装 备',356,174,item?bright:'#5d6f84',19,'left',serif)
  text(ctx,'重量 '+fixed(item?item[2]:0,1)+' kg',356,196,dim,11.5)
  const mods=item?Object.entries(item[3]).slice(0,4):[]
  mods.forEach(([key,value],i)=>{
    const y=220+i*19
    text(ctx,c.build.stats[key]??key,356,y,'#cbd8e4',11.5)
    text(ctx,(value>0?'+':'')+value+' '+(key==='capacity'?'kg':'%'),624,y,value>0?teal:rust,11.5,'right')
  })
  if(!mods.length)text(ctx,'无加成',356,220,'#5d6f84',11.5)
  const split=220+Math.max(mods.length,1)*19+2
  rule(ctx,356,624,split)
  text(ctx,'同 类 可 选',356,split+22,gold,11.5,'left',serif)
  text(ctx,'←　→',624,split+22,dim,11,'right')
  pool.slice(0,6).forEach((candidate,i)=>{
    const y=split+44+i*22,on=candidate===id,entry=candidate&&c.build.items[candidate]
    text(ctx,on?'→':'·',356,y,on?gold:'#4a5c70',11.5)
    text(ctx,entry?entry[1]:'卸下',372,y,on?bright:candidate?'#a9bccd':'#7d8fa2',12)
    if(!entry){text(ctx,'—',500,y,'#4a5c70',10.5,'right');return}
    text(ctx,fixed(entry[2],1)+' kg',500,y,dim,10.5,'right')
    text(ctx,brief(c,entry),624,y,'#9fb2c4',10.5,'right')
  })
  text(ctx,'← → 切换　·　Del 卸下',490,452,dim,10.5,'center')
}
function statRows(c,s){
  const rows=[
    {label:'重量',unit:'kg',digits:1,good:-1,value:b=>b.weight},
    {label:'负重上限',unit:'kg',digits:1,good:1,value:b=>b.capacity},
    {label:'负荷',unit:'%',digits:0,good:-1,value:b=>b.weight/b.capacity*100},
    {label:'惯性',unit:'×',digits:2,good:-1,value:b=>b.inertia},
    {label:'极速',unit:'px/s',digits:0,good:1,value:b=>b.speed},
    {label:'起步',unit:'px/s²',digits:0,good:1,value:b=>b.drive},
    {label:'制动',unit:'px/s²',digits:0,good:1,value:b=>b.brake},
    {label:'转向',unit:'px/s²',digits:0,good:1,value:b=>b.turn},
    {label:'空中控制',unit:'px/s²',digits:0,good:1,value:b=>b.air},
    {label:'空气阻力',unit:'px/s²',digits:0,good:-1,value:b=>b.drag}
  ]
  for(const key of surfacesOf(c))rows.push({label:c.build.surfaces[key][0]+'抓地',unit:'%',digits:0,
    good:1,surface:key,current:key===s.surface,value:b=>b.grip})
  return rows
}
function pair(row,c,s,preview){
  if(row.surface)return [num(safeBuild(c,s.applied?.gear,row.surface)?.grip*100),
    num(safeBuild(c,s.gear,row.surface)?.grip*100)]
  return [num(s.applied?row.value(s.applied):null),num(preview?row.value(preview):null)]
}
function statPanel(ctx,s,c,preview){
  panel(ctx,654,PANEL_Y,272,PANEL_H,'全 身 属 性')
  text(ctx,'现在',796,138,dim,10,'right')
  text(ctx,'预览',866,138,dim,10,'right')
  text(ctx,'增减',910,138,dim,10,'right')
  const rows=statRows(c,s),first=158,floor=404
  const lead=rows.length>1?Math.min(21,(floor-first)/(rows.length-1)):21
  rows.forEach((row,i)=>{
    const y=first+i*lead,[before,after]=pair(row,c,s,preview)
    const delta=before!==null&&after!==null?after-before:null
    const moved=delta!==null&&Math.abs(delta)>=Math.pow(10,-row.digits)/2
    const label=row.label+(row.current?' ●':'')
    text(ctx,label,670,y,row.current?bright:'#cbd8e4',11.5)
    text(ctx,row.unit,670+tw(ctx,label,11.5)+5,y,'#7d8fa2',10)
    text(ctx,fixed(before,row.digits),796,y,moved?'#8fa2b4':dim,11.5,'right')
    text(ctx,'→',804,y,'#6d8095',11)
    text(ctx,fixed(after,row.digits),866,y,moved?bright:'#cbd8e4',11.5,'right')
    if(moved)text(ctx,(delta>0?'+':'')+delta.toFixed(row.digits),910,y,
      delta*row.good>0?teal:rust,11.5,'right')
  })
  rule(ctx,670,910,414)
  const load=preview?num(preview.weight/preview.capacity):null
  const frac=load===null?0:Math.min(Math.max(load,0),1.6)/1.6
  ctx.fillStyle='#0a1a2c';ctx.fillRect(670,424,240,6)
  ctx.fillStyle=load!==null&&load>1?rust:gold;ctx.fillRect(670,424,240*frac,6)
  ctx.fillStyle='#8fa2b4';ctx.fillRect(819.5,421,1,12)
  text(ctx,'负荷 '+(load===null?'—':Math.round(load*100)+'%'),670,446,dim,10.5)
  text(ctx,'超载 160%',910,446,dim,10.5,'right')
  text(ctx,'青=有利　赭=不利',670,462,'#7d8fa2',10)
}
function presetLine(ctx,s,c,y){
  const segs=[]
  presetsOf(c).forEach((name,i)=>{
    if(i)segs.push(['　','#4a5c70'])
    segs.push([(i+1)+' ',gold],[name,s.preset===name?teal:'#cbd8e4'])
  })
  if(!segs.length)return
  let x=912-segs.reduce((sum,[str])=>sum+tw(ctx,str,11.5),0)
  for(const [str,color] of segs){text(ctx,str,x,y,color,11.5);x+=tw(ctx,str,11.5)}
}
function footer(ctx,s,c){
  const keys=[['↑ ↓','选择槽位'],['← →','更换 / 卸下'],['Del','卸下'],
    ['1 2 3','套用预设'],['Enter','应用'],['Esc','取消']]
  const width=keys.reduce((sum,[k,v])=>sum+tw(ctx,k,12)+7+tw(ctx,v,12)+18,0)-18
  let x=480-width/2
  for(const [k,v] of keys){
    text(ctx,k,x,500,gold,12);x+=tw(ctx,k,12)+7
    text(ctx,v,x,500,dim,12);x+=tw(ctx,v,12)+18
  }
  const changed=wardrobeChanged(s,c)
  text(ctx,changed?changed+' 处未应用':'与当前装束一致',48,522,changed?amber:dim,11.5)
  presetLine(ctx,s,c,522)
}

export function drawWardrobe(ctx,s,c){
  if(!ctx||!s||!c?.build)return
  const slots=slotsOf(c),index=Math.min(Math.max(s.index??0,0),Math.max(slots.length-1,0))
  const preview=s.preview||safeBuild(c,s.gear,s.surface)
  ctx.save()
  veil(ctx)
  header(ctx,s,c,preview)
  slotPanel(ctx,s,c,slots,index)
  detailPanel(ctx,s,c,slots,index)
  statPanel(ctx,s,c,preview)
  footer(ctx,s,c)
  ctx.restore()
}

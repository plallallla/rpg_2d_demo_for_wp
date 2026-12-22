// 猎人手札 · 界面层：进度模拟 → 路线图 → 房间图鉴 → 敌人动作研究。
// 所有数值来自 field-data.mjs；平面图复用 drawPlate/drawTerrain，演示复用 paintGame + effects。
import {loadArt,drawPlate} from './art.mjs'
import {drawScenery} from './scenery.mjs'
import {drawTerrain} from './terrain.mjs'
import {paintGame} from './presentation.mjs'
import {effects} from './feedback.mjs'
import {platforms,gates,rooms,names,enemies} from './route.mjs'
import * as F from './field-data.mjs'

const NS='http://www.w3.org/2000/svg'
const $=s=>document.querySelector(s)
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n}
const svgEl=(tag,attrs={})=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n}
const GOLD='#e3c479',BRIGHT='#fff3d6',TEAL='#74e6d1',RUST='#e2906f',DIM='#9dafc3',INK='#e9eef6',VIOLET='#bda0ea'
const FONT='"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
const TAG_LABEL=Object.fromEntries(F.TAGS.map(t=>[t.id,t.label]))
const RESULT_LABEL={running:'录像结束',cleared:'敌人已倒',won:'胜利（终战）',lost:'猎人阵亡',empty:'无录像'}
const KIND_TEXT={trophy:v=>'击败 '+v,winch:v=>'启动绞盘（'+v+'）',shortcut:v=>'开启捷径（'+v+'）',
  bell:v=>'按序敲钟（自 '+v+' 起）',codex:v=>'取回（'+v+'）'}
const BITS=[[1,'跳跃'],[2,'冲刺'],[4,'轻击'],[8,'蓄力'],[16,'枪反'],[128,'交互'],[256,'换武器']]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')

const state={p:F.freshProgress(),filter:'all',from:0,to:5,foe:'hound',script:'parry',madness:0,config:null,art:null,jump:null}
const demo={rec:null,an:null,world:null,cursor:0,playing:false,speed:1,acc:0,last:0,dirty:false,frameOfTick:null}
let walker=null

function text(ctx,str,x,y,o={}){
  const {size=13,color=DIM,align='left',weight=500,stroke=false}=o
  ctx.font=weight+' '+size+'px '+FONT
  ctx.textAlign=align
  ctx.textBaseline='alphabetic'
  if(stroke){ctx.lineJoin='round';ctx.lineWidth=3.5;ctx.strokeStyle='#04101bd9';ctx.strokeText(str,x,y)}
  ctx.fillStyle=color
  ctx.fillText(str,x,y)
}

// ── 进度模拟器 ───────────────────────────────────
// 通关记录也是门禁（22 → 23 要两位区域 Boss 的命），所以 Boss 房单独给一排「已败」芯片，
// 与 FLAG_SPEC 的进度位芯片同一行渲染，但读写的是 progress.cleared 而不是布尔位。
const bossRooms=rooms.flatMap((_,i)=>F.BOSS_ROOMS.includes(i)?[i]:[])
function buildProgress(){
  $('#flags').replaceChildren(
    ...F.FLAG_SPEC.filter(s=>s.flag!=='bells').map(s=>{
      const b=el('button','chip')
      b.type='button'
      b.dataset.flag=s.flag
      b.append(el('span','mark','◆ '),document.createTextNode(s.label))
      b.onclick=()=>{state.p=F.cloneProgress(state.p);state.p[s.flag]=!state.p[s.flag];renderAll()}
      return b
    }),
    ...bossRooms.map(id=>{
      const b=el('button','chip boss')
      b.type='button'
      b.dataset.room=String(id)
      b.append(el('span','mark','✕ '),document.createTextNode('已败 '+names[enemies[id]]))
      b.onclick=()=>{
        state.p=F.cloneProgress(state.p)
        state.p.cleared=state.p.cleared.includes(id)?state.p.cleared.filter(x=>x!==id):[...state.p.cleared,id]
        renderAll()
      }
      return b
    }))
  $('#bells').replaceChildren(...[0,1,2,3].map(n=>{
    const b=el('button',null,n+' 钟')
    b.type='button'
    b.dataset.n=n
    b.onclick=()=>{state.p=F.cloneProgress(state.p);state.p.bells=n;renderAll()}
    return b
  }))
}
function renderProgress(){
  for(const b of document.querySelectorAll('#flags .chip'))
    b.setAttribute('aria-pressed',String(b.dataset.room!==undefined
      ?state.p.cleared.includes(Number(b.dataset.room)):!!state.p[b.dataset.flag]))
  for(const b of $('#bells').children)
    b.setAttribute('aria-pressed',String(Number(b.dataset.n)===state.p.bells))
  const now=F.reachable(state.p),soon=F.reachable(F.project(state.p))
  $('#reachNow').textContent=now.rooms.map(id=>rooms[id]).join(' · ')||'—'
  const extra=soon.rooms.filter(id=>!now.rooms.includes(id))
  $('#reachSoon').textContent=extra.length?extra.map(id=>rooms[id]).join(' · '):'与当前相同'
  const locks=[...new Set(now.blocked.map(b=>b.lock).filter(Boolean))]
  const lockEl=$('#locksNow')
  lockEl.textContent=locks.length?locks.join('　'):'无 · 前路已开'
  lockEl.className=locks.length?'rust':''
}

// ── 路线图 ───────────────────────────────────────
function liveEdges(){
  const map=new Map()
  for(const e of F.edges(state.p)){
    if(!Number.isInteger(e.to))continue
    const list=map.get(e.from+'>'+e.to)||[]
    list.push(e)
    map.set(e.from+'>'+e.to,list)
  }
  return map
}
function renderMap(){
  stopWalk()
  const box=$('#map'),lay=F.layout(),topo=F.topology()
  const now=F.reachable(state.p),soon=F.reachable(F.project(state.p))
  const route=F.path(state.p,state.from,state.to)
  const steps=new Set(route.steps.map(s=>s.from+'>'+s.to))
  const live=liveEdges()
  const spot=Object.fromEntries(lay.nodes.map(n=>[n.id,n]))
  box.style.width=lay.width+'px'
  box.style.height=lay.height+'px'
  box.replaceChildren()
  const svg=svgEl('svg',{viewBox:'0 0 '+lay.width+' '+lay.height,'aria-hidden':'true'})
  const defs=svgEl('defs')
  for(const [id,color] of [['gold',GOLD],['dim','#7d8ea3'],['rust',RUST],['bright',BRIGHT],['violet',VIOLET]]){
    const m=svgEl('marker',{id:'ar-'+id,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'})
    m.append(svgEl('path',{d:'M0 0 L10 5 L0 10 z',fill:color}))
    defs.append(m)
  }
  svg.append(defs)
  const arrow={open:'gold',away:'dim',blocked:'rust',path:'bright',hidden:'violet'}
  const draw=(from,to,cls,label,lock)=>{
    const a=spot[from],b=spot[to]
    if(!a||!b)return
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1
    const pad=Math.min(62,len/2-8)
    const off=7*(from<to?1:-1)
    const nx=-dy/len*off,ny=dx/len*off
    const line=svgEl('line',{
      x1:(a.x+dx/len*pad+nx).toFixed(1),y1:(a.y+dy/len*pad+ny).toFixed(1),
      x2:(b.x-dx/len*pad+nx).toFixed(1),y2:(b.y-dy/len*pad+ny).toFixed(1),
      class:'edge '+cls,'marker-end':'url(#ar-'+(arrow[cls]||'gold')+')'})
    const title=svgEl('title',{})
    title.textContent=rooms[from]+' → '+rooms[to]+' · '+label+(lock?' · '+lock:'')
    line.append(title)
    svg.append(line)
  }
  for(const [key,list] of live)for(const e of list)
    draw(e.from,e.to,steps.has(key)?'path':e.lock?'blocked':now.rooms.includes(e.from)?'open':'away',e.label,e.lock)
  for(const s of route.steps)if(s.hidden)draw(s.from,s.to,'hidden',s.label,s.lock)
  box.append(svg)
  for(const n of lay.nodes){
    const b=el('button','node')
    b.type='button'
    b.style.left=n.x+'px'
    b.style.top=n.y+'px'
    b.classList.add(now.rooms.includes(n.id)?'reach':soon.rooms.includes(n.id)?'soon':'away')
    if(n.id===state.to)b.classList.add('on')
    b.title='设为终点；再点一次设为起点'
    b.append(el('i','dot'),el('b',null,String(n.id)),el('span',null,rooms[n.id]))
    b.onclick=()=>{
      if(state.to===n.id)state.from=n.id
      else state.to=n.id
      $('#fromSel').value=String(state.from)
      $('#toSel').value=String(state.to)
      renderMap();renderPath()
    }
    box.append(b)
  }
}
function stopWalk(){if(walker){clearInterval(walker);walker=null}}
function renderPath(){
  const route=F.path(state.p,state.from,state.to)
  const st=$('#pathState')
  st.textContent=route.steps.length
    ?(route.ok?'这条路现在走得通 · '+(route.steps.length+1)+' 间房':'被挡住：'+route.missing.join('　'))
    :'起点即终点'
  st.className='pathstate'+(route.ok?'':' bad')
  const box=$('#steps')
  const items=[]
  const roomLi=(id,end)=>{const li=el('li');li.append(el('span','room'+(end?' end':''),rooms[id]));return li}
  if(!route.steps.length)items.push(roomLi(route.from,true))
  route.steps.forEach((s,i)=>{
    if(i===0)items.push(roomLi(s.from,false))
    const li=el('li')
    const jump=el('span','jump'+(s.lock?' locked':'')+(s.hidden?' hidden':''))
    jump.append(el('i',null,s.label))
    jump.append(el('span',null,s.lock||F.KIND_LABEL[s.kind]))
    li.append(jump)
    items.push(li,roomLi(s.to,i===route.steps.length-1))
  })
  box.replaceChildren(...items)
}
function walkPath(){
  stopWalk()
  const route=F.path(state.p,state.from,state.to)
  if(!route.steps.length)return
  const nodes=[...$('#map').querySelectorAll('.node')]
  let i=-1
  walker=setInterval(()=>{
    i++
    if(i>=route.steps.length){stopWalk();$('#pathState').textContent='走完：'+rooms[state.to];return}
    const s=route.steps[i]
    nodes.forEach(n=>n.classList.toggle('on',Number(n.querySelector('b').textContent)===s.to))
    $('#pathState').textContent=rooms[s.from]+' → '+rooms[s.to]+(s.lock?'　被挡：'+s.lock:'')
    $('#pathState').className='pathstate'+(s.lock?' bad':'')
    if(s.lock)stopWalk()
  },reduced.matches?0:420)
}
function renderStages(){
  const box=$('#stages')
  box.replaceChildren(...F.stages(state.p).map(s=>{
    const card=el('div','stage'+(s.done?' done':''))
    const top=el('div','top')
    top.append(el('b',null,s.label),el('span','mark',s.done?'已得':'未得'))
    card.append(top)
    const where=s.room===null?'地点未知':s.room+' '+s.roomName
    const how=s.via?(KIND_TEXT[s.kind]?KIND_TEXT[s.kind](s.via):s.via):''
    card.append(el('p',null,'来源：'+where+(how?' · '+how:'')+(s.reachable?'':'（现在过不去）')))
    if(s.locks.length)card.append(el('p','lock','路上还差：'+s.locks.join('　')))
    const ul=el('ul')
    for(const o of s.opens){
      const li=el('li')
      li.append(el('span',null,o.room+' '+rooms[o.room]+' · '+o.label))
      li.append(el('b',null,o.hiddenBy?'尚未出现':o.locked.length?o.locked.join('＋'):'已开'))
      ul.append(li)
    }
    card.append(ul)
    return card
  }))
}

// ── 房间图鉴 ─────────────────────────────────────
function buildFilters(){
  $('#filters').replaceChildren(...F.TAGS.map(t=>{
    const b=el('button','chip',t.label)
    b.type='button'
    b.dataset.tag=t.id
    b.onclick=()=>{state.filter=t.id;renderFilters();renderCards()}
    return b
  }))
}
function renderFilters(){
  for(const b of document.querySelectorAll('#filters .chip'))
    b.setAttribute('aria-pressed',String(b.dataset.tag===state.filter))
}
function dl(rows){
  const list=el('dl')
  for(const [k,make] of rows){
    if(!make)continue
    list.append(el('dt',null,k))
    const dd=el('dd')
    const v=make()
    if(v!==null&&v!==undefined)dd.append(...(Array.isArray(v)?v:[v]))
    list.append(dd)
  }
  return list
}
const span=(cls,txt)=>el('span',cls,txt)
function levelTable(lv){
  if(!lv)return el('p','hint','无平台数据')
  const wrap=el('div')
  const table=el('table','data')
  const head=el('thead'),hr=el('tr')
  for(const h of ['层','离地','台面宽','所需跳跃','锚点'])hr.append(el('th',null,h))
  head.append(hr)
  const body=el('tbody')
  for(const l of lv.layers){
    const tr=el('tr')
    const td0=el('td',null,(l.tier===0?'地面':'第 '+l.tier+' 层')+' · y'+l.y)
    tr.append(td0)
    tr.append(el('td','n',l.height?l.height+' px':'0'))
    tr.append(el('td','n',l.width?Math.round(l.width)+' px':'—'))
    const climb=el('td',null,l.climb||'—')
    if(l.climb==='二段跳')climb.className='win'
    tr.append(climb)
    tr.append(el('td',null,l.marks.map(m=>m.label).join('、')||'—'))
    body.append(tr)
  }
  table.append(head,body)
  wrap.append(table)
  if(lv.doubleJump)wrap.append(el('p','hint','最高一层超出单跳高度：需要翼印（二段跳）。'))
  return wrap
}
function card(c){
  const root=el('article','card')
  const cv=document.createElement('canvas')
  cv.id='plate'+c.id
  cv.width=640
  cv.height=360
  cv.setAttribute('role','img')
  cv.setAttribute('aria-label',c.name+' 平面图')
  root.append(cv)
  const body=el('div','body')
  const title=el('div','title')
  title.append(el('span','idx','房间 '+c.id),el('h3',null,c.name))
  title.append(span('state '+(c.reachable?'reach':c.projected?'soon':'away'),
    c.reachable?'可达':c.projected?'机关后可达':'尚未可达'))
  body.append(title)
  const tags=el('div','tags')
  // 区域 · 房型：24 间房分四区，卡片靠这两个字段区分战斗 / 平台 / 解谜 / 奖励 / 存档 / Boss。
  tags.append(span('tag',c.regionName+' · '+c.typeName))
  if(c.enemy)tags.append(span('tag enemy',c.enemy.name+(c.enemy.cleared?' · 已清':'')))
  for(const t of c.tags)tags.append(span('tag',TAG_LABEL[t]))
  body.append(tags)
  body.append(el('p','lore',c.lore))
  const goal=el('p','goal')
  goal.append(el('b',null,'目标'),document.createTextNode(c.goal))
  body.append(goal)
  body.append(dl([
    ['敌人',()=>c.enemy?span(null,c.enemy.name+(c.enemy.cleared?'（已清）':'')):span('hint','无')],
    ['出口',()=>c.gates.length?c.gates.map(g=>{
      const row=el('div')
      row.append(document.createTextNode(g.side+' · '+g.label+(g.to==='lever'?'':' → '+rooms[g.to])+'　'))
      row.append(g.lock?span('lock',g.lock):span('ok','已开'))
      return row
    }):span('hint','无')],
    ['魂灯',()=>c.lamp?span(c.lamp.lit?'ok':'lock',c.lamp.lit?'已点亮':'未点亮'):null],
    ['沉钟',()=>c.bells.length?c.bells.map(b=>span(b.done?'ok':'',b.label+(b.done?' ✓':''))):null],
    ['抄本',()=>c.codex?span(c.codex.done?'ok':'lock',c.codex.done?'已取回':'未取回'):null],
    ['到达',()=>c.reachable?span(null,'从起点 '+c.hop+' 步'):span('lock','不可达')]
  ]))
  body.append(levelTable(c.levels))
  root.append(body)
  return root
}
function renderCards(){
  const cards=F.roomCards(state.p,state.jump)
  const shown=cards.filter(c=>state.filter==='all'||c.tags.includes(state.filter))
  $('#cards').replaceChildren(...shown.map(card))
  for(const c of shown)paintRoom(document.getElementById('plate'+c.id),c.id)
}
function paintRoom(cv,id){
  if(!cv)return
  const ctx=cv.getContext('2d')
  ctx.setTransform(cv.width/960,0,0,cv.height/540,0,0)
  ctx.clearRect(0,0,960,540)
  const view={room:id,tick:0,hero:{x:235,y:450,vx:0,vy:0,facing:1,grounded:false},progress:state.p,knight:null}
  if(!drawPlate(ctx,view,state.art,true,true))drawScenery(ctx,view)
  drawTerrain(ctx,view,platforms(id),gates(id,state.p),state.art)
  const veil=ctx.createLinearGradient(0,0,0,96)
  veil.addColorStop(0,'#020712d6')
  veil.addColorStop(1,'#02071200')
  ctx.fillStyle=veil
  ctx.fillRect(0,0,960,96)
  text(ctx,rooms[id],20,58,{size:26,color:BRIGHT,weight:600,stroke:true})
  text(ctx,'平台 '+platforms(id).length+' · 出口 '+gates(id,state.p).length,20,80,{size:12.5,color:DIM})
}

// ── 敌人动作研究 ─────────────────────────────────
function buildFoeTabs(){
  $('#foeTabs').replaceChildren(...F.FOES.map(type=>{
    const b=el('button',null,names[type]+' · '+rooms[F.enemyRoom(type)])
    b.type='button'
    b.dataset.type=type
    b.setAttribute('role','tab')
    b.onclick=()=>{state.foe=type;renderFoeTabs();loadDemo()}
    return b
  }))
}
function renderFoeTabs(){
  for(const b of document.querySelectorAll('#foeTabs button'))
    b.setAttribute('aria-selected',String(b.dataset.type===state.foe))
}
const stageLabel=m=>F.VEIL_STAGES.filter(s=>s.madness<=m).at(-1)||F.VEIL_STAGES[0]
function buildScriptSelect(){
  $('#script').replaceChildren(...F.SCRIPTS.map(s=>{
    const o=el('option',null,s.label+' — '+s.note)
    o.value=s.id
    return o
  }))
  $('#madness').replaceChildren(...F.VEIL_STAGES.map(s=>{
    const o=el('option',null,s.label+'（疯狂 '+s.madness+'）'+(s.tier?' · 强化招式已解锁':''))
    o.value=String(s.madness)
    return o
  }))
  $('#madness').value=String(state.madness)
}
function worldAt(n){return F.replayFight(state.config,demo.rec,n+1)}
function stepLive(){
  if(!demo.rec||demo.cursor>=demo.rec.frames.length-1)return false
  demo.world=F.stepReplay(state.config,demo.rec,demo.world,demo.cursor+1)
  demo.cursor++
  return true
}
function loadDemo(){
  if(!state.config){renderFoeEmpty();return}
  const t0=performance.now()
  // 骑士出招慢、血厚：录长一些才能把沉沦才有的回声刃录进来
  demo.rec=F.recordFight(state.config,{type:state.foe,script:state.script,ticks:state.foe==='boss'?1500:720,madness:state.madness})
  demo.an=F.analyse(demo.rec)
  demo.cursor=0
  demo.acc=0
  demo.world=worldAt(0)
  const last=demo.an.lastTick
  const arr=new Int32Array(last+1).fill(-1)
  demo.rec.frames.forEach((f,i)=>{arr[f.tick]=i})
  for(let t=1;t<arr.length;t++)if(arr[t]<0)arr[t]=arr[t-1]
  demo.frameOfTick=arr
  const scrub=$('#scrub')
  scrub.max=String(Math.max(0,demo.rec.frames.length-1))
  scrub.value='0'
  renderFoeData()
  drawTimeline()
  paintDemo()
  updateReadout()
  $('#finePrint').textContent='录制 '+demo.rec.frames.length+' 帧 · '+(last/60).toFixed(2)+' 秒 · 耗时 '
    +(performance.now()-t0).toFixed(1)+' ms · 结果：'+RESULT_LABEL[demo.rec.result]
    +'（本段为真实模拟，重复录制结果一致）'
}
function renderFoeEmpty(){
  $('#moveTable').replaceChildren()
  $('#lesson').replaceChildren(el('li',null,'缺少 data/demo-v1.json：请与 adventure.html 一样通过本地 HTTP 服务打开本页。'))
  $('#tally').replaceChildren()
  $('#finePrint').textContent='没有战斗配置，敌人研究无法模拟；路线图与图鉴不受影响。'
}
function seek(n){
  if(!demo.rec)return
  const max=demo.rec.frames.length-1
  const next=Math.max(0,Math.min(max,Math.round(n)))
  if(next<demo.cursor)demo.world=worldAt(next)
  else while(demo.cursor<next)stepLive()
  demo.cursor=Math.min(next,demo.cursor)
  demo.acc=0
  $('#scrub').value=String(demo.cursor)
  paintDemo()
  updateReadout()
}
function setPlaying(v){
  demo.playing=!!v&&!!demo.rec
  demo.acc=0
  const b=$('#play')
  b.textContent=demo.playing?'暂停':'播放'
  b.setAttribute('aria-pressed',String(demo.playing))
}
function fitStage(){
  const cv=$('#stage'),w=Math.round(cv.clientWidth*(devicePixelRatio||1))
  if(w>40&&cv.width!==w){cv.width=w;cv.height=Math.round(w*9/16)}
}
function paintDemo(){
  if(!demo.world||!demo.rec)return
  fitStage()
  const cv=$('#stage'),ctx=cv.getContext('2d')
  ctx.setTransform(cv.width/960,0,0,cv.height/540,0,0)
  ctx.clearRect(0,0,960,540)
  paintGame(ctx,demo.world,state.art,{hud:false,still:false})
  effects(ctx,demo.world,false)
  overlay(ctx)
}
function overlay(ctx){
  const w=demo.world,f=demo.rec.frames[demo.cursor]||{},e=w.knight,rec=demo.rec
  ctx.save()
  const top=ctx.createLinearGradient(0,0,0,72)
  top.addColorStop(0,'#020712ee')
  top.addColorStop(1,'#02071200')
  ctx.fillStyle=top
  ctx.fillRect(0,0,960,72)
  const bottom=ctx.createLinearGradient(0,452,0,540)
  bottom.addColorStop(0,'#02071200')
  bottom.addColorStop(.42,'#020712e4')
  bottom.addColorStop(1,'#020712fa')
  ctx.fillStyle=bottom
  ctx.fillRect(0,452,960,88)
  const mvName=e?F.moveName(rec.type,e.move):null
  text(ctx,names[rec.type]+(e&&e.phase===2?'　Ⅱ 阶段':''),22,34,{size:21,color:BRIGHT,weight:600})
  if(mvName)text(ctx,'第 '+(e.move+1)+' 招 · '+mvName,22,56,{size:12.5,color:GOLD})
  text(ctx,'帧 '+(demo.cursor+1)+' / '+rec.frames.length+'　·　tick '+(f.tick??0),938,30,
    {size:12.5,color:DIM,align:'right'})
  text(ctx,(rec.madness?stageLabel(rec.madness).label+' · ':'')+(F.SCRIPTS.find(s=>s.id===rec.script)?.label||rec.script),938,54,{size:12.5,color:GOLD,align:'right'})
  const st=e?F.STATE_LABEL[e.state]||e.state:'无'
  text(ctx,e?(e.parryOpen?'金环 · 现在可枪反':e.state==='wind'?'预警 · 等金环':e.state==='act'?'生效 · 让开':e.state==='rec'?'收招 · 可反击':'待机'):'敌人已清',
    480,32,{size:19,color:e?(e.parryOpen?'#ffe9a8':e.state==='act'?'#ff8a67':BRIGHT):TEAL,align:'center',weight:600,stroke:true})
  if(e&&e.state!=='idle')text(ctx,'剩余 '+Math.max(0,f.remain??0)+' 帧',480,54,{size:12.5,color:DIM,align:'center'})
  // 判定框：真实 dangerBox / attackBox
  for(const [b,c] of [[w.dangerBox,'#ff4d29'],[w.attackBox,'#fff184']]){
    if(!b)continue
    ctx.strokeStyle=c
    ctx.lineWidth=1.4
    ctx.strokeRect(b.left,b.top,b.right-b.left,b.bottom-b.top)
  }
  if(e)text(ctx,'判定框：红=敌人攻击　黄=猎人攻击',22,140,{size:11.5,color:'#c7d3e0'})
  // 底栏
  const hp=w.hero.hp,ehp=e?Math.max(0,e.hp):0
  text(ctx,'猎人 '+hp+' / '+state.config.player.maxHp,22,492,{size:13,color:TEAL})
  if(e){
    text(ctx,names[rec.type]+' '+Math.ceil(ehp)+' / '+e.maxHp,22,516,{size:13,color:'#ffb9a6'})
    text(ctx,'弹药 '+f.ammo,230,492,{size:13,color:GOLD})
    text(ctx,'硬直 '+(f.stun||0)+' 帧',230,516,{size:12.5,color:f.stun?'#ffe9a8':DIM})
    text(ctx,'弹幕 '+(f.shots||0),400,492,{size:12.5,color:DIM})
    text(ctx,'起手蓄势 '+Math.round((f.warn||0)*100)+'%',400,516,{size:12.5,color:DIM})
  }
  const input=rec.inputs[demo.cursor]
  if(input)text(ctx,'本帧输入：'+inputText(input),938,492,{size:12.5,color:INK,align:'right'})
  text(ctx,'A/D 移动　空格跳　Shift 冲刺　J 轻击　K 蓄力　Q 枪反',938,516,
    {size:11.5,color:'#7e8fa3',align:'right'})
  ctx.restore()
}
function inputText(i){
  const parts=[]
  if(i.axis>0)parts.push('→')
  if(i.axis<0)parts.push('←')
  for(const [bit,name] of BITS)if(i.pressed&bit)parts.push(name)
  return parts.length?parts.join(' · '):'静止'
}
function updateReadout(){
  const f=demo.rec?.frames[demo.cursor]
  if(!f)return
  $('#frameRead').textContent='帧 '+(demo.cursor+1)+' / '+demo.rec.frames.length+' · tick '+f.tick
  const e=demo.world?.knight
  const cells=[
    ['敌人状态',F.STATE_LABEL[f.state]||f.state,e&&e.parryOpen?'gold':f.state==='act'?'rust':''],
    ['剩余帧',String(f.remain??0),f.parry?'gold':''],
    ['金环',f.parry?'开':'关',f.parry?'gold':''],
    ['阶段',f.phase===2?'Ⅱ 二阶段':'Ⅰ 一阶段',f.phase===2?'rust':''],
    ['敌人 HP',Math.ceil(f.hp)+' / '+(f.maxHp||0),''],
    ['弹药',String(f.ammo),f.ammo>0?'':'rust'],
    ['猎人 HP',String(f.heroHp),f.heroHp<40?'rust':'teal'],
    ['命中停顿',f.stop?f.stop+' 帧':'—','']
  ]
  $('#readout').replaceChildren(...cells.map(([k,v,c])=>{
    const d=el('div')
    d.append(el('span','k',k),el('span','v '+c,v))
    return d
  }))
}
function drawTimeline(){
  const cv=$('#timeline'),an=demo.an
  if(!an)return
  const box=cv.parentElement
  const w=Math.max(360,Math.round(box.clientWidth))
  const dpr=devicePixelRatio||1
  const rows=Math.max(1,an.attacks.length)
  const h=30+rows*26+16
  cv.width=Math.round(w*dpr)
  cv.height=Math.round(h*dpr)
  const ctx=cv.getContext('2d')
  ctx.setTransform(cv.width/w,0,0,cv.height/h,0,0)
  ctx.clearRect(0,0,w,h)
  const t1=Math.max(60,an.lastTick)
  const x=t=>96+(w-116)*t/t1
  ctx.strokeStyle='rgba(201,169,79,.18)'
  ctx.lineWidth=1
  for(let t=0;t<=t1;t+=60){
    ctx.beginPath()
    ctx.moveTo(x(t)+.5,22)
    ctx.lineTo(x(t)+.5,h-14)
    ctx.stroke()
    text(ctx,(t/60)+'s',x(t),14,{size:10.5,color:'#7e8fa3',align:'center'})
  }
  const band=(from,to,y,color,alpha)=>{
    if(to<from)return
    ctx.globalAlpha=alpha
    ctx.fillStyle=color
    ctx.fillRect(x(from),y,Math.max(2,x(to)-x(from)),15)
    ctx.globalAlpha=1
  }
  an.attacks.forEach((a,i)=>{
    const y=26+i*26
    text(ctx,F.moveName(demo.rec.type,a.move)+(a.phase===2?' Ⅱ':''),8,y+12,{size:11.5,color:DIM})
    band(a.wind.from,a.wind.to,y,'#c9a94f',.42)
    if(a.window&&a.parryAt)band(a.parryAt,a.parryAt+a.window-1,y,'#ffe9a8',.95)
    if(a.act)band(a.act.from,a.act.to,y,'#e0503c',.85)
    if(a.rec)band(a.rec.from,a.rec.to,y,'#5d7b96',.6)
  })
  for(const p of an.parries){
    ctx.fillStyle='#7ff0dc'
    ctx.fillRect(x(p.tick)-1,22,2,h-36)
  }
  const cur=demo.rec.frames[demo.cursor]
  if(cur){
    ctx.strokeStyle=BRIGHT
    ctx.lineWidth=1.6
    ctx.beginPath()
    ctx.moveTo(x(cur.tick),18)
    ctx.lineTo(x(cur.tick),h-14)
    ctx.stroke()
  }
  const legend=[['预警','#c9a94f'],['金环','#ffe9a8'],['生效','#e0503c'],['收招','#5d7b96'],['枪反','#7ff0dc']]
  let lx=8
  ctx.font='500 11px '+FONT
  for(const [name,color] of legend){
    ctx.fillStyle=color
    ctx.fillRect(lx,h-11,9,7)
    const nw=ctx.measureText(name).width
    text(ctx,name,lx+13,h-4,{size:11,color:DIM})
    lx+=13+nw+16
  }
  cv.onclick=ev=>{
    const r=cv.getBoundingClientRect(),scale=r.width/w
    const tick=Math.max(0,Math.min(t1,Math.round(((ev.clientX-r.left)/scale-96)/(w-116)*t1)))
    const idx=demo.frameOfTick?demo.frameOfTick[Math.min(demo.frameOfTick.length-1,tick)]:0
    if(idx>=0){setPlaying(false);seek(idx)}
  }
}
function renderFoeData(){
  const an=demo.an,rec=demo.rec
  const table=$('#moveTable')
  table.replaceChildren()
  const head=el('thead'),hr=el('tr')
  for(const h of ['招式','阶段','起手','金环前','金环','生效','收招','次数'])hr.append(el('th',null,h))
  head.append(hr)
  table.append(head)
  const body=el('tbody')
  for(const m of an.moves){
    const tr=el('tr')
    tr.append(el('td',null,m.name))
    tr.append(el('td','n',m.phase===2?'Ⅱ':'Ⅰ'))
    tr.append(el('td','n',m.wind+' 帧'))
    tr.append(el('td','n',m.wait+' 帧'))
    const win=el('td','n win',m.window?m.window+' 帧':'—')
    tr.append(win)
    tr.append(el('td','n',m.act?m.act+' 帧':'—'))
    tr.append(el('td','n',m.rec?m.rec+' 帧':'—'))
    tr.append(el('td','n',String(m.count)))
    body.append(tr)
  }
  if(!an.moves.length){
    const tr=el('tr')
    const td=el('td',null,'这段录像里敌人没有出招：试着换个脚本。')
    td.colSpan=8
    tr.append(td)
    body.append(tr)
  }
  table.append(body)
  const li=[]
  const win=an.moves.find(m=>m.window>0)
  if(win){
    li.push(...[
      html`<b>${win.name}</b>起手共 <b>${win.wind}</b> 帧，其中最后 <span class="win">${win.window} 帧</span>是金环：这时按 Q 才判枪反。`,
      html`金环之前的 <b>${win.wait}</b> 帧按 Q 会判「过早」，生效帧按则判「过晚」。`
    ])
  }
  if(an.parries.length){
    const stun=Math.max(...an.parries.map(p=>p.stun))
    const cost=an.parries.reduce((s,p)=>s+p.cost,0)/an.parries.length
    li.push(html`枪反成功后敌人硬直 <b>${stun} 帧</b>（实测）：这就是 J 处决的窗口。`)
    li.push(html`每次枪反耗弹 <b>${cost}</b> 发（实测），空仓只能用近战补弹。`)
  }
  if(an.executes.length){
    const dmg=Math.max(...an.executes.map(x=>x.damage))
    const heal=Math.max(...an.executes.map(x=>x.heal))
    const refund=Math.max(...an.executes.map(x=>x.refund))
    li.push(html`处决伤害 <b>${dmg}</b>（实测）、补弹 <b>${refund}</b> 发（实测）${heal?'、回血 <b>'+heal+'</b>（实测）':'；回血在满血时测不出'}。`)
  }
  if(an.phase2){
    const p2=an.moves.find(m=>m.phase===2&&m.window>0)
    li.push(html`半血进入 <b>Ⅱ 阶段</b>${p2?'：起手缩到 <b>'+p2.wind+'</b> 帧、金环只剩 <span class="win">'+p2.window+' 帧</span>':''}，突刺后还会接一记回身刺。`)
  }
  const stage=stageLabel(rec.madness)
  if(stage.tier>0){
    const all=Array.from({length:F.moveCount(rec.type)},(_,i)=>({i,name:F.moveName(rec.type,i),veil:F.moveVeil(rec.type,i)}))
      .filter(m=>m.veil>0&&m.veil<=stage.tier)
    const seen=new Set(an.moves.map(m=>m.move)),missed=all.filter(m=>!seen.has(m.i))
    li.push(html`${stage.label}阶段（疯狂 ${rec.madness}）解锁 <b>${all.map(m=>m.name).join(' / ')}</b>${missed.length?'；<span class="rust">'+missed.map(m=>m.name).join(' / ')+'</span> 这段没出，换「站桩观察」录得更长。':'，这段录像里都已出现。'}`)
  }
  li.push(html`枪反成立还要满足：面朝目标、在射程内、弹药 ≥ 1、身体高度相交（判定取自 contact.mjs 的 <code>aim()</code>）。`)
  if(an.totals.taken>0)li.push(html`这段录像猎人实际承受 <span class="rust">${an.totals.taken}</span> 点伤害，最大单次 <span class="rust">${Math.max(...an.taken.map(t=>t.amount))}</span>。`)
  $('#lesson').replaceChildren(...li.map(node=>{const item=el('li');item.append(node);return item}))
  const tally=$('#tally')
  tally.replaceChildren()
  const th=el('thead'),thr=el('tr')
  for(const h of ['项目','实测值'])thr.append(el('th',null,h))
  th.append(thr)
  const tb=el('tbody')
  const rows=[
    ['录像帧数',an.frames+' 帧'],
    ['出招次数',String(an.totals.attacks)],
    ['枪反 / 处决',an.totals.parries+' / '+an.totals.executes],
    ['造成伤害',String(an.totals.dealt)],
    ['承受伤害',String(an.totals.taken)],
    ['最大单次输出',String(an.totals.maxDealt)],
    ['攻击间隔',an.cadence.length?Math.min(...an.cadence)+'–'+Math.max(...an.cadence)+' 帧':'—'],
    ['结果',RESULT_LABEL[rec.result]||rec.result]
  ]
  for(const [k,v] of rows){
    const tr=el('tr')
    tr.append(el('td',null,k),el('td','n',v))
    tb.append(tr)
  }
  tally.append(th,tb)
}
function html(str,...vals){const t=document.createElement('template');t.innerHTML=str.reduce((out,part,i)=>out+part+(vals[i]??''),'').trim();return t.content}

// ── 装配 ─────────────────────────────────────────
function buildSelects(){
  for(const [id,key] of [['#fromSel','from'],['#toSel','to']]){
    const s=$(id)
    s.replaceChildren(...rooms.map((name,i)=>{
      const o=el('option',null,i+' '+name)
      o.value=String(i)
      return o
    }))
    s.value=String(state[key])
    s.onchange=()=>{state[key]=Number(s.value);renderMap();renderPath()}
  }
  $('#swap').onclick=()=>{
    const t=state.from
    state.from=state.to
    state.to=t
    $('#fromSel').value=String(state.from)
    $('#toSel').value=String(state.to)
    renderMap();renderPath()
  }
  $('#walk').onclick=walkPath
}
function bindTransport(){
  $('#play').onclick=()=>setPlaying(!demo.playing)
  $('#next').onclick=()=>{setPlaying(false);seek(demo.cursor+1)}
  $('#prev').onclick=()=>{setPlaying(false);seek(demo.cursor-1)}
  $('#reset').onclick=()=>{setPlaying(false);seek(0)}
  $('#scrub').oninput=ev=>{setPlaying(false);seek(Number(ev.target.value))}
  $('#speed').onchange=ev=>{demo.speed=Number(ev.target.value)||1}
  $('#script').onchange=ev=>{state.script=ev.target.value;loadDemo()}
  $('#madness').onchange=ev=>{state.madness=Number(ev.target.value)||0;loadDemo()}
  $('#scriptNote').textContent=F.SCRIPTS.find(s=>s.id===state.script)?.note||''
  window.addEventListener('keydown',ev=>{
    if(ev.target.closest('input,select,textarea,button,a'))return
    if(ev.code==='Space'){ev.preventDefault();setPlaying(!demo.playing)}
    else if(ev.code==='ArrowRight'){ev.preventDefault();setPlaying(false);seek(demo.cursor+1)}
    else if(ev.code==='ArrowLeft'){ev.preventDefault();setPlaying(false);seek(demo.cursor-1)}
    else if(ev.code==='ArrowUp'){ev.preventDefault();seek(demo.cursor+10)}
    else if(ev.code==='ArrowDown'){ev.preventDefault();seek(demo.cursor-10)}
  })
  window.addEventListener('resize',()=>{demo.dirty=true;drawTimeline()})
}
function loop(now){
  const dt=Math.min(80,now-(demo.last||now))
  demo.last=now
  if(demo.playing&&demo.rec){
    demo.acc+=dt/1000*(state.config?.tickHz||60)*demo.speed
    let guard=12
    while(demo.acc>=1&&guard-->0){
      demo.acc-=1
      if(!stepLive()){setPlaying(false);break}
    }
    $('#scrub').value=String(demo.cursor)
    paintDemo()
    updateReadout()
  }else if(demo.dirty){
    demo.dirty=false
    paintDemo()
  }
  requestAnimationFrame(loop)
}
function renderAll(){
  renderProgress()
  renderMap()
  renderPath()
  renderStages()
  renderFilters()
  renderCards()
  renderFoeTabs()
}
async function fetchConfig(){
  const res=await fetch('data/demo-v1.json')
  if(!res.ok)throw Error('data/demo-v1.json '+res.status)
  return res.json()
}
async function boot(){
  buildProgress()
  buildFilters()
  buildSelects()
  buildFoeTabs()
  buildScriptSelect()
  bindTransport()
  renderAll()
  requestAnimationFrame(loop)
  const artPromise=loadArt().catch(err=>{console.warn(err);return null})
  try{
    const [config,art]=await Promise.all([fetchConfig(),artPromise])
    state.config=config
    state.art=art
    state.jump=F.jumpProfile(config)
  }catch(err){
    console.warn('手札：战斗配置不可用',err)
    state.art=await artPromise
    state.jump=null
  }
  renderCards()
  loadDemo()
  if(!reduced.matches)setPlaying(true)
}
boot()

// 猎人手札 · 数据层：纯计算，不触 DOM，不读真实存档。
// 拓扑 / 可达 / 阶段条件 / 层高全部由 route.mjs 的真实 gates + platforms 推出；
// 战斗帧由真实 enter + stepRoom 模拟录制，帧长、枪反窗口、伤害都是从帧里量出来的。
import {rooms,enemies,names,gates,gateDefs,platforms,bells,bellsHome,lectern,lecternHome,shrine,progress,reward,goal,travel,branchTarget,shortcuts,regions,types} from './route.mjs'
import {REGIONS,TYPES,BOSSES} from './room-format.mjs'
import {lore} from './lore.mjs'
import {enter,stepRoom} from './game.mjs'
import {moveName,moveVeil,moveCount} from './enemy.mjs'
import {DEFAULTS as VEIL_DEFAULTS} from './veil.mjs'

export const GROUND=450,WORLD=960,TAU=Math.PI*2

// 手札页序：铜钥 → 翼印 → 吊桥 → 三钟 → 抄本 → 捷径 → 三个扩展区域的「从另一侧开启」
export const FLAG_SPEC=[
  {flag:'key',label:'墓园铜钥',on:true,off:false},
  {flag:'wing',label:'翼印 · 二段跳',on:true,off:false},
  {flag:'bridge',label:'吊桥',on:true,off:false},
  {flag:'bells',label:'沉钟三鸣',on:3,off:0},
  {flag:'archive',label:'回声抄本',on:true,off:false},
  {flag:'shortcut',label:'外墙捷径',on:true,off:false},
  {flag:'catacomb',label:'墓穴吊闸',on:true,off:false},
  {flag:'belfry',label:'钟腹绞轮',on:true,off:false},
  {flag:'stacks',label:'书架暗门',on:true,off:false}
]
export const TAGS=[
  {id:'all',label:'全部'},{id:'lock',label:'锁'},{id:'key',label:'钥匙'},
  {id:'lamp',label:'魂灯'},{id:'bell',label:'三钟'},{id:'codex',label:'抄本'}
]
export const KIND_LABEL={winch:'绞盘',shortcut:'捷径',key:'铜钥门',wing:'翼印门',gate:'吊闸',door:'通路门'}
export const STATE_LABEL={idle:'待机',wind:'预警',act:'生效',rec:'收招',none:'无'}
export const REGION_NAME=Object.fromEntries(REGIONS.map(r=>[r.id,r.name]))
export const TYPE_NAME=Object.fromEntries(TYPES.map(t=>[t.id,t.name]))
export {moveName,moveVeil,moveCount}
const moveLabel=(type,index)=>moveVeil(type,index)?moveName(type,index)+'（疯狂 '+moveVeil(type,index)+'）':moveName(type,index)
export const FOES=['hound','guard','seer','boss']
export const SCRIPTS=[
  {id:'observe',label:'站桩观察',note:'走进射程后不再操作：完整看到每一招，也会真实受击。'},
  {id:'spacing',label:'远身游走',note:'保持远距离：看敌人如何逼近、跃击与收招。'},
  {id:'parry',label:'稳健枪反',note:'金环亮起才按 Q，随后 J 处决；量出的窗口就是真实窗口。'},
  {id:'assault',label:'连招压制',note:'枪反 + 轻击连段 + 裂地前起跳，用来逼出二阶段。'}
]
// 录制起始的疯狂阶段：低语只是数值变化，窥视 / 沉沦才会解锁敌人的强化招式（enemy.mjs tier）。
export const VEIL_STAGES=VEIL_DEFAULTS.stages.map((s,i)=>({id:s.id,label:s.name,madness:s.min,tier:Math.max(0,i-1)}))

const byFlag=new Map(FLAG_SPEC.map(s=>[s.flag,s]))
const spec=flag=>byFlag.get(flag)

export function cloneProgress(p={}){
  return {key:!!p.key,wing:!!p.wing,bridge:!!p.bridge,shortcut:!!p.shortcut,archive:!!p.archive,
    catacomb:!!p.catacomb,belfry:!!p.belfry,stacks:!!p.stacks,
    bells:Number.isFinite(p.bells)?Math.max(0,Math.min(bells.length,Math.floor(p.bells))):0,
    cleared:[...(p.cleared||[])],lamps:[...(p.lamps||[])],visited:[...(p.visited||[])],
    pins:[...(p.pins||[])].map(String)}
}
export function freshProgress(){return cloneProgress(progress())}
export function fullProgress(){
  return {key:true,wing:true,bridge:true,shortcut:true,archive:true,catacomb:true,belfry:true,stacks:true,
    bells:bells.length,cleared:rooms.map((_,i)=>i),
    lamps:rooms.flatMap((_,i)=>shrine(i)?[i]:[]),
    visited:rooms.map((_,i)=>i),pins:[]}
}
function withoutFlag(flag){
  const p=fullProgress(),s=spec(flag)
  if(s)p[flag]=s.off
  return p
}
export function flagDone(p,flag){
  const s=spec(flag)
  if(!s)return false
  const v=p?.[flag]
  return flag==='bells'?(Number(v)||0)>=bells.length:!!v
}

// ── 门与拓扑 ─────────────────────────────────────
export function sideOf(g){return g.x<200?'左':g.x>800?'右':g.y<300?'上':'中'}
const roomOK=id=>Number.isInteger(id)&&id>=0&&id<rooms.length
// 有 showIf 门的进度位：置位后另一端会开出捷径，所以带 set 的同类门也算捷径边。
const SHOWIF=new Set()
for(let id=0;id<rooms.length;id++)for(const d of gateDefs(id))
  if(d.showIf!==undefined)SHOWIF.add(typeof d.showIf==='string'?d.showIf:d.showIf.flag)
const isBoss=id=>roomOK(id)&&BOSSES.includes(enemies[id])
// Boss 房清单：手札进度模拟器要能单独勾「已败某 Boss」，因为通关记录也是门禁（22 → 23）。
export const BOSS_ROOMS=rooms.flatMap((_,i)=>isBoss(i)?[i]:[])
// 门类完全由门自身的条件推出（旧版按房号硬编码，四区域后不再可行）：
// 绞盘 → Boss 房门 → 捷径（showIf 或与 showIf 同位的 set 门）→ 首个进度位锁 → 其余锁 → 通路门。
export function edgeKind(g,id){
  if(g.to==='lever')return 'winch'
  if(isBoss(g.to))return 'gate'
  const def=gateDefs(id).find(d=>String(d.to)===String(g.to)&&(g.x===undefined||d.x===g.x))
  if(def&&(def.showIf!==undefined||(def.set&&SHOWIF.has(def.set))))return 'shortcut'
  const flag=def&&(def.locks||[]).find(l=>l&&l.flag!==undefined)
  if(flag)return flag.flag==='key'?'key':flag.flag==='wing'?'wing':'gate'
  if(def&&(def.locks||[]).length)return 'gate'
  return 'door'
}

export function edges(p){
  const out=[]
  for(let id=0;id<rooms.length;id++)for(const g of gates(id,p))
    out.push({from:id,to:g.to,label:g.label,lock:g.lock||'',open:!g.lock,x:g.x,y:g.y,
      side:sideOf(g),kind:edgeKind(g,id),room:id})
  return out
}
function adjacency(p){
  const map=Array.from({length:rooms.length},()=>[])
  for(const e of edges(p))if(roomOK(e.to))map[e.from].push(e)
  return map
}
export function topology(){
  const p=fullProgress(),es=edges(p),adj=adjacency(p)
  const depth={0:0},queue=[0]
  let guard=rooms.length*16+8
  while(queue.length&&guard-->0){
    const id=queue.shift()
    for(const e of adj[id])if(!(e.to in depth)){depth[e.to]=depth[id]+1;queue.push(e.to)}
  }
  const pairs=new Map()
  for(const e of es){
    if(!roomOK(e.to))continue
    const k=Math.min(e.from,e.to)+':'+Math.max(e.from,e.to)
    if(!pairs.has(k))pairs.set(k,{a:Math.min(e.from,e.to),b:Math.max(e.from,e.to),dirs:[]})
    pairs.get(k).dirs.push(e)
  }
  return {nodes:rooms.map((name,id)=>({id,name,depth:depth[id]??-1})),edges:es,
    pairs:[...pairs.values()],depth,levers:es.filter(e=>e.kind==='winch')}
}

// ── 防死循环 BFS ────────────────────────────────
// 房间数有限且 seen 去重，guard 只是兜底：万一数据被改成自激图也不会转不出来。
export function reachable(p,start=0){
  const from=roomOK(start)?start:0
  const adj=adjacency(p),hops={[from]:0},order=[from],tree=[],blocked=[]
  const seen=new Set([from]),queue=[from]
  let guard=rooms.length*16+8
  while(queue.length&&guard-->0){
    const id=queue.shift()
    for(const e of adj[id]){
      if(e.lock){blocked.push(e);continue}
      if(seen.has(e.to))continue
      seen.add(e.to);hops[e.to]=hops[id]+1;order.push(e.to);queue.push(e.to)
      tree.push({from:id,to:e.to,label:e.label,kind:e.kind,side:e.side})
    }
  }
  return {start:from,rooms:order,hops,tree,blocked:[...new Map(blocked.map(e=>[e.from+'>'+e.to,e])).values()],
    exhausted:guard<=0}
}

// 预测进度：把「现在就能执行」的机关当作已经执行（翼印在手 → 绕盘可降 → 断誓大厅可进）。
export function project(p){
  const q=cloneProgress(p)
  let guard=4
  while(guard-->0){
    const before=q.bridge+':'+q.shortcut,r=reachable(q)
    if(q.wing&&!q.bridge&&r.rooms.includes(0))q.bridge=true
    if(!q.shortcut&&r.rooms.includes(4))q.shortcut=true
    if(before===q.bridge+':'+q.shortcut)break
  }
  return q
}

// ── 路径 ─────────────────────────────────────────
// 结构最短路径（全解锁拓扑），再按当前进度标注每一步的锁；被锁的步骤不会隐藏。
export function path(p,from=0,to=0){
  const a=roomOK(from)?from:0,b=roomOK(to)?to:0
  if(!roomOK(from)||!roomOK(to))return {ok:false,from,to,steps:[],missing:[],invalid:true}
  const adj=adjacency(fullProgress()),prev=new Map([[a,null]]),queue=[a]
  let guard=rooms.length*16+8
  while(queue.length&&guard-->0){
    const id=queue.shift()
    if(id===b)break
    for(const e of adj[id])if(!prev.has(e.to)){prev.set(e.to,{id,e});queue.push(e.to)}
  }
  if(!prev.has(b))return {ok:false,from,to,steps:[],missing:[],cut:true}
  const steps=[]
  for(let cur=b;cur!==a;){const node=prev.get(cur);steps.push(stepOf(node.e,p));cur=node.id}
  steps.reverse()
  const missing=[...new Set(steps.filter(s=>!s.open).map(s=>s.lock).filter(Boolean))]
  return {ok:steps.every(s=>s.open),from,to,steps,missing}
}
function stepOf(e,p){
  const live=gates(e.from,p).find(g=>g.x===e.x&&String(g.to)===String(e.to))
  const node=gateNode(e.from,e.to,e.x)
  const lock=node?node.needs.map(f=>spec(f)?.label||f):[]
  if(!live)return {from:e.from,to:e.to,label:e.label,kind:e.kind,side:e.side,x:e.x,y:e.y,
    lock:lock.length?'尚未开启 · 需'+lock.join('＋'):'尚未开启',needs:lock,open:false,hidden:true}
  return {from:e.from,to:e.to,label:live.label,kind:edgeKind(live,e.from),side:sideOf(live),x:live.x,y:live.y,
    lock:live.lock||'',needs:lock,open:!live.lock,hidden:false}
}

// ── 解锁条件表：每个条件开了哪些门，每扇门需要哪些条件 ──────
let unlockCache=null
function gateNode(room,to,x){
  if(!unlockCache)unlockTable()
  return unlockCache.gates.find(g=>g.room===room&&String(g.to)===String(to)&&g.x===x)||null
}
export function unlockTable(){
  if(unlockCache)return unlockCache
  const index=new Map()
  const put=(id,g)=>{
    const k=id+'>'+g.to+'@'+g.x
    if(!index.has(k))index.set(k,{key:k,room:id,to:g.to,x:g.x,y:g.y,label:g.label,
      kind:edgeKind(g,id),side:sideOf(g),needs:[],hiddenBy:''})
    return index.get(k)
  }
  const full=fullProgress()
  for(let id=0;id<rooms.length;id++)for(const g of gates(id,full))put(id,g)
  const opens=Object.fromEntries(FLAG_SPEC.map(s=>[s.flag,[]]))
  for(const s of FLAG_SPEC){
    const probe=withoutFlag(s.flag),present=new Set()
    for(let id=0;id<rooms.length;id++)for(const g of gates(id,probe)){
      const node=index.get(id+'>'+g.to+'@'+g.x)
      if(!node)continue
      present.add(node.key)
      if(g.lock){node.needs.push(s.flag);opens[s.flag].push(node)}
    }
    for(const node of index.values())if(!present.has(node.key)){
      node.needs.push(s.flag);node.hiddenBy=s.flag;opens[s.flag].push(node)
    }
  }
  return unlockCache={gates:[...index.values()],opens}
}

// ── 每个条件的获取地点（战利品 / 机关 / 交互）────────────
export function sources(){
  const out={}
  for(let id=0;id<rooms.length;id++){
    const base=freshProgress(),q=cloneProgress(base)
    reward(id,q)
    for(const s of FLAG_SPEC)if(!out[s.flag]&&q[s.flag]!==base[s.flag])
      out[s.flag]={room:id,label:enemies[id]?names[enemies[id]]:'',kind:'trophy'}
  }
  for(const s of FLAG_SPEC){
    if(out[s.flag])continue
    const probe=withoutFlag(s.flag)
    for(let id=0;id<rooms.length&&!out[s.flag];id++){
      for(const g of gates(id,probe)){
        const q=cloneProgress(probe)
        travel(id,q,g)
        if(q[s.flag]!==probe[s.flag]){out[s.flag]={room:id,label:g.label,kind:edgeKind(g,id)};break}
      }
      if(out[s.flag])break
      const t=branchTarget(id,probe,()=>true)
      if(t===lectern&&s.flag==='archive')out[s.flag]={room:id,label:t.label,kind:'codex'}
      else if(t&&bells.includes(t)&&s.flag==='bells')out[s.flag]={room:id,label:t.label,kind:'bell'}
    }
  }
  return out
}

export function stages(p){
  const src=sources(),table=unlockTable(),proj=project(p),far=reachable(proj)
  return FLAG_SPEC.map(s=>{
    const at=src[s.flag]||{},room=at.room??null
    const route=room===null?{missing:[]}:path(p,0,room)
    return {flag:s.flag,label:s.label,done:flagDone(p,s.flag),room,
      roomName:room===null?null:rooms[room],via:at.label||'',kind:at.kind||'',
      reachable:room!==null&&far.rooms.includes(room),hop:room===null?-1:(far.hops[room]??-1),
      locks:route.missing,
      opens:table.opens[s.flag].map(node=>({room:node.room,to:node.to,label:node.label,side:node.side,
        kind:node.kind,hiddenBy:node.hiddenBy,
        locked:node.needs.filter(f=>!flagDone(p,f)).map(f=>spec(f)?.label||f)}))}
  })
}

// ── 锚点归属与层高 ───────────────────────────────
export function homeOf(point){
  if(!point)return -1
  for(let id=0;id<rooms.length;id++)
    for(const a of platforms(id))
      if(a.y===point.y&&point.x>=a.left&&point.x<=a.right)return id
  return -1
}
export function marks(id){
  const out=[],a=shrine(id)
  if(a)out.push({kind:'lamp',label:'魂灯',x:a.x,y:a.y})
  bells.forEach((b,i)=>{if(homeOf(b)===id)out.push({kind:'bell',label:b.label,index:i,x:b.x,y:b.y})})
  if(homeOf(lectern)===id)out.push({kind:'codex',label:'回声抄本',x:lectern.x,y:lectern.y})
  return out
}
// 真实跳跃高度：按 stepMotion 的离散积分逐 tick 算（先加重力再位移），不写死数字。
function rise(c,air){
  const hz=c.tickHz,g=c.player.gravity/hz
  let vy=-c.player.jumpSpeed,y=0,peak=0,boost=air?1:0
  for(let t=0;t<900;t++){
    vy+=g
    y+=vy/hz
    if(y<peak)peak=y
    if(vy>=0){
      if(boost>0){boost--;vy=-c.player.jumpSpeed}
      else break
    }
  }
  return Math.round(-peak)
}
export function jumpProfile(c){
  if(!c||!c.player||!c.tickHz)return null
  return {single:rise(c,false),double:rise(c,true)}
}
function climbClass(gain,jump){
  if(gain<=0)return '地面'
  if(!jump)return null
  if(gain<=jump.single)return '一段跳'
  if(gain<=jump.double)return '二段跳'
  return '超出跳跃'
}
export function levels(id,jump=null){
  if(!roomOK(id))return null
  const rows=new Map()
  for(const a of platforms(id)){
    const h=GROUND-a.y
    if(!rows.has(h))rows.set(h,{height:h,y:a.y,spans:[]})
    rows.get(h).spans.push({left:a.left,right:a.right,width:a.right-a.left})
  }
  const all=MarksCache(id)
  const layers=[{tier:0,height:0,y:GROUND,spans:[{left:0,right:WORLD,width:WORLD}],width:WORLD,
    ground:true,climb:'地面',marks:all.filter(m=>GROUND-m.y===0)}]
  let tier=0
  for(const h of [...rows.keys()].sort((a,b)=>a-b)){
    const r=rows.get(h),spans=r.spans.slice().sort((a,b)=>a.left-b.left)
    tier++
    const gain=Math.min(...layers.map(l=>h-l.height))
    layers.push({tier,height:h,y:r.y,spans,width:spans.reduce((s,a)=>s+a.width,0),ground:false,
      climb:climbClass(gain,jump),marks:all.filter(m=>GROUND-m.y===h)})
  }
  const enemy=enemies[id]
  return {id,name:rooms[id],ground:GROUND,platforms:platforms(id).length,maxHeight:Math.max(0,...rows.keys()),
    layers,doubleJump:layers.some(l=>l.climb==='二段跳'),enemy:enemy?{type:enemy,name:names[enemy]}:null}
}
const marksCache=new Map()
function MarksCache(id){
  if(!marksCache.has(id))marksCache.set(id,marks(id))
  return marksCache.get(id)
}
export function levelTable(jump=null){return rooms.map((_,id)=>levels(id,jump))}

// ── 图鉴卡片 ─────────────────────────────────────
export function tagsOf(id,p,src){
  const out=[]
  if(gates(id,p).some(g=>g.lock))out.push('lock')
  if(src&&(src.key?.room===id||src.wing?.room===id))out.push('key')
  if(shrine(id))out.push('lamp')
  if(bells.some(b=>homeOf(b)===id))out.push('bell')
  if(homeOf(lectern)===id)out.push('codex')
  return out
}
export function roomCards(p,jump=null){
  const q=cloneProgress(p),src=sources(),now=reachable(q),far=reachable(project(q))
  return rooms.map((name,id)=>{
    const lamp=shrine(id)
    return {id,name,lore:lore[id]||'',goal:goal(id,q),tags:tagsOf(id,q,src),
      region:regions[id],regionName:REGION_NAME[regions[id]]||regions[id],
      type:types[id],typeName:TYPE_NAME[types[id]]||types[id],
      boss:isBoss(id),
      enemy:enemies[id]?{type:enemies[id],name:names[enemies[id]],cleared:q.cleared.includes(id)}:null,
      visited:q.visited.includes(id),pinned:q.pins.includes(String(id)),
      reachable:now.rooms.includes(id),projected:far.rooms.includes(id),
      hop:now.hops[id]??-1,gates:gates(id,q).map(g=>({to:g.to,label:g.label,lock:g.lock||'',open:!g.lock,
        x:g.x,y:g.y,side:sideOf(g),kind:edgeKind(g,id),room:id,
        needs:(unlockTable().gates.find(n=>n.room===id&&String(n.to)===String(g.to)&&n.x===g.x)||{needs:[]}).needs})),
      levels:levels(id,jump),
      lamp:lamp?{...lamp,lit:q.lamps.includes(id)}:null,
      bells:bells.map((b,i)=>({...b,index:i,done:i<q.bells})).filter(b=>homeOf(b)===id),
      codex:homeOf(lectern)===id?{...lectern,done:q.archive}:null}
  })
}

// ── 敌人动作研究：真实模拟录制 ────────────────────
const APPROACH={hound:150,guard:72,seer:210,boss:130}
const FAR={hound:300,guard:150,seer:300,boss:300}
const STILL={axis:0,held:0,pressed:0,released:0}
export const enemyRoom=type=>enemies.indexOf(type)

// 编舞只决定“站位与何时按键”，判定全部由真实模拟结算。
function choreograph(script,w){
  const e=w.knight,h=w.hero
  if(!e||w.result)return STILL
  const dx=e.x-h.x,ad=Math.abs(dx),toward=dx>=0?1:-1
  const i={axis:0,held:0,pressed:0,released:0}
  const ready=!w.wp||(w.wp.act==='idle'&&(w.wp.cd||0)<=0)
  const stunned=(e.executeUntil||0)>w.tick
  if(script!=='observe'&&dx*h.facing<0&&ad>4)i.axis=toward
  if(script==='observe'){if(ad>(APPROACH[e.type]??140))i.axis=toward;return i}
  if(script==='spacing'){
    const far=FAR[e.type]??280
    if(ad<far-40)i.axis=-toward
    else if(ad>far+40)i.axis=toward
    return i
  }
  if(e.quakeAt>w.tick&&e.quakeAt-w.tick<=9&&h.grounded)i.pressed|=1
  if(stunned){
    if(ad>96)i.axis=toward
    else if(ready)i.pressed|=4
    return i
  }
  if(e.parryOpen&&ready&&ad<=230){
    if(w.ammo>0)i.pressed|=16
    else if(ad<=96)i.pressed|=4
    if(i.pressed)return i
  }
  const stop=APPROACH[e.type]??140
  if(ad>stop)i.axis=toward
  else if(script==='assault'&&ready&&w.tick%11===0)i.pressed|=4
  return i
}
function fightWorld(c,room,weapon,madness=0){
  const p=fullProgress()
  p.cleared=[]                                  // 让目标敌人出现
  p.madness=Math.max(0,Math.min(100,Number(madness)||0))
  return enter(c,p,room,weapon)
}
function snapshot(w){
  const e=w.knight
  return {tick:w.tick,state:e?e.state:'none',phase:e?e.phase:1,move:e?e.move:0,
    remain:e?Math.max(0,e.until-w.tick):0,warn:e?Math.round(e.warn*1000)/1000:0,
    parry:!!(e&&e.parryOpen),stun:e?Math.max(0,e.stunUntil-w.tick):0,
    execute:e?Math.max(0,(e.executeUntil||0)-w.tick):0,
    hp:e?Math.max(0,e.hp):0,maxHp:e?e.maxHp:0,x:e?Math.round(e.x*10)/10:0,
    shots:e?e.shots.length:0,wave:!!(e&&e.wave),
    heroHp:Math.max(0,w.hero.hp),heroX:Math.round(w.hero.x*10)/10,grounded:!!w.hero.grounded,
    ammo:w.ammo,stop:w.stop||0,act:(w.wp&&w.wp.act)||'idle',events:w.events.slice()}
}
export function recordFight(c,{type='hound',script='observe',weapon='blade',ticks=720,madness=0}={}){
  if(!c||!c.player)throw TypeError('缺少战斗配置：需要 data/demo-v1.json')
  if(!FOES.includes(type))throw RangeError('未知敌人：'+type)
  if(!SCRIPTS.some(s=>s.id===script))throw RangeError('未知脚本：'+script)
  const room=enemyRoom(type)
  const limit=Number.isFinite(ticks)?Math.max(1,Math.min(3600,Math.floor(ticks))):720
  const mad=Math.max(0,Math.min(100,Number(madness)||0))
  let w=fightWorld(c,room,weapon,mad)
  const frames=[],inputs=[]
  for(let i=0;i<limit;i++){
    const input=choreograph(script,w)
    w=stepRoom(w,input,c)
    frames.push(snapshot(w))
    inputs.push(input)
    if(w.result||!w.knight)break
  }
  return {type,room,script,weapon,madness:mad,frames,inputs,
    result:w.result||(w.knight?'running':'cleared'),hp:w.hero.hp}
}
export function replayFight(c,rec,upTo=0){
  let w=fightWorld(c,rec.room,rec.weapon,rec.madness)
  const n=Math.max(0,Math.min(upTo,rec.inputs.length))
  for(let i=0;i<n;i++)w=stepRoom(w,rec.inputs[i],c)
  return w
}
export function stepReplay(c,rec,w,i){return stepRoom(w,rec.inputs[i]||STILL,c)}

// ── 帧分析：把模拟帧量成招式 / 金环窗口 / 伤害 ────────
const span=r=>({from:r.from,to:r.to,ticks:r.to-r.from+1})
export function analyse(rec){
  const frames=rec?.frames||[]
  const runs=[]
  for(const f of frames){
    const last=runs[runs.length-1]
    if(last&&last.state===f.state&&last.move===f.move&&last.phase===f.phase)last.to=f.tick
    else runs.push({state:f.state,move:f.move,phase:f.phase,from:f.tick,to:f.tick})
  }
  const attacks=[]
  let cur=null
  for(const r of runs){
    if(r.state==='wind'){cur={move:r.move,phase:r.phase,wind:span(r),act:null,rec:null,window:0,parryAt:null};attacks.push(cur)}
    else if(!cur)continue
    else if(r.state==='idle')cur=null
    else if(r.state==='act'&&!cur.act)cur.act=span(r)
    else if(r.state==='rec'&&!cur.rec)cur.rec=span(r)
  }
  const windows=[]
  for(const f of frames){
    if(!f.parry)continue
    const last=windows[windows.length-1]
    if(last&&f.tick-last.to<=1&&last.move===f.move&&last.phase===f.phase)last.to=f.tick
    else windows.push({from:f.tick,to:f.tick,move:f.move,phase:f.phase})
  }
  for(const win of windows){
    win.ticks=win.to-win.from+1
    const host=attacks.find(a=>a.move===win.move&&a.phase===win.phase&&win.from>=a.wind.from&&win.from<=a.wind.to)
    if(host){host.window=Math.max(host.window,win.ticks);host.parryAt=host.parryAt??win.from}
  }
  const dealt=[],taken=[]
  for(let i=1;i<frames.length;i++){
    const d=frames[i-1].hp-frames[i].hp,t=frames[i-1].heroHp-frames[i].heroHp
    if(d>0)dealt.push({tick:frames[i].tick,amount:d,act:frames[i].act})
    if(t>0)taken.push({tick:frames[i].tick,amount:t})
  }
  // 枪反耗弹 = 前后弹药差（抄本返还时为 0）
  const parries=frames.flatMap((f,i)=>f.events.includes('parry')?[{tick:f.tick,stun:f.stun,ammo:f.ammo,cost:Math.max(0,(frames[i-1]?.ammo??f.ammo)-f.ammo)}]:[])
  const executes=frames.filter(f=>f.events.includes('execute')).map(f=>{
    const near=dealt.filter(d=>d.tick>=f.tick&&d.tick<=f.tick+16)
    let heal=0,refund=0
    for(let i=1;i<frames.length;i++){
      const t=frames[i].tick
      if(t<f.tick||t>f.tick+20)continue
      heal=Math.max(heal,frames[i].heroHp-frames[i-1].heroHp)
      refund=Math.max(refund,frames[i].ammo-frames[i-1].ammo)
    }
    return {tick:f.tick,window:f.execute,damage:near.reduce((s,d)=>s+d.amount,0),heal,refund}
  })
  const byMove=new Map()
  for(const a of attacks){
    const k=a.move+':'+a.phase
    const s=byMove.get(k)||{move:a.move,phase:a.phase,name:moveLabel(rec.type,a.move),
      count:0,wind:0,act:0,rec:0,window:0}
    s.count++
    s.wind=Math.max(s.wind,a.wind.ticks)
    s.act=Math.max(s.act,a.act?a.act.ticks:0)
    s.rec=Math.max(s.rec,a.rec?a.rec.ticks:0)
    s.window=Math.max(s.window,a.window)
    byMove.set(k,s)
  }
  const moves=[...byMove.values()].map(m=>({...m,wait:Math.max(0,m.wind-m.window)}))
  const cadence=[]
  for(let i=1;i<attacks.length;i++)cadence.push(attacks[i].wind.from-attacks[i-1].wind.from)
  return {runs,attacks,windows,dealt,taken,parries,executes,cadence,moves,
    frames:frames.length,lastTick:frames.length?frames[frames.length-1].tick:0,
    phase2:frames.some(f=>f.phase===2),
    totals:{attacks:attacks.length,parries:parries.length,executes:executes.length,
      dealt:dealt.reduce((s,d)=>s+d.amount,0),taken:taken.reduce((s,d)=>s+d.amount,0),
      windows:windows.length,maxDealt:dealt.reduce((s,d)=>Math.max(s,d.amount),0)},
    result:rec?.result??'empty'}
}

// ── 路线图布局：按 BFS 深度分列 ───────────────────
export function layout(){
  const {nodes,depth}=topology()
  const cols=new Map()
  for(const n of nodes){
    if(n.depth<0)continue
    const list=cols.get(n.depth)||[]
    list.push(n)
    cols.set(n.depth,list)
  }
  const keys=[...cols.keys()].sort((a,b)=>a-b),width=920
  // 每列最多 6 间房（24 房实测），行高 78 才放得下房名与层高；画布高度随之增长。
  const height=Math.max(340,Math.max(...keys.map(d=>cols.get(d).length),1)*78)
  const span=Math.max(1,keys.length-1)
  const out=[]
  keys.forEach((d,ci)=>{
    const list=cols.get(d).sort((a,b)=>a.id-b.id)
    list.forEach((n,i)=>out.push({id:n.id,depth:d,
      x:keys.length===1?width/2:70+(width-140)*ci/span,
      y:height*(i+1)/(list.length+1)}))
  })
  return {width,height,nodes:out}
}

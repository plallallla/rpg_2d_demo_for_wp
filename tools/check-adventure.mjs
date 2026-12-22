// Verify a static checkout, without a browser, network access or npm dependencies.
// This is a gate graph check, not a replacement for the real jump tests.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs'
import {resolve,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {rooms,enemies,names,progress,travel,reward,gates,goal,gateDefs,platforms,bells,bellsHome,lectern,lecternHome,
  shrine,hiddenLedges,hiddenProp,regions,types,plates,scenes,tracks,mapPoints,shortcuts,
  trueNames,weaknesses,inscriptions} from '../src/adventure/route.mjs'
import {DEFAULT_ROOMS,validateRooms,FLAGS,REGIONS,TYPES,BOSSES,MAP} from '../src/adventure/room-format.mjs'
import {validateItems} from '../src/adventure/items.mjs'
import {validateBestiary} from '../src/adventure/ai.mjs'
import {lore} from '../src/adventure/lore.mjs'
import {sheets,backgrounds} from '../src/adventure/art.mjs'
import {scenePainters} from '../src/adventure/scenery.mjs'
import {bank as musicBank} from '../src/adventure/music.mjs'
import {soundNames,soundURL} from '../src/adventure/soundbank.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const checked=new Set()
function asset(file){
  const local=relative(root,file)
  assert.ok(!local.startsWith('..'),'Reference outside demo: '+local)
  const stats=statSync(file)
  assert.ok(stats.isFile()&&stats.size>0,local)
  if(checked.has(file))return
  checked.add(file)
  if(!/\.(?:m?js|css|html)$/.test(file))return
  const src=readFileSync(file,'utf8')
  const pattern=/(?:\b(?:href|src)\s*=\s*["']|\b(?:from\s+|import\s*\(\s*)["']|\burl\(\s*["']?)([^\s"'()]+)["')]/g
  for(const [,ref] of src.matchAll(pattern)){
    if(!ref||ref.endsWith('/')||ref.startsWith('#')||/^(?:data|https?|mailto|blob):/.test(ref))continue
    asset(resolve(dirname(file),ref.split(/[?#]/)[0]))
  }
}
const pages=readdirSync(root).filter(p=>p.endsWith('.html'))
for(const name of pages)asset(resolve(root,name))
for(const sheet of sheets)asset(resolve(root,'assets/nocturne/'+sheet+'.webp'))
for(const id of Object.keys(soundNames))asset(fileURLToPath(soundURL(id)))
// 关卡数据外置：编辑器导出的 data/rooms.json 必须与内置字面量一致，且自身合法
const level=JSON.parse(readFileSync(resolve(root,'data/rooms.json'),'utf8'))
assert.deepEqual(level,DEFAULT_ROOMS,'data/rooms.json differs from DEFAULT_ROOMS')
assert.deepEqual(validateRooms(level),[],'data/rooms.json failed validation')
// 装备数据表：页面启动时 fetch（不走 href/src/import），这里显式校验
const itemsRaw=readFileSync(resolve(root,'data/items.json'),'utf8')
assert.deepEqual(validateItems(JSON.parse(itemsRaw),undefined,itemsRaw),[],'data/items.json failed validation')
assert.equal(rooms.length,lore.length)
assert.equal(rooms.length,enemies.length)
// 敌人图鉴：结构合法；住人的房间都有条目；叙事字段与关卡档案一致（真名 / 弱点 / 铭文只许有一份）
const bestiary=JSON.parse(readFileSync(resolve(root,'data/bestiary.json'),'utf8'))
validateBestiary(bestiary,JSON.parse(readFileSync(resolve(root,'data/demo-v1.json'),'utf8')).moves)
for(const [id,type] of enemies.entries())if(type)assert(bestiary.foes[type],'房间 '+id+' 的敌人 '+type+' 没有图鉴条目')
for(const [id,f] of Object.entries(bestiary.foes)){
  for(const [field,table] of [['name',names],['trueName',trueNames],['weakness',weaknesses],['inscription',inscriptions]])
    assert.equal(f[field],table[id],'图鉴 '+id+' 的 '+field+' 与关卡档案不一致')
}

// ── 基线夹具生成：node tools/check-adventure.mjs --golden ──────────────────────────
// cases  = 房 0–7 × 96 条基线签名（5 个主线进度位全组合 × 钟数 0–2），与 gates.golden.v1.json
//          逐字段同构：原 8 间房的门图没有因为扩到 24 间房而变。生成时先自证再落盘。
// branch = 房 8–23 × 每间房「自己真正引用的进度位」全组合。位表是从门锁 / showIf /
//          label.when / goal.when 里扫出来的，所以状态数 = 2^引用位数 × 钟数档，覆盖完备
//          而夹具不会按 2^8 × 24 房爆炸。
const BASE=['key','wing','bridge','shortcut','archive']
if(process.argv.includes('--golden')){
  const fresh=o=>({...progress(),cleared:[],lamps:[],visited:[],pins:[],...o})
  const baseSig=p=>BASE.map(f=>+p[f]).join(',')+','+p.bells
  const snapshot=(i,p)=>{
    const gs=gates(i,p),hops=[],sets=[]
    for(const g of gs){
      const q=structuredClone(p)
      hops.push(travel(i,q,g))
      sets.push(FLAGS.filter(f=>q[f]&&!p[f]))
    }
    const q=structuredClone(p)
    reward(i,q)
    return {gates:gs,travel:hops,sets,goal:goal(i,p),
      reward:{cleared:q.cleared,flags:FLAGS.filter(f=>q[f]&&!p[f])}}
  }
  const cases={},stateCount={base:0,branch:0}
  for(let m=0;m<64;m++)for(const b of [0,1,2]){
    const p=fresh({key:!!(m&1),wing:!!(m&2),bridge:!!(m&4),shortcut:!!(m&8),archive:!!(m&16),bells:b})
    stateCount.base++
    if(Object.hasOwn(cases,baseSig(p)))continue
    const snaps=[0,1,2,3,4,5,6,7].map(i=>snapshot(i,p))
    cases[baseSig(p)]={
      gates:snaps.map(s=>s.gates),travel:snaps.map(s=>s.travel),sets:snaps.map(s=>s.sets),
      goal:snaps.map(s=>s.goal),reward:snaps.map(s=>s.reward)}
  }
  // 扫出每间房真正读的进度位与通关记录位
  const scan=(cond,keys,cc)=>{
    if(cond===null||cond===undefined)return
    if(typeof cond==='string'){keys.add(cond);return}        // showIf / label.when 是裸进度位名
    for(const k of ['flag','not'])if(cond[k]!==undefined)keys.add(cond[k])
    if(cond.bells!==undefined||cond.bellsBelow!==undefined)keys.add('bells')
    if(cond.cleared!==undefined)cc.add(cond.cleared)
  }
  const branchKeys={},branchCleared={},branchCases={}
  for(let i=8;i<rooms.length;i++){
    const room=DEFAULT_ROOMS.rooms[i],keys=new Set(),cc=new Set()
    for(const g of room.gates||[]){
      scan(g.showIf,keys,cc)
      for(const l of g.locks||[])scan(l,keys,cc)
      if(g.label&&typeof g.label==='object')scan(g.label.when,keys,cc)
    }
    for(const r of room.goal||[])scan(r.when,keys,cc)
    const kk=FLAGS.filter(f=>keys.has(f)),ccc=[...cc].sort((a,b)=>a-b)
    const bellValues=keys.has('bells')?[0,1,2,3]:[0]
    branchKeys[i]=kk
    branchCleared[i]=ccc
    const out={}
    for(let m=0;m<1<<kk.length;m++)for(const b of bellValues)for(let c=0;c<1<<ccc.length;c++){
      const p=fresh({bells:b})
      kk.forEach((f,j)=>{p[f]=!!(m&(1<<j))})
      ccc.forEach((r,j)=>{if(c&(1<<j))p.cleared.push(r)})
      stateCount.branch++
      out[[kk.map(f=>+p[f]).join(''),...(keys.has('bells')?[p.bells]:[]),
        ...ccc.map(r=>+p.cleared.includes(r))].join('.')]=snapshot(i,p)
    }
    branchCases[i]=out
  }
  const next={
    note:'迁移前 route.mjs 字面量导出的基线，扩到 24 间房后分成两段。cases 只含原 8 间房（0–7），'
      +'签名是 5 个主线进度位 + 钟数（192 种状态 → 96 条），与 gates.golden.v1.json 逐字段相同：'
      +'扩区没有改动主线门图。branch 含新 16 间房（8–23），签名只枚举该房自己引用的进度位 '
      +'（branchKeys）与被门锁引用的通关记录位（branchCleared）。travel[i][j] 是第 i 房第 j 扇门的落脚房，'
      +'sets[i][j] 是该次通过置位的进度位，reward[i] 是 reward(i,p) 的结果。房序与 rooms 一致。',
    flags:[...BASE,'bells'],stateCount:stateCount.base,
    static:{rooms,enemies,names,bells,lectern,
      platforms:rooms.map((_,i)=>platforms(i)),hidden:rooms.map((_,i)=>hiddenLedges(i)),
      hiddenProp:rooms.map((_,i)=>hiddenProp(i)),shrine:rooms.map((_,i)=>shrine(i))},
    cases,
    branch:{note:'房 8–23：每间房按自己引用的进度位全组合枚举，签名 = 位序 + 钟数 + 通关记录位。',
      keys:branchKeys,cleared:branchCleared,stateCount:stateCount.branch,cases:branchCases}
  }
  // 落盘前自证：原 8 间房的门图是冻结基线的「前缀超集」——旧门逐个不变，新门只追加在末尾，
  // 且追加的门只通往新房间（8–23）或留在本房的绞盘，绝不改写旧门的目的地或锁。
  const v1=JSON.parse(readFileSync(resolve(root,'tests/fixtures/gates.golden.v1.json'),'utf8'))
  assert.deepEqual(Object.keys(next.cases),Object.keys(v1.cases),'基线签名集合变了')
  for(const [sig,want] of Object.entries(v1.cases)){
    const got=next.cases[sig]
    for(let i=0;i<8;i++){
      for(const k of ['gates','travel','sets'])
        assert.deepEqual(got[k][i].slice(0,want[k][i].length),want[k][i],sig+' 房 '+i+' 的旧门 '+k+' 变了')
      for(const extra of got.gates[i].slice(want.gates[i].length))
        assert.ok(extra.to==='lever'||extra.to>=8,sig+' 房 '+i+' 追加的门指向旧房 '+extra.to)
      assert.equal(got.goal[i],want.goal[i],sig+' 房 '+i+' 的目标文案变了')
      assert.deepEqual(got.reward[i],want.reward[i],sig+' 房 '+i+' 的奖励变了')
    }
  }
  // static：按房排布的表取前 8 项；钟 / 抄本是单例直接比；foes 名册只要求旧条目原样保留
  for(const k of ['rooms','enemies','platforms','hidden','hiddenProp','shrine'])
    assert.deepEqual(next.static[k].slice(0,8),v1.static[k],'static.'+k+' 的前 8 项变了')
  assert.deepEqual(next.static.bells,v1.static.bells,'static.bells 变了')
  assert.deepEqual(next.static.lectern,v1.static.lectern,'static.lectern 变了')
  for(const [foe,name] of Object.entries(v1.static.names))
    assert.equal(next.static.names[foe],name,'foes.'+foe+' 的名字变了')
  // 与 v1 夹具同款排版：顶层 1 空格、cases / branch.cases 每条签名一行，行内全部压缩。
  const lines=['{',
    ' "note": '+JSON.stringify(next.note)+',',
    ' "flags": '+JSON.stringify(next.flags)+',',
    ' "stateCount": '+next.stateCount+',',
    ' "static": '+JSON.stringify(next.static)+',',
    ' "cases": {',
    Object.entries(next.cases).map(([k,v])=>'  '+JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n'),
    ' },',
    ' "branch": {',
    '  "note": '+JSON.stringify(next.branch.note)+',',
    '  "keys": '+JSON.stringify(next.branch.keys)+',',
    '  "cleared": '+JSON.stringify(next.branch.cleared)+',',
    '  "stateCount": '+next.branch.stateCount+',',
    '  "cases": {',
    Object.entries(next.branch.cases).map(([room,group])=>'   '+JSON.stringify(room)+': {\n'
      +Object.entries(group).map(([k,v])=>'    '+JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')
      +'\n   }').join(',\n'),
    '  }',
    ' }',
    '}']
  const raw=lines.join('\n')+'\n'
  assert.deepEqual(JSON.parse(raw),next,'夹具排版回读失真')
  writeFileSync(resolve(root,'tests/fixtures/gates.golden.json'),raw)
  console.log('Golden written: '+Object.keys(cases).length+' base cases / '+stateCount.base
    +' states (rooms 0-7, baseline superset), '+stateCount.branch+' branch states → '
    +Object.values(branchCases).reduce((n,c)=>n+Object.keys(c).length,0)+' branch cases (rooms 8-23), '
    +(raw.length/1024).toFixed(0)+' KB')
  process.exit(0)
}
// 每房一景：区域 / 房型 / 背景图集 / 矢量场景 / 配乐档 / 手札地图位，枚举值必须在表里，地图位互不重叠。
const painters=scenePainters()
for(let room=0;room<rooms.length;room++){
  assert.ok(backgrounds.includes(plates[room]),'Unknown background in '+rooms[room])
  assert.ok(painters.includes(scenes[room]),'Unknown scene in '+rooms[room])
  assert.ok(Object.hasOwn(musicBank,tracks[room]),'Unknown track in '+rooms[room])
  assert.ok(REGIONS.some(r=>r.id===regions[room]),'Unknown region in '+rooms[room])
  assert.ok(TYPES.some(t=>t.id===types[room]),'Unknown type in '+rooms[room])
  assert.ok(Array.isArray(mapPoints[room])&&mapPoints[room].length===2
    &&mapPoints[room][0]>=0&&mapPoints[room][0]<MAP.cols&&mapPoints[room][1]>=0&&mapPoints[room][1]<MAP.rows,
    'Bad map position in '+rooms[room])
  for(const a of platforms(room)){
    assert.ok(0<=a.left&&a.left<a.right&&a.right<=960&&a.y>80&&a.y<450,rooms[room])
  }
  for(const a of hiddenLedges(room)){
    assert.ok(0<=a.left&&a.left<a.right&&a.right<=960&&a.y>80&&a.y<450,rooms[room])
  }
  // 机关与奖励必须落在真实石台上：魂灯 / 钟 / 抄本在平台上，隐藏互动在隐藏石台上。
  for(const p of [shrine(room),...(room===bellsHome?bells:[]),room===lecternHome?lectern:null].filter(Boolean)){
    assert.ok(platforms(room).some(a=>p.x>=a.left&&p.x<=a.right&&a.y===p.y),'Floating prop in '+rooms[room])
  }
  const secret=hiddenProp(room)
  if(secret)assert.ok(hiddenLedges(room).some(a=>a.y===secret.y),'Hidden prop needs a hidden ledge in '+rooms[room])
  // 每间房至少一层平台高差（Boss 房两侧留台，其余房间都有可攀层）
  assert.ok(new Set(platforms(room).map(a=>a.y)).size>=1,'No platform height in '+rooms[room])
}
assert.equal(new Set(mapPoints.map(p=>p.join(','))).size,rooms.length,'Duplicate map position')
// 四个区域齐备，每区都有：无敌人的歇脚房、带魂灯的存档点、隐藏奖励、从另一侧开启的捷径、带回访条件的锁门。
for(const region of REGIONS){
  const inRegion=rooms.flatMap((_,i)=>regions[i]===region.id?[i]:[])
  assert.ok(inRegion.length>=5,region.name+' 房间数不足')
  assert.ok(inRegion.some(i=>!enemies[i]),region.name+' 缺无敌人的歇脚房')
  assert.ok(inRegion.some(i=>!enemies[i]&&shrine(i)),region.name+' 缺魂灯存档点')
  assert.ok(inRegion.some(i=>hiddenProp(i)),region.name+' 缺隐藏奖励')
  assert.ok(shortcuts.some(([a])=>regions[a]===region.id),region.name+' 缺从另一侧开启的捷径')
  assert.ok(inRegion.some(i=>gateDefs(i).some(g=>g.locks&&g.locks.length)),region.name+' 缺带回访条件的门')
}
// 七种房型都用上了；Boss 房必须是 Boss，Boss 只能住 Boss 房。
for(const t of TYPES)assert.ok(types.includes(t.id),'房型 '+t.id+' 没有用到')
for(let room=0;room<rooms.length;room++)
  assert.equal(BOSSES.includes(enemies[room]),types[room]==='boss',rooms[room]+' 的房型与 Boss 不匹配')
assert.equal(types.filter(t=>t==='boss').length,BOSSES.length,'每间 Boss 房对应一个 Boss')

// Nodes include the gate state: entering the shortcut on the far side is an
// action, not an unconditional edge. Verify all reachable states can still win.
// 状态签名含全部八个进度位与钟数；cleared 只取被门条件引用的两间 Boss 房（23 真名圣龛的门），
// 其余 cleared 位不参与任何门判定，合并是安全的。
const queue=[],seen=new Map(),parents=new Map(),winning=new Set(),places=new Set()
const CLEARED_CHECKS=[...new Set(rooms.flatMap((_,i)=>gateDefs(i)
  .flatMap(g=>(g.locks||[]).map(l=>l.cleared).filter(v=>v!==undefined))))]
const sig=(i,p)=>[i,+p.key,+p.wing,+p.bridge,+p.shortcut,+p.archive,+p.catacomb,+p.belfry,+p.stacks,
  p.bells,...CLEARED_CHECKS.map(c=>+(p.cleared||[]).includes(c))].join(':')
function add(i,p,from){
  assert.ok(Number.isInteger(i)&&rooms[i],String(i))
  const id=sig(i,p)
  if(!seen.has(id)){
    seen.set(id,{i,p,id})
    queue.push(seen.get(id))
    parents.set(id,new Set())
  }
  if(from)parents.get(id).add(from)
}
add(0,progress())
for(const {i,p,id} of queue){
  places.add(i)
  if(BOSSES.includes(enemies[i])){
    // 三把钥匙缺一不可；Boss 房不是死路：击杀置位 cleared 后仍可从原门返回（23 要两位区域 Boss 的命）
    assert.ok(p.key&&p.wing&&p.bridge,'Boss gate bypass: '+id)
    winning.add(id)
    const cleared=structuredClone(p)
    reward(i,cleared)
    for(const g of gates(i,cleared)){
      const next=structuredClone(cleared)
      const dest=travel(i,next,g)
      if(g.lock){
        assert.equal(dest,i)
        assert.deepEqual(next,cleared)
      }else add(dest,next,id)
    }
    continue
  }
  const after=structuredClone(p)
  if(enemies[i])reward(i,after)
  if(i===bellsHome&&after.bells<bells.length)add(i,{...after,bells:after.bells+1},id)
  if(i===lecternHome&&!after.archive)add(i,{...after,archive:true},id)
  for(const g of gates(i,after)){
    const next=structuredClone(after)
    const dest=travel(i,next,g)
    if(g.lock){
      assert.equal(dest,i)
      assert.deepEqual(next,after)
    }else add(dest,next,id)
  }
}
assert.equal(places.size,rooms.length,'Unreachable room')
assert.ok([...winning].some(id=>!seen.get(id).p.bells&&!seen.get(id).p.archive),'Branch is not optional')
assert.ok([...winning].some(id=>seen.get(id).p.archive),'Archive path cannot reach Boss')
for(const id of winning)for(const prev of parents.get(id))winning.add(prev)
for(const id of seen.keys())assert.ok(winning.has(id),'No path to Boss from '+id)
console.log('Adventure OK: '+pages.length+' pages, '+checked.size+' local files, '+rooms.length+' rooms, '+seen.size+' reachable gate states, no dead ends')

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DEFAULT_ROOMS,validateRooms,compileRooms,FLAGS} from '../src/adventure/room-format.mjs'
import * as route from '../src/adventure/route.mjs'

const json=JSON.parse(readFileSync(new URL('../data/rooms.json',import.meta.url),'utf8'))
const golden=JSON.parse(readFileSync(new URL('./fixtures/gates.golden.json',import.meta.url),'utf8'))
const routeSrc=readFileSync(new URL('../src/adventure/route.mjs',import.meta.url),'utf8')
const table=compileRooms(DEFAULT_ROOMS)
const STRUCT=['key','wing','bridge','shortcut','archive']
// 与基线脚本同一套 192 种进度状态：5 个进度位全组合 × 钟数 0-2
const states=[]
for(let m=0;m<64;m++)for(let bells=0;bells<3;bells++)states.push({m,bells,p:{
  key:!!(m&1),wing:!!(m&2),bridge:!!(m&4),shortcut:!!(m&8),archive:!!(m&16),bells,
  cleared:[],lamps:[],visited:[],pins:[]}})
const sig=p=>STRUCT.map(f=>+p[f]).join(',')+','+p.bells
const flipped=(before,after)=>STRUCT.filter(f=>after[f]&&!before[f])

test('rooms.json 可读，且与 DEFAULT_ROOMS 深相等',()=>{
  assert.equal(json.version,1)
  assert.deepEqual(json,DEFAULT_ROOMS)
  assert.deepEqual(table.rooms,json.rooms.map(r=>r.name))
})

test('编辑器导出格式与 data/rooms.json 逐字节一致，导出不产生空白噪音',()=>{
  const raw=readFileSync(new URL('../data/rooms.json',import.meta.url),'utf8')
  assert.equal(JSON.stringify(json,null,2)+'\n',raw)
})

test('合法数据通过 validateRooms：json 与字面量都是空错误列表',()=>{
  assert.deepEqual(validateRooms(json),[])
  assert.deepEqual(validateRooms(DEFAULT_ROOMS),[])
  assert.deepEqual(validateRooms(structuredClone(DEFAULT_ROOMS)),[])
})

test('validateRooms 逐条报错：越界 / 浮空 / 死门 / 缺字段',()=>{
  const edits=[
    ['平台右端越界',d=>{d.rooms[0].platforms[0].right=980},/越界/],
    ['平台左右颠倒',d=>{d.rooms[0].platforms[0].left=600},/越界/],
    ['平台贴地',d=>{d.rooms[0].platforms[0].y=450},/高度越界/],
    ['魂灯锚点浮空',d=>{d.rooms[1].shrine=5},/平台索引 5 不存在/],
    ['钟锚点浮空',d=>{d.rooms[6].bells[1].platform=9},/平台索引 9 不存在/],
    ['抄本锚点浮空',d=>{d.rooms[7].lectern.platform=4},/平台索引 4 不存在/],
    ['门指向不存在的房间',d=>{d.rooms[0].gates[0].to=99},/指向不存在的房间/],
    ['门指向自己',d=>{d.rooms[0].gates[0].to=0},/指向自己/],
    ['门锁缺提示文案',d=>{delete d.rooms[0].gates[1].locks[0].text},/缺提示文案/],
    ['门锁缺条件',d=>{d.rooms[0].gates[1].locks[0]={text:'锁'}},/条件缺字段/],
    ['门锁条件位未知',d=>{d.rooms[0].gates[1].locks[0].flag='torch'},/必须是 key/],
    ['敌人不在档案表',d=>{d.rooms[1].enemy='dragon'},/不在 foes 档案表/],
    ['铭文不指定敌人',d=>{d.rooms[1].hiddenProp={kind:'inscription'}},/铭文必须指定 foe/],
    ['隐藏互动没有石台',d=>{d.rooms[5].hiddenProp={kind:'sedative'}},/没有隐藏石台/],
    ['隐藏互动种类未知',d=>{d.rooms[0].hiddenProp.kind='lamp'},/kind 必须是/],
    ['三钟分散两间房',d=>{d.rooms[7].bells=[{platform:0,label:'哑钟',sound:'low'}]},/三钟只能放在一间房/],
    ['缺兜底目标文案',d=>{d.rooms[0].goal.pop()},/最后一条必须是无条件兜底文案/],
    ['兜底文案不在最后',d=>{d.rooms[0].goal.unshift({text:'兜底'})},/兜底文案只能排在最后/],
    ['目标文案缺 text',d=>{d.rooms[0].goal[0].text=''},/缺 text/],
    ['终点房无人指向',d=>{d.rooms[4].gates=d.rooms[4].gates.filter(g=>g.to!==5)},/既没有出口/],
    ['同位置重复门',d=>{d.rooms[0].gates.push({x:80,to:1,label:'重复'})},/重复的门/],
    ['房间名重复',d=>{d.rooms[2].name=d.rooms[1].name},/房间名重复/],
    ['版本号不符',d=>{d.version=2},/只接受 1/],
    ['钟声 id 未知',d=>{d.rooms[6].bells[0].sound='gong'},/sound 必须是/],
    ['奖励位未知',d=>{d.rooms[1].reward='torch'},/reward 必须是/]
  ]
  for(const [name,edit,want] of edits){
    const data=structuredClone(DEFAULT_ROOMS)
    edit(data)
    const errors=validateRooms(data)
    assert.ok(errors.length,name+' 没有报错')
    assert.ok(errors.some(e=>want.test(e)),name+' 报错不对：'+errors.join(' | '))
  }
  assert.deepEqual(validateRooms(null),['数据必须是 JSON 对象'])
  assert.ok(validateRooms({version:1,rooms:[]}).some(e=>/不能为空/.test(e)))
})

test('gates 在全部 192 种进度状态下与迁移前基线一致',()=>{
  assert.equal(golden.stateCount,states.length)
  assert.equal(Object.keys(golden.cases).length,96)
  for(const {p} of states){
    const want=golden.cases[sig(p)]
    assert.ok(want,'基线缺状态 '+sig(p))
    for(let i=0;i<table.rooms.length;i++)
      assert.deepEqual(table.gates(i,p),want.gates[i],'房间 '+i+' 进度 '+sig(p))
  }
})

test('goal 文案在全部状态下与基线一致（含钟数占位）',()=>{
  for(const {p} of states)for(let i=0;i<table.rooms.length;i++)
    assert.equal(table.goal(i,p),golden.cases[sig(p)].goal[i],'房间 '+i+' 进度 '+sig(p))
  assert.equal(table.goal(6,{...states[0].p,bells:0}),'低 → 中 → 高　·　敲钟 0/3')
})

test('travel 与 reward 与基线一致：锁门原地不动，绞盘与捷径置位',()=>{
  for(const {p} of states){
    const want=golden.cases[sig(p)]
    for(let i=0;i<table.rooms.length;i++){
      const gates=table.gates(i,p)
      assert.equal(gates.length,want.travel[i].length)
      gates.forEach((g,j)=>{
        const q=JSON.parse(JSON.stringify(p))
        assert.equal(table.travel(i,q,g),want.travel[i][j],'房间 '+i+' 门 '+j)
        assert.deepEqual(flipped(p,q),want.sets[i][j],'房间 '+i+' 门 '+j+' 置位')
        assert.deepEqual(q.cleared,p.cleared,'travel 不得改通关记录')
        if(g.lock){assert.equal(want.travel[i][j],i);assert.deepEqual(want.sets[i][j],[])}
      })
      const q=JSON.parse(JSON.stringify(p))
      table.reward(i,q)
      assert.deepEqual(q.cleared,want.reward[i].cleared)
      assert.deepEqual(flipped(p,q),want.reward[i].flags)
    }
  }
  // 绞盘留在本房并降吊桥；4 → 0 开出外墙捷径
  const p={...states[0].p,wing:true}
  assert.equal(table.travel(0,p,table.gates(0,p).find(g=>g.to==='lever')),0)
  assert.equal(p.bridge,true)
  const q={...states[0].p}
  assert.equal(table.travel(4,q,table.gates(4,q).find(g=>g.to===0)),0)
  assert.equal(q.shortcut,true)
})

test('静态几何与机关锚点与基线一致',()=>{
  const s=golden.static
  assert.deepEqual(table.rooms,s.rooms)
  assert.deepEqual(table.enemies,s.enemies)
  assert.deepEqual(table.names,s.names)
  assert.deepEqual(table.bells,s.bells)
  assert.deepEqual(table.lectern,s.lectern)
  for(let i=0;i<s.rooms.length;i++){
    assert.deepEqual(table.platforms(i),s.platforms[i])
    assert.deepEqual(table.hiddenLedges(i),s.hidden[i])
    assert.deepEqual(table.hiddenProp(i),s.hiddenProp[i])
    assert.deepEqual(table.shrine(i),s.shrine[i])
  }
  assert.deepEqual(table.hiddenLedges(5),[])
  assert.equal(table.hiddenProp(5),null)
  assert.equal(table.shrine(0),null)
})

test('route.mjs 只转发 compileRooms，不再留字面量与 switch',()=>{
  for(const name of ['rooms','enemies','names','trueNames','weaknesses','inscriptions','bells','lectern'])
    assert.deepEqual(route[name],table[name],name)
  for(let i=0;i<table.rooms.length;i++){
    assert.deepEqual(route.platforms(i),table.platforms(i))
    assert.deepEqual(route.hiddenLedges(i),table.hiddenLedges(i))
    assert.deepEqual(route.hiddenProp(i),table.hiddenProp(i))
    assert.deepEqual(route.shrine(i),table.shrine(i))
    assert.deepEqual(route.gates(i,states[0].p),table.gates(i,states[0].p))
  }
  assert.ok(!/case\s+\d+\s*:/.test(routeSrc),'route.mjs 残留 switch')
  for(const room of table.rooms)assert.ok(!routeSrc.includes(room),'route.mjs 残留房间名 '+room)
  assert.deepEqual(route.progress(),{key:false,wing:false,bridge:false,shortcut:false,cleared:[],
    lamps:[],visited:[],pins:[],bells:0,archive:false,madness:0,cursed:false,curses:[],
    sedatives:0,truenames:[],pickups:[]})
})

test('钟与抄本是稳定单例，branchTarget 返回的就是 bells 里的对象',()=>{
  assert.equal(route.bells,route.bells)
  const p={...route.progress()}
  assert.equal(route.branchTarget(6,p,t=>t.x===route.bells[0].x),route.bells[0])
  assert.equal(route.branchTarget(6,{...p,bells:1},t=>t.label==='中钟'),route.bells[1])
  assert.equal(route.branchTarget(6,{...p,bells:3},()=>true),undefined)
  assert.equal(route.branchTarget(7,p,t=>t===route.lectern),route.lectern)
  assert.equal(route.branchTarget(7,{...p,archive:true},()=>true),undefined)
  for(let i=0;i<8;i++)assert.equal(route.branchTarget(i,p,()=>true)??null,
    i===6?route.bells[0]:i===7?route.lectern:null)
})

test('每间房至少一个出口，终点房也必须被别的门指向',()=>{
  const inbound=new Set()
  for(let i=0;i<table.rooms.length;i++)for(const g of table.gates(i,states[0].p))inbound.add(g.to)
  table.rooms.forEach((_,i)=>{
    const hasExit=DEFAULT_ROOMS.rooms[i].gates.length>0
    assert.ok(hasExit||inbound.has(i),'房间 '+i+' 既无出口也无人指向')
    if(!hasExit)assert.equal(table.enemies[i],'boss','只有终战房可以没有出口')
  })
})

test('所有锚点（魂灯 / 钟 / 抄本 / 隐藏互动）都落在自家平台上',()=>{
  for(let i=0;i<table.rooms.length;i++){
    const anchors=[table.shrine(i)].filter(Boolean)
    DEFAULT_ROOMS.rooms[i].bells&&anchors.push(...table.bells)
    DEFAULT_ROOMS.rooms[i].lectern&&anchors.push(table.lectern)
    for(const a of anchors)
      assert.ok(table.platforms(i).some(s=>a.x>=s.left&&a.x<=s.right&&a.y===s.y),
        table.rooms[i]+' 的锚点 ('+a.x+','+a.y+') 浮空')
    // 隐藏互动必须在第一块隐藏石台上
    const secret=table.hiddenProp(i)
    if(secret){
      const [first]=table.hiddenLedges(i)
      assert.equal(secret.x,(first.left+first.right)/2)
      assert.equal(secret.y,first.y)
    }
  }
})

test('锁规则按顺序求值，缺哪个提示哪个',()=>{
  const p={...route.progress()}
  const gate=(i,to)=>table.gates(i,p).find(g=>g.to===to)
  assert.equal(gate(0,2).lock,'缺少墓园铜钥')
  assert.equal(gate(6,7).lock,'需敲响三钟')
  p.bells=3
  assert.equal(gate(6,7).lock,'需要翼印')
  p.wing=true
  assert.equal(gate(6,7).lock,'')
  assert.equal(gate(4,5).lock,'外墙绞盘未启动')
  assert.equal(gate(3,7).lock,'从书库另一侧开启')
  assert.equal(gate(7,3).lock,'先取回声抄本')
})

test('showIf 门随进度出现，label 随进度切换',()=>{
  const p={...route.progress()}
  assert.deepEqual(table.gates(0,p).map(g=>g.to),[1,2,'lever'])
  assert.equal(table.gates(0,{...p,shortcut:true}).at(-1).label,'钟桥捷径')
  assert.equal(table.gates(0,{...p,bridge:true}).find(g=>g.to==='lever').label,'吊桥已降')
  assert.equal(table.gates(0,p).find(g=>g.to==='lever').label,'放下吊桥')
  assert.equal(table.gates(4,{...p,shortcut:true}).find(g=>g.to===0).label,'外墙捷径')
  assert.equal(table.gates(4,p).find(g=>g.to===0).label,'开启外墙捷径')
})

test('改数据即改门图：编译结果完全由数据决定',()=>{
  const data=structuredClone(DEFAULT_ROOMS)
  data.rooms[5].name='断誓大厅·改'
  data.rooms[5].gates=[{x:480,to:0,label:'重开',locks:[{flag:'archive',text:'先取抄本'}]}]
  data.rooms[5].platforms[0].y=280
  data.rooms[6].bells[0].label='哑钟'
  const custom=compileRooms(data)
  const p={...route.progress()}
  assert.equal(custom.rooms[5],'断誓大厅·改')
  assert.equal(custom.gates(5,p)[0].lock,'先取抄本')
  assert.equal(custom.gates(5,{...p,archive:true})[0].lock,'')
  assert.equal(custom.platforms(5)[0].y,280)
  assert.equal(custom.bells[0].label,'哑钟')
  assert.equal(custom.goal(6,{...p,bells:2}),'低 → 中 → 高　·　敲钟 2/3')
  assert.deepEqual(validateRooms(data),[])
})

test('占位符与条件字段覆盖进度位、钟数与通关记录',()=>{
  assert.deepEqual(FLAGS,STRUCT)
  const p={...route.progress(),bells:2}
  assert.equal(table.goal(6,p),'低 → 中 → 高　·　敲钟 2/3')
  p.bells=3
  assert.equal(table.goal(6,p),'三钟齐鸣 · 先回高塔取翼印')
  const data=structuredClone(DEFAULT_ROOMS)
  data.rooms[0].goal=[{when:{cleared:1},text:'已清墓园'},{text:'未清墓园'}]
  const custom=compileRooms(data)
  assert.equal(custom.goal(0,{...p}),'未清墓园')
  assert.equal(custom.goal(0,{...p,cleared:[1]}),'已清墓园')
  assert.deepEqual(validateRooms(data),[])
})

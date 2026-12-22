// 关卡编辑器：只产出 data/rooms.json 同格式 JSON；所有校验走 validateRooms，
// 所有门 / 文案预览走 compileRooms —— 编辑器与游戏共用同一份解释器，不留第二套规则。
import {DEFAULT_ROOMS,validateRooms,compileRooms,conditionMet,FLAGS,SOUNDS,SECRET_KINDS,
  REGIONS,TYPES,BACKGROUNDS,SCENES,TRACKS,MAP} from './room-format.mjs'

const KEY='rooms-editor-draft-v1'
const FLAG_TEXT={key:'铜钥',wing:'翼印',bridge:'吊桥',shortcut:'捷径',archive:'抄本',
  catacomb:'墓穴吊闸',belfry:'钟腹绞轮',stacks:'书架暗门'}
const KIND_TEXT={sedative:'拾取镇定剂',inscription:'读真名铭文'}
const COND_TEXT={flag:'需要进度位',not:'缺少进度位',bells:'钟数 ≥',bellsBelow:'钟数 <',cleared:'已清空房间'}
const REGION_TEXT=REGIONS.map(r=>[r.id,r.name])
const TYPE_TEXT=TYPES.map(t=>[t.id,t.name])
const SCENE_TEXT=SCENES.map(s=>[s,s])
const TRACK_TEXT=TRACKS.map(t=>[t,t])
const $=selector=>document.querySelector(selector)
const canvas=$('canvas'),ctx=canvas.getContext('2d')
const clone=o=>JSON.parse(JSON.stringify(o))
let draft,room=0,sel=null,drag=null,notice=''
const preview={key:false,wing:false,bridge:false,shortcut:false,archive:false,catacomb:false,belfry:false,stacks:false,
  bells:0,cleared:[],lamps:[],visited:[],pins:[]}

function el(tag,props,...kids){
  const node=document.createElement(tag)
  for(const [k,v] of Object.entries(props||{})){
    if(v===undefined||v===null)continue
    if(k==='class')node.className=v
    else if(k==='text')node.textContent=v
    else if(k.startsWith('on'))node.addEventListener(k.slice(2),v)
    else node.setAttribute(k,v)
  }
  for(const kid of kids.flat(Infinity))node.append(kv(kid))
  return node
}
const kv=kid=>kid===undefined||kid===null?document.createTextNode(''):kid.nodeType?kid:document.createTextNode(kid)
function options(list,now){
  return list.map(([value,text])=>el('option',{value,selected:String(value)===String(now)?'':null},text))
}
function pick(list,now,onPick){
  const box=el('select',{onchange:e=>onPick(e.target.value)},options(list,now))
  return box
}
function field(label,...controls){
  return el('div',{class:'row'},el('label',{text:label}),...controls)
}
function box(title,...kids){
  return el('section',{},el('h3',{text:title}),...kids)
}
// 受控数字框：改完才提交，避免每敲一位就重绘
function number(label,value,onCommit,step=1,min=0,max=960){
  return field(label,el('input',{type:'number',step,min,max,value,
    onchange:e=>{const v=Number(e.target.value);if(Number.isFinite(v))onCommit(v)}}))
}
function text(label,value,onCommit){
  return field(label,el('input',{type:'text',value,onchange:e=>onCommit(e.target.value)}))
}
const current=()=>draft.rooms[room]

// ---------- 草稿 ----------
function load(){
  try{
    const raw=localStorage.getItem(KEY)
    if(!raw)return clone(DEFAULT_ROOMS)
    const data=JSON.parse(raw)
    if(validateRooms(data).length)notice='草稿已损坏，已回退到内置数据'
    else{notice='已恢复上次草稿';return data}
  }catch(e){notice='草稿读取失败，已回退到内置数据'}
  return clone(DEFAULT_ROOMS)
}
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(draft))}
  catch(e){$('#draft').textContent='草稿写入失败（localStorage 不可用），仍可导出文件'}
}
function commit(){save();render()}
function render(){renderRooms();renderInspector();renderIssues();draw()}

// ---------- 左侧房间列表 ----------
function renderRooms(){
  const nav=$('#rooms')
  nav.replaceChildren(el('h2',{text:'房间 '+draft.rooms.length+' 间'}))
  draft.rooms.forEach((r,i)=>{
    const tags=[]
    if(r.type==='boss')tags.push('Boss')
    if(r.bells&&r.bells.length)tags.push('三钟')
    if(r.lectern)tags.push('抄本')
    if(r.shrine!==undefined&&r.shrine!==null)tags.push('魂灯')
    const type=TYPE_TEXT.find(([id])=>id===r.type)?.[1]||''
    nav.append(el('button',{class:i===room?'on':'',
      onclick:()=>{room=i;sel=null;render()}},
      el('small',{text:i}),r.name||'（未命名）',
      el('span',{class:'sub'},type),tags.length?el('em',{text:tags.join('·')}):''))
  })
  nav.append(el('button',{onclick:()=>{
    // 新房间：区域 / 房型 / 背景 / 场景 / 配乐 / 地图位六个必填项给默认值，地图位取第一格空位
    draft.rooms.push({name:'新房间',region:REGION_TEXT[0][0],type:'combat',
      background:BACKGROUNDS[0],scene:SCENES[0],music:TRACKS[0],map:freeCell(),
      enemy:null,platforms:[{left:400,right:560,y:320}],hidden:[],
      gates:[{x:880,to:0,label:'返回'}],goal:[{text:'探索'}]})
    room=draft.rooms.length-1;sel=null;commit()
  }},'+ 新增房间'))
}
function freeCell(){
  const used=new Set(draft.rooms.map(r=>Array.isArray(r.map)?r.map.join(','):null))
  for(let y=0;y<MAP.rows;y++)for(let x=0;x<MAP.cols;x++)
    if(!used.has(x+','+y))return [x,y]
  return [0,0]
}

// ---------- 右侧属性面板 ----------
function conditionEditor(cond,onCommit,optional){
  const keys=cond&&typeof cond==='object'?Object.keys(cond).filter(k=>k!=='text'):[]
  const type=typeof cond==='string'?'flag':keys[0]||''
  const value=typeof cond==='string'?cond:cond?cond[type]:''
  const wrap=el('span',{class:'cond'})
  const valueBox=()=>{
    const list=type==='flag'||type==='not'?FLAGS.map(f=>[f,FLAG_TEXT[f]])
      :type==='cleared'?draft.rooms.map((r,i)=>[i,i+' '+r.name])
      :Array.from({length:(draft.rooms.find(r=>r.bells&&r.bells.length)?.bells.length||3)+1},(_,i)=>[i,i])
    return pick(type?list:[['','']],value,v=>{
      if(!type||v===''||v===null)return
      onCommit({[type]:type==='cleared'||type.startsWith('bells')?Number(v):v})
    })
  }
  const typeBox=pick(optional?[['','（无条件）'],...Object.entries(COND_TEXT).map(([k,v])=>[k,v])]
    :Object.entries(COND_TEXT).map(([k,v])=>[k,v]),type,v=>{
    if(v&&!COND_TEXT[v])return
    onCommit(v?{[v]:v==='flag'||v==='not'?FLAGS[0]:0}:null)
  })
  wrap.append(typeBox,type?valueBox():el('span',{text:'—'}))
  return wrap
}
function lockEditor(gate){
  const list=el('div',{})
  const paint=()=>{
    list.replaceChildren()
    ;(gate.locks||[]).forEach((lock,i)=>{
      list.append(el('div',{class:'row'},
        conditionEditor(lock,v=>{gate.locks[i]={...v,text:lock.text};commit()},false),
        el('input',{type:'text',value:lock.text||'',placeholder:'锁门提示',
          onchange:e=>{gate.locks[i].text=e.target.value;commit()}}),
        el('button',{class:'mini',onclick:()=>{gate.locks.splice(i,1);commit()}},'×')))
    })
  }
  paint()
  return el('div',{},list,el('button',{class:'mini',onclick:()=>{
    gate.locks=gate.locks||[];gate.locks.push({flag:FLAGS[0],text:'缺少条件'});commit()
  }},'+ 新增锁规则'))
}
function goalEditor(r){
  const wrap=el('div',{})
  wrap.append(el('p',{class:'hint',text:'自上而下第一条命中的生效；最后一条必须无条件（兜底文案）。'}))
  r.goal.forEach((rule,i)=>{
    wrap.append(el('div',{class:'row'},
      conditionEditor(rule.when,v=>{
        if(v)rule.when=v
        else if(i===r.goal.length-1)delete rule.when
        commit()
      },i===r.goal.length-1),
      el('input',{type:'text',value:rule.text,onchange:e=>{rule.text=e.target.value;commit()}}),
      i===r.goal.length-1?null:el('button',{class:'mini',onclick:()=>{r.goal.splice(i,1);commit()}},'×')))
  })
  wrap.append(el('button',{class:'mini',onclick:()=>{
    r.goal.splice(Math.max(0,r.goal.length-1),0,{when:{flag:FLAGS[0]},text:'新目标'})
    commit()
  }},'+ 新增条件文案'))
  return wrap
}
// 魂灯庇护（Boss 房的 ward 表）：选项 = 同区域带 shrine 的房间，与 validateRooms 的判据一致。
// 已写进 ward 却不合规的房号照样列出来（标「无魂灯 / 异区域」），否则错误数据在面板里没地方改。
// 清空时：Boss 房保留 ward: []（校验会报「必须是非空的魂灯房间号数组」），非 Boss 房直接删字段。
function wardEditor(r){
  const now=Array.isArray(r.ward)?r.ward:[]
  const choices=[]
  draft.rooms.forEach((o,i)=>{
    if(o&&o.region===r.region&&Number.isInteger(o.shrine))choices.push([i,i+' · '+o.name])
  })
  const legal=new Set(choices.map(([i])=>i))
  now.forEach(v=>{
    if(legal.has(v))return
    const o=draft.rooms[v]
    choices.push([v,v+' · '+(o?o.name:'（房间不存在）')+'（'+
      (!o?'房间不存在':!Number.isInteger(o.shrine)?'无魂灯':o.region!==r.region?'异区域':'不可选')+'）'])
  })
  const put=next=>{
    if(next.length)r.ward=next
    else if(r.type==='boss')r.ward=[]
    else delete r.ward
    commit()
  }
  return el('div',{},field('魂灯庇护',el('div',{class:'checks'},
    ...choices.map(([i,name])=>el('label',{class:'check'},
      el('input',{type:'checkbox',value:i,checked:now.includes(i)?'':null,
        onchange:e=>{
          const rest=now.filter(x=>x!==i)
          put(e.target.checked?[...rest,i].sort((a,b)=>a-b):rest)
        }}),name)))),
    el('p',{class:'hint',text:'Boss 房必填：列表里的魂灯全亮才抵挡得住该 Boss 一击；只能选同区域带魂灯的房间，留空校验会报错。'}))
}
function renderInspector(){
  const panel=$('#inspector'),r=current()
  panel.replaceChildren(el('h2',{text:'属性 · 房间 '+room}))
  panel.append(box('房间',text('名称',r.name,v=>{r.name=v;commit()}),
    field('区域',pick(REGION_TEXT,r.region,v=>{r.region=v;commit()})),
    field('房型',pick(TYPE_TEXT,r.type,v=>{r.type=v;commit()})),
    field('背景图集',pick(BACKGROUNDS.map(b=>[b,b]),r.background,v=>{r.background=v;commit()})),
    field('矢量场景',pick(SCENE_TEXT,r.scene,v=>{r.scene=v;commit()})),
    field('配乐',pick(TRACK_TEXT,r.music,v=>{r.music=v;commit()})),
    field('地图位',number('列',r.map?.[0]??0,v=>{r.map=[v,r.map?.[1]??0];commit()},1,0,MAP.cols-1),
      number('行',r.map?.[1]??0,v=>{r.map=[r.map?.[0]??0,v];commit()},1,0,MAP.rows-1)),
    el('p',{class:'hint',text:'手札地图 '+MAP.cols+' 列 × '+MAP.rows+' 行，格子互不重叠；图集按房号奇偶取上下幅。'}),
    field('敌人',pick([['','无敌人'],...Object.entries(draft.foes).map(([id,f])=>[id,f.name])],r.enemy??'',
      v=>{r.enemy=v||null;commit()})),
    field('通关奖励',pick([['','无'],...FLAGS.map(f=>[f,FLAG_TEXT[f]])],r.reward??'',
      v=>{if(v)r.reward=v;else delete r.reward;commit()})),
    field('魂灯',pick([['','无'],...current().platforms.map((a,i)=>[i,'石台 '+(i+1)])],r.shrine??'',
      v=>{if(v==='')delete r.shrine;else r.shrine=Number(v);commit()})),
    // 魂灯庇护只有 Boss 房用得上；非 Boss 房仅在残留 ward（校验报错）时显示，方便清掉
    r.type==='boss'||r.ward!==undefined&&r.ward!==null?wardEditor(r):'',
    field('隐藏互动',pick([['','无'],...SECRET_KINDS.map(k=>[k,KIND_TEXT[k]])],r.hiddenProp?r.hiddenProp.kind:'',
      v=>{if(!v)delete r.hiddenProp;else r.hiddenProp={kind:v,foe:v==='inscription'?Object.keys(draft.foes)[0]:undefined};commit()}),
      r.hiddenProp&&r.hiddenProp.kind==='inscription'
        ?field('铭文敌种',pick(Object.entries(draft.foes).map(([id,f])=>[id,f.trueName]),r.hiddenProp.foe||'',
          v=>{r.hiddenProp.foe=v;commit()})):''),
    el('p',{class:'hint',text:'互动固定落在第一块隐藏石台上（虚线台）。'}),
    field('三钟',el('button',{class:'mini',onclick:()=>{
      draft.rooms.forEach(o=>{if(o!==r)delete o.bells})
      // 平台不够时先落在最后一块上，剩下的交给校验提示
      const seat=i=>Math.min(i,Math.max(0,r.platforms.length-1))
      r.bells=r.bells||[{platform:seat(0),label:'低钟',sound:'low'},
        {platform:seat(1),label:'中钟',sound:'mid'},{platform:seat(2),label:'高钟',sound:'high'}]
      commit()
    }},'三钟放在这间房'),r.bells?el('button',{class:'mini',onclick:()=>{delete r.bells;commit()}},'移除'):''),
    ...(r.bells?r.bells.map((b,i)=>field('钟 '+(i+1),
      el('input',{type:'text',value:b.label,onchange:e=>{b.label=e.target.value;commit()}}),
      pick(SOUNDS.map(s=>[s,s]),b.sound,v=>{b.sound=v;commit()}),
      pick(current().platforms.map((a,j)=>[j,'石台 '+(j+1)+' y'+a.y]),b.platform,v=>{b.platform=Number(v);commit()}),
      el('button',{class:'mini',onclick:()=>{r.bells.splice(i,1);commit()}},'×'))):[]),
    field('抄本',el('button',{class:'mini',onclick:()=>{
      draft.rooms.forEach(o=>{if(o!==r)delete o.lectern})
      r.lectern=r.lectern||{platform:Math.max(0,r.platforms.length-1),label:'取回声抄本'}
      commit()
    }},'抄本放在这间房'),r.lectern?el('button',{class:'mini',onclick:()=>{delete r.lectern;commit()}},'移除'):''),
    ...(r.lectern?[field('抄本',el('input',{type:'text',value:r.lectern.label,
      onchange:e=>{r.lectern.label=e.target.value;commit()}}),
      pick(current().platforms.map((a,j)=>[j,'石台 '+(j+1)+' y'+a.y]),r.lectern.platform,
        v=>{r.lectern.platform=Number(v);commit()}))]:[]),
    el('p',{class:'hint',text:'全表只允许一间房有三钟、一间房有抄本（见下方校验）。'})))
  // 石台与隐藏石台
  panel.append(box('石台',
    el('ul',{class:'list'},
      ...r.platforms.map((a,i)=>el('li',{},'石台 '+(i+1)+'　x'+a.left+'–'+a.right+'　y'+a.y)),
      ...r.hidden.map((a,i)=>el('li',{},'隐藏 '+(i+1)+'　x'+a.left+'–'+a.right+'　y'+a.y))),
    el('button',{class:'mini',onclick:()=>{
      r.platforms.push({left:400,right:560,y:320});sel={kind:'platform',index:r.platforms.length-1};commit()
    }},'+ 石台'),
    el('button',{class:'mini',onclick:()=>{
      r.hidden.push({left:400,right:500,y:280});sel={kind:'hidden',index:r.hidden.length-1};commit()
    }},'+ 隐藏石台'),
    el('p',{class:'hint',text:'离地 ≤150 单跳可达；更高的台需要翼印二段跳。'})))
  if(sel&&(sel.kind==='platform'||sel.kind==='hidden')){
    const a=sel.kind==='platform'?r.platforms[sel.index]:r.hidden[sel.index]
    if(a)panel.append(box((sel.kind==='platform'?'石台 ':'隐藏石台 ')+(sel.index+1),
      number('左端',a.left,v=>{a.left=Math.min(v,a.right-8);commit()},1,0,draft.bounds.width),
      number('右端',a.right,v=>{a.right=Math.max(v,a.left+8);commit()},1,0,draft.bounds.width),
      number('高度 y',a.y,v=>{a.y=v;commit()},1,draft.bounds.minY+1,draft.bounds.ground-1),
      el('p',{class:'hint',text:'宽 '+Math.round(a.right-a.left)+' px　离地 '+Math.round(draft.bounds.ground-a.y)+' px'}),
      el('button',{class:'mini',onclick:()=>{removeLedge(sel.index)}},'删除这块')))
  }
  // 门
  panel.append(box('门',
    el('ul',{class:'list'},...r.gates.map((g,i)=>el('li',{},
      el('button',{class:'mini',onclick:()=>{sel={kind:'gate',index:i};render()}},
        'x'+g.x+' → '+(g.to==='lever'?'绞盘':g.to+' '+draft.rooms[g.to]?.name)+'　'+labelNow(g))))),
    el('button',{class:'mini',onclick:()=>{
      // 新门落在还没被占用的位置，避免一落地就和已有门重叠
      const used=new Set(r.gates.map(g=>g.x))
      const x=[880,480,240,640,720,80,960].find(v=>!used.has(v))??880
      r.gates.push({x,to:room===0?1:0,label:'新路'});sel={kind:'gate',index:r.gates.length-1};commit()
    }},'+ 门')))
  if(sel&&sel.kind==='gate'&&r.gates[sel.index]){
    const g=r.gates[sel.index]
    panel.append(box('门 '+(sel.index+1),
      number('位置 x',g.x,v=>{g.x=v;commit()},1,0,draft.bounds.width),
      field('高度',pick([['','地面 '+draft.bounds.ground],
        ...r.platforms.map((a,i)=>[a.y,'石台 '+(i+1)+' · y'+a.y])],g.y??'',
        v=>{if(v==='')delete g.y;else g.y=Number(v);commit()})),
      field('通往',pick([['lever','绞盘（本房机关）'],
        ...draft.rooms.map((o,i)=>[i,i+' '+o.name]).filter(([i])=>i!==room)],g.to,
        v=>{g.to=v==='lever'?'lever':Number(v);commit()})),
      typeof g.label==='string'
        ?text('文案',g.label,v=>{g.label=v;commit()})
        :text('默认文案',g.label.default,v=>{g.label.default=v;commit()}),
      field('切换文案',el('input',{type:'checkbox',checked:typeof g.label==='object',
        onchange:e=>{
          const on=e.target.checked
          if(on)g.label=typeof g.label==='string'?{default:g.label,done:g.label,when:'bridge'}:g.label
          else g.label=typeof g.label==='object'?(g.label.default??''):(g.label??'')
          commit()
        }}),
        typeof g.label==='object'?text('',g.label.done,v=>{g.label.done=v;commit()}):'',
        typeof g.label==='object'?conditionEditor(g.label.when,v=>{g.label.when=v;commit()},false):''),
      field('显示条件',conditionEditor(g.showIf,v=>{if(v)g.showIf=v;else delete g.showIf;commit()},true)),
      el('p',{class:'hint',text:'留空＝一直显示；填了就只在进度满足时出现（游戏里会隐藏这扇门）。'}),
      field('通过后置位',pick([['','无'],...FLAGS.map(f=>[f,FLAG_TEXT[f]])],g.set??'',
        v=>{if(v)g.set=v;else delete g.set;commit()})),
      el('p',{class:'hint',text:'绞盘必须留在本房：to 选绞盘时通过后不换房，只置位。'}),
      lockEditor(g),
      el('button',{class:'mini',onclick:()=>{r.gates.splice(sel.index,1);sel=null;commit()}},'删除这扇门')))
  }
  panel.append(box('目标文案',goalEditor(r)))
}
function labelNow(g){
  if(typeof g.label==='string')return g.label
  return conditionMet(g.label.when,preview)?g.label.done:g.label.default
}
function removeLedge(index){
  const r=current()
  const target=sel.kind
  if(target==='hidden')r.hidden.splice(index,1)
  else{
    r.platforms.splice(index,1)
    if(r.shrine===index)delete r.shrine
    else if(Number.isInteger(r.shrine)&&r.shrine>index)r.shrine--
    const fix=p=>{if(p.platform===index)p.platform=0;else if(p.platform>index)p.platform--}
    ;(r.bells||[]).forEach(fix)
    if(r.lectern)fix(r.lectern)
  }
  sel=null;commit()
}

// ---------- 校验信息 ----------
function renderIssues(){
  const box=$('#issues'),errors=validateRooms(draft)
  box.replaceChildren()
  if(!errors.length){
    const table=compileRooms(draft)
    let gates=0
    for(let i=0;i<table.rooms.length;i++)gates+=table.gates(i,preview).length
    box.append(el('p',{class:'ok'},'数据合法：'+table.rooms.length+' 间房、'+gates+' 扇门（按当前预览进度）、'+
      table.bells.length+' 口钟、'+(table.lectern?'1 份抄本':'无抄本')+'。'))
    return
  }
  box.append(el('p',{text:'数据有 '+errors.length+' 处问题，导出前请先修好：'}),
    el('ul',{},...errors.map(e=>el('li',{text:e}))))
}

// ---------- 画布 ----------
function bar(left,right,y,color,on,dashed){
  ctx.save()
  ctx.beginPath();ctx.rect(left,y,right-left,7)
  if(dashed){ctx.setLineDash([6,4]);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()}
  else{ctx.fillStyle=color;ctx.fill()}
  ctx.restore()
  if(on){
    ctx.fillStyle='#fff'
    ctx.strokeStyle='#fff'
    ctx.strokeRect(left-2,y-2,right-left+4,11)
    ctx.fillRect(left-4,y-1.5,8,8)
    ctx.fillRect(right-4,y-1.5,8,8)
  }
}
function glyph(x,y,text,color,shape,on){
  if(!Number.isFinite(x)||!Number.isFinite(y))return
  ctx.save()
  ctx.strokeStyle=color;ctx.lineWidth=1
  ctx.beginPath();ctx.moveTo(x,y-8);ctx.lineTo(x,y);ctx.stroke()
  ctx.translate(x,y-15);ctx.fillStyle=color
  if(shape==='diamond'){ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(8,0);ctx.lineTo(0,8);ctx.lineTo(-8,0);ctx.closePath();ctx.fill()}
  else if(shape==='square')ctx.fillRect(-7,-7,14,14)
  else{ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill()}
  if(on){ctx.strokeStyle='#fff';ctx.strokeRect(-11,-11,22,22)}
  ctx.fillStyle='#dbe4ef';ctx.font='12px "Noto Sans SC",sans-serif';ctx.textAlign='center'
  ctx.fillText(text,0,-14)
  ctx.restore()
}
function draw(){
  const b=draft.bounds,r=current(),W=b.width,H=b.height,G=b.ground
  ctx.clearRect(0,0,W,H)
  ctx.fillStyle='#0d1119';ctx.fillRect(0,0,W,H)
  ctx.fillStyle='#141d2b';ctx.fillRect(0,G,W,H-G)
  // 尺度参考：地面刻度与两条跳跃语言线
  ctx.strokeStyle='#1d2536';ctx.fillStyle='#5c6b80'
  ctx.font='10px monospace';ctx.textAlign='center'
  for(let x=0;x<=W;x+=80){
    ctx.beginPath();ctx.moveTo(x+.5,G);ctx.lineTo(x+.5,G-6);ctx.stroke()
    ctx.fillText(String(x),x,G+14)
  }
  for(const [y,note] of [[G-150,'单跳上限'],[G-250,'二段跳上限']]){
    ctx.setLineDash([4,6]);ctx.strokeStyle='#1d2536'
    ctx.beginPath();ctx.moveTo(0,y+.5);ctx.lineTo(W,y+.5);ctx.stroke();ctx.setLineDash([])
    ctx.textAlign='left';ctx.fillText(note,6,y-3);ctx.textAlign='center'
  }
  ctx.strokeStyle='#33415a';ctx.beginPath();ctx.moveTo(0,G+.5);ctx.lineTo(W,G+.5);ctx.stroke()
  const table=compileRooms(draft)
  const live=table.gates(room,preview)
  r.platforms.forEach((a,i)=>bar(a.left,a.right,a.y,'#7fd6c0',
    sel&&sel.kind==='platform'&&sel.index===i,false))
  r.hidden.forEach((a,i)=>bar(a.left,a.right,a.y,'#c58cff',
    sel&&sel.kind==='hidden'&&sel.index===i,true))
  const anchors=[]
  const shrine=table.shrine(room)
  if(shrine)anchors.push(['魂灯',shrine,'#ffc46b','diamond'])
  if(r.bells)table.bells.forEach((bell,i)=>anchors.push([(i+1)+'·'+bell.label,bell,'#ffc46b','circle']))
  if(r.lectern)anchors.push([r.lectern.label||'抄本',table.lectern,'#ffc46b','square'])
  const secret=table.hiddenProp(room)
  if(secret)anchors.push([KIND_TEXT[secret.kind]+(secret.foe?'·'+draft.foes[secret.foe]?.name:''),secret,'#e08cff','square'])
  for(const [text,at,color,shape] of anchors)glyph(at.x,at.y,text,color,shape,false)
  r.gates.forEach((g,i)=>{
    const on=sel&&sel.kind==='gate'&&sel.index===i
    const found=live.find(o=>o.x===g.x&&String(o.to)===String(g.to))
    const y=g.y??G,x=g.x,color=found?(found.lock?'#ff6b6b':'#7fd6c0'):'#5c6b80'
    const head=x<W/2?-1:1
    ctx.save()
    if(!found)ctx.setLineDash([5,4])
    ctx.strokeStyle=color;ctx.lineWidth=on?3:2
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-30);ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle=color
    ctx.beginPath();ctx.moveTo(x,y-38);ctx.lineTo(x+head*9,y-27);ctx.lineTo(x-head*4,y-27);ctx.closePath();ctx.fill()
    ctx.restore()
    ctx.fillStyle=color;ctx.font='12px "Noto Sans SC",sans-serif';ctx.textAlign='center'
    const where=g.to==='lever'?'绞盘':draft.rooms[g.to]?g.to+' '+draft.rooms[g.to].name:'?'
    ctx.fillText((found?found.label:'（隐藏）'+labelNow(g))+' → '+where,Math.max(70,Math.min(W-70,x)),y-46)
    if(found&&found.lock)ctx.fillText(found.lock,Math.max(70,Math.min(W-70,x)),y-58)
    if(!found)ctx.fillText('需 '+(typeof g.showIf==='string'?FLAG_TEXT[g.showIf]||g.showIf:'条件')+' 才出现',
      Math.max(70,Math.min(W-70,x)),y-58)
  })
  ctx.textAlign='left';ctx.fillStyle='#8592a6';ctx.font='13px "Noto Sans SC",sans-serif'
  ctx.fillText(room+'　'+(r.name||'（未命名）')+'　'+(r.enemy&&draft.foes[r.enemy]?'敌人：'+draft.foes[r.enemy].name:'无敌人'),12,20)
  ctx.textAlign='right'
  ctx.fillText('石台 '+r.platforms.length+'　隐藏 '+r.hidden.length+'　门 '+r.gates.length,W-12,20)
  $('#goal').value='目标：'+table.goal(room,preview)
}

// ---------- 画布交互 ----------
const point=e=>{
  const rect=canvas.getBoundingClientRect()
  return {x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height}
}
function hitTest(x,y){
  const r=current()
  for(let i=r.gates.length-1;i>=0;i--){
    const g=r.gates[i],gy=g.y??draft.bounds.ground
    if(Math.abs(x-g.x)<=12&&y>=gy-42&&y<=gy+6)return {kind:'gate',index:i}
  }
  for(let i=r.platforms.length-1;i>=0;i--){
    const a=r.platforms[i]
    if(y>=a.y-10&&y<=a.y+16){
      if(Math.abs(x-a.left)<=9)return {kind:'platform',index:i,edge:'left'}
      if(Math.abs(x-a.right)<=9)return {kind:'platform',index:i,edge:'right'}
      if(x>=a.left-6&&x<=a.right+6)return {kind:'platform',index:i}
    }
  }
  for(let i=r.hidden.length-1;i>=0;i--){
    const a=r.hidden[i]
    if(y>=a.y-10&&y<=a.y+16){
      if(Math.abs(x-a.left)<=9)return {kind:'hidden',index:i,edge:'left'}
      if(Math.abs(x-a.right)<=9)return {kind:'hidden',index:i,edge:'right'}
      if(x>=a.left-6&&x<=a.right+6)return {kind:'hidden',index:i}
    }
  }
  return null
}
canvas.addEventListener('pointerdown',e=>{
  const {x,y}=point(e),hit=hitTest(x,y)
  if(!hit){sel=null;render();return}
  sel=hit
  const a=hit.kind==='gate'?null:current()[hit.kind==='platform'?'platforms':'hidden'][hit.index]
  drag={hit,start:{x,y},origin:a?{left:a.left,right:a.right,y:a.y}:{x:current().gates[hit.index].x}}
  canvas.setPointerCapture(e.pointerId)
  render()
})
canvas.addEventListener('pointermove',e=>{
  if(!drag)return
  const {x,y}=point(e),{hit,origin}=drag,b=draft.bounds
  const snap=e.shiftKey?10:1
  const d=v=>Math.round(v/snap)*snap
  if(hit.kind==='gate'){
    const g=current().gates[hit.index]
    g.x=Math.max(0,Math.min(b.width,origin.x+d(x-drag.start.x)))
  }else{
    const a=current()[hit.kind==='platform'?'platforms':'hidden'][hit.index]
    if(hit.edge==='left')a.left=Math.max(0,Math.min(origin.left+d(x-drag.start.x),a.right-8))
    else if(hit.edge==='right')a.right=Math.min(b.width,Math.max(origin.right+d(x-drag.start.x),a.left+8))
    else{
      const w=origin.right-origin.left
      let left=origin.left+d(x-drag.start.x)
      left=Math.max(0,Math.min(left,b.width-w))
      a.left=left;a.right=left+w
      a.y=Math.max(b.minY+1,Math.min(b.ground-1,origin.y+d(y-drag.start.y)))
    }
  }
  draw()
})
const endDrag=()=>{if(drag){drag=null;commit()}}
canvas.addEventListener('pointerup',endDrag)
canvas.addEventListener('pointercancel',endDrag)
window.addEventListener('keydown',e=>{
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName))return
  if(!sel)return
  const r=current()
  if(e.key==='Escape'){sel=null;render();return}
  if(e.key==='Delete'||e.key==='Backspace'){
    if(sel.kind==='gate'){r.gates.splice(sel.index,1);sel=null;commit()}
    else removeLedge(sel.index)
    return
  }
  const step=e.shiftKey?10:1,move={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key]
  if(!move)return
  e.preventDefault()
  const b=draft.bounds
  if(sel.kind==='gate'){
    const g=r.gates[sel.index]
    g.x=Math.max(0,Math.min(b.width,g.x+move[0]))
    if(g.y!==undefined)g.y=Math.max(b.minY+1,Math.min(b.ground-1,g.y+move[1]))
  }else{
    const a=r[sel.kind==='platform'?'platforms':'hidden'][sel.index]
    const w=a.right-a.left
    a.left=Math.max(0,Math.min(a.left+move[0],b.width-w))
    a.right=a.left+w
    a.y=Math.max(b.minY+1,Math.min(b.ground-1,a.y+move[1]))
  }
  commit()
})

// ---------- 进度预览 ----------
document.querySelectorAll('[data-flag]').forEach(box=>box.addEventListener('change',()=>{
  preview[box.dataset.flag]=box.checked;renderIssues();draw()
}))
$('#bells').addEventListener('change',e=>{preview.bells=Number(e.target.value);renderIssues();draw()})

// ---------- 导入 / 导出 ----------
const serial=()=>JSON.stringify(draft,null,2)+'\n'
function report(message){$('#draft').textContent=message}
$('#export').addEventListener('click',()=>{
  const errors=validateRooms(draft)
  if(errors.length){report('数据有 '+errors.length+' 处问题，仍按现状导出')}
  const blob=new Blob([serial()],{type:'application/json'})
  const href=URL.createObjectURL(blob)
  const link=el('a',{href,download:'rooms.json'})
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(href),1000)
  report('已导出 rooms.json，覆盖 data/rooms.json 后请跑 node --test tests/*.test.mjs')
})
$('#copy').addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText(serial())
    report('JSON 已复制到剪贴板')
  }catch(e){
    const area=el('textarea',{style:'position:fixed;left:-9999px'},serial())
    document.body.append(area);area.select()
    const ok=document.execCommand('copy')
    area.remove()
    report(ok?'JSON 已复制到剪贴板':'复制失败，请改用导出')
  }
})
$('#import').addEventListener('change',e=>{
  const file=e.target.files[0]
  if(!file)return
  const reader=new FileReader()
  reader.onload=()=>{
    const box=$('#issues')
    try{
      const data=JSON.parse(String(reader.result))
      const errors=validateRooms(data)
      if(errors.length){
        box.replaceChildren(el('p',{text:'导入被拒绝，文件有 '+errors.length+' 处问题：'}),
          el('ul',{},...errors.map(err=>el('li',{text:err}))))
        report('导入失败：'+file.name)
        return
      }
      draft=data;room=0;sel=null
      notice='已导入 '+file.name
      commit();report('已导入 '+file.name)
    }catch(err){
      box.replaceChildren(el('p',{text:'导入失败：不是合法 JSON（'+err.message+'）'}))
      report('导入失败：'+file.name)
    }
  }
  reader.readAsText(file)
  e.target.value=''
})
$('#reset').addEventListener('click',()=>{draft=clone(DEFAULT_ROOMS);room=0;sel=null;notice='已恢复内置数据';commit()})
$('#wipe').addEventListener('click',()=>{
  try{localStorage.removeItem(KEY)}catch(e){}
  draft=clone(DEFAULT_ROOMS);room=0;sel=null;notice='草稿已丢弃，回到内置数据';commit()
})

draft=load()
render()
report(notice)

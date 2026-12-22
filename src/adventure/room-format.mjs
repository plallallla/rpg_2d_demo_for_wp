// 关卡数据格式：data/rooms.json 的唯一解释器。
// 规则一律数据驱动，按书写顺序求值：锁规则第一条不满足者胜出，goal 第一条命中者胜出。
// DEFAULT_ROOMS 与 data/rooms.json 内容必须完全一致（tests/rooms.test.mjs 与 tools/check-adventure.mjs 双重校验）。
export const FLAGS=['key','wing','bridge','shortcut','archive']
export const SOUNDS=['low','mid','high']
export const SECRET_KINDS=['sedative','inscription']
export const CONDITION_KEYS=['flag','not','bells','bellsBelow','cleared']

export const DEFAULT_ROOMS={
  version:1,
  bounds:{width:960,height:540,ground:450,minY:80},
  foes:{
    hound:{name:'灰烬猎犬',trueName:'噬钟犬 · 瓦尔',weakness:'扑空后的后摇，背甲全开',
      inscription:'坟土之下，它咬住的第一口是钟绳。'},
    guard:{name:'守墓重卫',trueName:'守墓人 · 欧列格',weakness:'收招与背身是唯一破绽',
      inscription:'他守的不是墓，是第十一份誓约。'},
    seer:{name:'凝视者',trueName:'空瞳 · 塞拉菲',weakness:'蓄光时本体无防',
      inscription:'她的眼睛留在钟里，人只是回声。'},
    boss:{name:'断誓骑士',trueName:'断誓骑士 · 埃德蒙',weakness:'收招、背身，蓄力可破甲',
      inscription:'他斩断的誓言，仍握在另一只手里。'}
  },
  rooms:[
    {name:'教会外墙',enemy:null,
      platforms:[{left:365,right:595,y:196}],
      hidden:[{left:250,right:350,y:290}],
      hiddenProp:{kind:'sedative'},
      gates:[
        {x:80,to:1,label:'墓园'},
        {x:880,to:2,label:'回廊',locks:[{flag:'key',text:'缺少墓园铜钥'}]},
        {x:480,y:196,to:'lever',set:'bridge',
          label:{default:'放下吊桥',done:'吊桥已降',when:'bridge'},
          locks:[{flag:'wing',text:'需要翼印'}]},
        {x:695,to:4,label:'钟桥捷径',showIf:'shortcut'}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {when:{not:'bridge'},text:'在中间连续长跳两次，上台启动绞盘'},
        {when:{flag:'shortcut'},text:'走右侧捷径前往钟桥'},
        {text:'向右回到回廊'}]},
    {name:'无名墓园',enemy:'hound',
      platforms:[{left:37,right:201,y:325},{left:684,right:812,y:288}],
      hidden:[{left:540,right:640,y:270}],
      hiddenProp:{kind:'inscription',foe:'hound'},
      shrine:0,reward:'key',
      gates:[
        {x:880,to:0,label:'返回外墙'},
        {x:80,to:6,label:'沉钟水窖',locks:[{flag:'key',text:'缺少墓园铜钥'}]}],
      goal:[
        {when:{not:'key'},text:'击败猎犬，取铜钥'},
        {text:'铜钥入手 · 左探水窖，右返外墙'}]},
    {name:'破碎回廊',enemy:'guard',
      platforms:[{left:365,right:595,y:196}],
      hidden:[{left:200,right:320,y:150}],
      hiddenProp:{kind:'inscription',foe:'guard'},
      gates:[
        {x:80,to:0,label:'外墙'},
        {x:880,to:3,label:'高塔'},
        {x:480,y:196,to:4,label:'悬钟桥',locks:[{flag:'wing',text:'需要翼印'}]}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {text:'在中央二段跳，登上钟桥入口'}]},
    {name:'祈祷高塔',enemy:'seer',
      platforms:[{left:145,right:319,y:308},{left:656,right:848,y:202}],
      hidden:[{left:540,right:620,y:160}],
      hiddenProp:{kind:'sedative'},
      shrine:1,reward:'wing',
      gates:[
        {x:80,to:2,label:'返回回廊'},
        {x:880,to:7,label:'书库捷径',locks:[{flag:'archive',text:'从书库另一侧开启'}]}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'击败凝视者，获得翼印'},
        {text:'翼印 · 空中再按一次跳跃，向左返回'}]},
    {name:'悬钟桥',enemy:null,
      platforms:[{left:220,right:355,y:313},{left:605,right:762,y:230}],
      hidden:[{left:400,right:540,y:180}],
      hiddenProp:{kind:'inscription',foe:'seer'},
      shrine:1,
      gates:[
        {x:80,to:2,label:'回廊'},
        {x:405,to:0,set:'shortcut',label:{default:'开启外墙捷径',done:'外墙捷径',when:'shortcut'}},
        {x:880,to:5,label:'断誓大厅',locks:[{flag:'bridge',text:'外墙绞盘未启动'}]}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {when:{flag:'bridge'},text:'吊桥已降 · 向右迎战'},
        {text:'走中央捷径回外墙，上高台放下吊桥'}]},
    {name:'断誓大厅',enemy:'boss',
      platforms:[{left:34,right:184,y:299},{left:776,right:926,y:299}],
      hidden:[],gates:[],
      goal:[{text:'终战 · 击败断誓骑士'}]},
    {name:'沉钟水窖',enemy:null,
      platforms:[{left:90,right:310,y:318},{left:650,right:870,y:318},{left:371,right:589,y:205}],
      hidden:[{left:420,right:540,y:120}],
      hiddenProp:{kind:'sedative'},
      bells:[{platform:0,label:'低钟',sound:'low'},{platform:1,label:'中钟',sound:'mid'},
        {platform:2,label:'高钟',sound:'high'}],
      gates:[
        {x:880,to:1,label:'返回墓园'},
        {x:80,to:7,label:'白烬书库',
          locks:[{bells:3,text:'需敲响三钟'},{flag:'wing',text:'需要翼印'}]}],
      goal:[
        {when:{bellsBelow:3},text:'低 → 中 → 高　·　敲钟 {bells}/3'},
        {when:{flag:'wing'},text:'三钟齐鸣 · 向左进入书库'},
        {text:'三钟齐鸣 · 先回高塔取翼印'}]},
    {name:'白烬书库',enemy:null,
      platforms:[{left:172,right:362,y:302},{left:587,right:823,y:210}],
      hidden:[{left:60,right:160,y:130}],
      hiddenProp:{kind:'inscription',foe:'boss'},
      lectern:{platform:1,label:'取回声抄本'},
      gates:[
        {x:80,to:6,label:'沉钟水窖'},
        {x:880,to:3,label:'高塔捷径',locks:[{flag:'archive',text:'先取回声抄本'}]}],
      goal:[
        {when:{flag:'archive'},text:'抄本归位 · 右侧捷径通往高塔'},
        {text:'二段跳上右台，取回声抄本'}]}
  ]
}

const num=v=>typeof v==='number'&&Number.isFinite(v)
// 条件对象：{flag} 需要该位为真，{not} 需要该位为假，{bells} 需要钟数达标，{bellsBelow} 需要钟数不足，
// {cleared} 需要已清空该房。字符串 'bridge' 是 {flag:'bridge'} 的简写。全部条件同时成立才算成立。
function normalize(cond){return typeof cond==='string'?{flag:cond}:cond}
export function conditionMet(cond,p){
  const c=normalize(cond)
  if(!c)return true
  if(c.flag!==undefined&&!p[c.flag])return false
  if(c.not!==undefined&&p[c.not])return false
  if(c.bells!==undefined&&(p.bells||0)<c.bells)return false
  if(c.bellsBelow!==undefined&&(p.bells||0)>=c.bellsBelow)return false
  if(c.cleared!==undefined&&!(p.cleared||[]).includes(c.cleared))return false
  return true
}
// 文案里的 {bells} 之类占位符取自进度，编辑器预览也走这一条。
function fill(text,p){
  return typeof text==='string'&&p?text.replace(/\{(\w+)\}/g,(_,k)=>String(p[k]??'')):text
}
function labelOf(label,p){
  if(label===null||label===undefined)return ''
  if(typeof label==='string')return fill(label,p)
  const done=label.done&&conditionMet(label.when,p)
  return fill(done?label.done:label.default,p)
}
function anchorOf(room,index){
  const a=room.platforms[index]
  return a?{x:(a.left+a.right)/2,y:a.y}:null
}

// 返回错误文案列表；空数组即数据可用。每条错误都带定位前缀，编辑器原样显示。
export function validateRooms(data){
  const errors=[]
  const bad=(where,msg)=>errors.push(where+'：'+msg)
  if(!data||typeof data!=='object')return ['数据必须是 JSON 对象']
  if(data.version!==1)bad('version','只接受 1，收到 '+JSON.stringify(data.version))
  const b=data.bounds||{}
  if(!num(b.width)||!num(b.height)||!num(b.ground)||!num(b.minY)||!(b.minY>0&&b.minY<b.ground&&b.ground<=b.height))
    bad('bounds','需要 {width,height,ground,minY}，且 0 < minY < ground ≤ height')
  const width=num(b.width)?b.width:960,ground=num(b.ground)?b.ground:450,minY=num(b.minY)?b.minY:80
  if(!data.rooms||!Array.isArray(data.rooms)||!data.rooms.length){
    bad('rooms','房间列表不能为空')
    return errors
  }
  const count=data.rooms.length
  if(!data.foes||typeof data.foes!=='object'||!Object.keys(data.foes).length)bad('foes','敌人档案表不能为空')
  const foes=data.foes&&typeof data.foes==='object'?data.foes:{}
  for(const [id,f] of Object.entries(foes)){
    if(!f||typeof f!=='object'){bad('foes.'+id,'必须是对象');continue}
    for(const field of ['name','trueName','weakness','inscription'])
      if(typeof f[field]!=='string'||!f[field])bad('foes.'+id,'缺'+field)
  }
  // 条件字段检查：flag/not 必须是已知进度位，bells 类必须是 0..钟数 的整数。
  const bellsRooms=data.rooms.filter(r=>r&&Array.isArray(r.bells)&&r.bells.length)
  const bellTotal=bellsRooms.length?bellsRooms[0].bells.length:0
  const checkCond=(cond,where,optional)=>{
    if(cond===undefined||cond===null)return optional?void 0:bad(where,'缺条件')
    const c=normalize(cond)
    if(typeof c!=='object'){bad(where,'条件必须是字段名字符串或对象');return}
    const keys=Object.keys(c).filter(k=>k!=='text')
    if(!keys.length)bad(where,'条件缺字段（flag / not / bells / bellsBelow / cleared 至少一个）')
    for(const k of keys){
      if(!CONDITION_KEYS.includes(k)){bad(where,'未知条件字段 '+k);continue}
      const v=c[k]
      if(k==='flag'||k==='not'){
        if(!FLAGS.includes(v))bad(where,'"'+k+'" 必须是 '+FLAGS.join(' / ')+' 之一，收到 '+JSON.stringify(v))
      }else if(k==='cleared'){
        if(!Number.isInteger(v)||v<0||v>=count)bad(where,'"cleared" 必须是存在的房间号')
      }else if(!Number.isInteger(v)||v<0||v>bellTotal)bad(where,'"'+k+'" 必须是 0..'+bellTotal+' 的整数')
    }
  }
  const checkLedge=(a,where)=>{
    if(!a||typeof a!=='object'){bad(where,'必须是 {left,right,y}');return}
    if(!num(a.left)||!num(a.right)||!num(a.y)){bad(where,'left / right / y 必须是数字');return}
    if(!(a.left>=0&&a.left<a.right&&a.right<=width))bad(where,'左右端越界：'+a.left+'–'+a.right+'（房宽 '+width+'）')
    if(!(a.y>minY&&a.y<ground))bad(where,'高度越界：'+a.y+'（须在 '+minY+' 与地面 '+ground+' 之间）')
  }
  const seen=new Set(),titles=new Set()
  data.rooms.forEach((room,id)=>{
    const at='房间 '+id
    if(!room||typeof room!=='object'){bad(at,'必须是对象');return}
    if(typeof room.name!=='string'||!room.name)bad(at,'缺 name')
    else if(titles.has(room.name))bad(at,'房间名重复：'+room.name)
    else titles.add(room.name)
    if(room.enemy!==null&&room.enemy!==undefined&&!foes[room.enemy])bad(at,'敌人 "'+room.enemy+'" 不在 foes 档案表里')
    if(!Array.isArray(room.platforms)||!room.platforms.length)bad(at,'至少要有一块平台（魂灯与机关需要落脚点）')
    else room.platforms.forEach((a,i)=>checkLedge(a,at+' 平台 '+i))
    if(room.hidden!==undefined&&!Array.isArray(room.hidden))bad(at,'hidden 必须是数组')
    else (room.hidden||[]).forEach((a,i)=>checkLedge(a,at+' 隐藏石台 '+i))
    if(room.hiddenProp!==null&&room.hiddenProp!==undefined){
      const s=room.hiddenProp,where=at+' 隐藏互动'
      if(!s||typeof s!=='object'){bad(where,'必须是 {kind,foe}')}
      else{
        if(!SECRET_KINDS.includes(s.kind))bad(where,'kind 必须是 '+SECRET_KINDS.join(' / ')+' 之一')
        if(s.kind==='inscription'&&!s.foe)bad(where,'铭文必须指定 foe')
        if(s.foe&&!foes[s.foe])bad(where,'foe "'+s.foe+'" 不在 foes 档案表里')
        if(!(room.hidden&&room.hidden.length))bad(where,'房间没有隐藏石台，互动无处安放')
      }
    }
    for(const key of ['shrine']){
      if(room[key]===undefined||room[key]===null)continue
      const i=room[key]
      if(!Number.isInteger(i)||!room.platforms||!room.platforms[i])bad(at+' 魂灯','平台索引 '+i+' 不存在')
    }
    if(room.reward!==undefined&&room.reward!==null&&!FLAGS.includes(room.reward))
      bad(at,'reward 必须是 '+FLAGS.join(' / ')+' 之一')
    const checkProp=(prop,where,extra)=>{
      if(!prop||typeof prop!=='object'){bad(where,'必须是 {platform,label}');return}
      if(typeof prop.label!=='string'||!prop.label)bad(where,'缺 label')
      if(!Number.isInteger(prop.platform)||!room.platforms||!room.platforms[prop.platform])
        bad(where,'平台索引 '+prop.platform+' 不存在')
      extra&&extra(prop,where)
    }
    if(room.bells!==undefined&&room.bells!==null){
      if(!Array.isArray(room.bells)||!room.bells.length)bad(at+' 三钟','必须是非空数组')
      else room.bells.forEach((bell,i)=>checkProp(bell,at+' 钟 '+i,(bell,where)=>{
        if(!SOUNDS.includes(bell.sound))bad(where,'sound 必须是 '+SOUNDS.join(' / ')+' 之一')
      }))
    }
    if(room.lectern!==undefined&&room.lectern!==null)checkProp(room.lectern,at+' 抄本')
    if(!Array.isArray(room.gates))bad(at,'gates 必须是数组')
    else room.gates.forEach((g,i)=>{
      const where=at+' 门 '+i
      if(!g||typeof g!=='object'){bad(where,'必须是对象');return}
      if(!num(g.x)||g.x<0||g.x>width)bad(where,'x 越界：'+g.x)
      if(g.y!==undefined&&(!num(g.y)||g.y<=minY||g.y>ground))bad(where,'y 越界：'+g.y)
      if(g.to!=='lever'&&(!Number.isInteger(g.to)||!data.rooms[g.to]))bad(where,'to 指向不存在的房间：'+JSON.stringify(g.to))
      else if(g.to===id)bad(where,'门指向自己')
      if(g.set!==undefined&&!FLAGS.includes(g.set))bad(where,'set 必须是 '+FLAGS.join(' / ')+' 之一')
      if(g.showIf!==undefined)checkCond(g.showIf,where+' showIf',true)
      if(g.label!==undefined&&g.label!==null&&typeof g.label!=='string'){
        if(typeof g.label!=='object'||typeof g.label.default!=='string'||typeof g.label.done!=='string'||g.label.when===undefined)
          bad(where,'label 必须是字符串或 {default,done,when}')
        else checkCond(g.label.when,where+' label.when',true)
      }
      if(g.locks!==undefined){
        if(!Array.isArray(g.locks))bad(where,'locks 必须是数组')
        else g.locks.forEach((lock,j)=>{
          const at2=where+' 锁 '+j
          if(!lock||typeof lock!=='object'){bad(at2,'必须是 {条件,text}');return}
          if(typeof lock.text!=='string'||!lock.text)bad(at2,'缺提示文案 text')
          checkCond(lock,at2)
        })
        }
      const key=g.x+'>'+g.to
      if(seen.has(id+':'+key))bad(where,'同一位置重复的门：'+key)
      seen.add(id+':'+key)
    })
    if(!Array.isArray(room.goal)||!room.goal.length)bad(at,'goal 必须是非空数组')
    else room.goal.forEach((rule,i)=>{
      const where=at+' 目标文案 '+i
      if(!rule||typeof rule!=='object'){bad(where,'必须是 {when,text}');return}
      if(typeof rule.text!=='string'||!rule.text)bad(where,'缺 text')
      if(rule.when===undefined){
        if(i!==room.goal.length-1)bad(where,'无条件的兜底文案只能排在最后')
      }else{
        if(i===room.goal.length-1)bad(where,'最后一条必须是无条件兜底文案，否则该状态没有目标')
        checkCond(rule.when,where+' when')
      }
    })
  })
  if(bellsRooms.length>1)bad('rooms','三钟只能放在一间房（现有 '+bellsRooms.length+' 间）')
  if(data.rooms.filter(r=>r&&r.lectern).length>1)bad('rooms','抄本只能放在一间房')
  data.rooms.forEach((room,id)=>{
    if(room&&Array.isArray(room.gates)&&!room.gates.length&&
      !data.rooms.some((other,from)=>from!==id&&other&&Array.isArray(other.gates)&&other.gates.some(g=>g.to===id)))
      bad('房间 '+id,'既没有出口，也没有任何门指向它')
  })
  return errors
}

// 返回与 route.mjs 同形状的导出表；调用方拿到的是稳定单例（bells / lectern 可用 === 比较）。
export function compileRooms(source){
  const data=source||DEFAULT_ROOMS
  const list=data.rooms
  const rooms=list.map(r=>r.name)
  const enemies=list.map(r=>r.enemy??null)
  const names={},trueNames={},weaknesses={},inscriptions={}
  for(const [id,f] of Object.entries(data.foes)){
    names[id]=f.name;trueNames[id]=f.trueName
    weaknesses[id]=f.weakness;inscriptions[id]=f.inscription
  }
  const bellRoom=list.find(r=>r.bells&&r.bells.length)
  const bells=bellRoom?bellRoom.bells.map(b=>({...anchorOf(bellRoom,b.platform),label:b.label,sound:b.sound})):[]
  const lecternRoom=list.find(r=>r.lectern)
  const lectern=lecternRoom?{...anchorOf(lecternRoom,lecternRoom.lectern.platform),label:lecternRoom.lectern.label}:null
  const platforms=id=>list[id].platforms.map(({left,right,y})=>({left,right,y}))
  const hiddenLedges=id=>(list[id]&&list[id].hidden||[]).map(({left,right,y})=>({left,right,y,hidden:true}))
  function hiddenProp(id){
    const room=list[id],secret=room&&room.hiddenProp
    if(!secret)return null
    const a=room.hidden[0]
    return {x:(a.left+a.right)/2,y:a.y,kind:secret.kind,foe:secret.foe??null,
      label:secret.kind==='sedative'?'拾取镇定剂':'读真名铭文'}
  }
  function shrine(id){
    const room=list[id]
    if(!room||!Number.isInteger(room.shrine))return null
    return anchorOf(room,room.shrine)
  }
  function gates(id,p){
    const room=list[id]
    if(!room)return []
    const out=[]
    for(const g of room.gates||[]){
      if(g.showIf!==undefined&&!conditionMet(g.showIf,p))continue
      let lock=''
      for(const rule of g.locks||[])if(!conditionMet(rule,p)){lock=rule.text;break}
      out.push({x:g.x,y:g.y??data.bounds.ground,to:g.to,label:labelOf(g.label,p),lock})
    }
    return out
  }
  function travel(id,p,g){
    if(!g||g.lock)return id
    const room=list[id]
    const def=room&&(room.gates||[]).find(d=>d.x===g.x&&d.to===g.to)
    if(def&&def.set)p[def.set]=true
    if(g.to==='lever')return id
    return g.to
  }
  function reward(id,p){
    if(!p.cleared.includes(id))p.cleared.push(id)
    const flag=list[id]&&list[id].reward
    if(flag)p[flag]=true
  }
  function goal(id,p){
    const room=list[id]
    if(!room)return ''
    for(const rule of room.goal||[])if(conditionMet(rule.when,p))return fill(rule.text,p)
    return ''
  }
  function branchTarget(id,p,near){
    const room=list[id]
    if(!room)return undefined
    if(room.bells&&p.bells<bells.length)return bells.find(near)
    if(room.lectern&&!p.archive&&near(lectern))return lectern
    return undefined
  }
  return {rooms,enemies,names,trueNames,weaknesses,inscriptions,bells,lectern,
    platforms,hiddenLedges,hiddenProp,shrine,gates,travel,reward,goal,branchTarget}
}

export const rooms=['教会外墙','无名墓园','破碎回廊','祈祷高塔','悬钟桥','断誓大厅','沉钟水窖','白烬书库']
export const enemies=[null,'hound','guard','seer',null,'boss',null,null]
export const names={hound:'灰烬猎犬',guard:'守墓重卫',seer:'凝视者',boss:'断誓骑士'}
// 窥视阶段才显露的真名与真实弱点；铭文读过后永久记录在 truenames。
export const trueNames={hound:'噬钟犬 · 瓦尔',guard:'守墓人 · 欧列格',seer:'空瞳 · 塞拉菲',boss:'断誓骑士 · 埃德蒙'}
export const weaknesses={hound:'扑空后的后摇，背甲全开',guard:'收招与背身是唯一破绽',seer:'蓄光时本体无防',boss:'收招、背身，蓄力可破甲'}
export const inscriptions={hound:'坟土之下，它咬住的第一口是钟绳。',guard:'他守的不是墓，是第十一份誓约。',seer:'她的眼睛留在钟里，人只是回声。',boss:'他斩断的誓言，仍握在另一只手里。'}
export function progress(){
  return {key:false,wing:false,bridge:false,shortcut:false,cleared:[],lamps:[],
    visited:[],pins:[],bells:0,archive:false,madness:0,cursed:false,curses:[],sedatives:0,truenames:[],pickups:[]}
}
const ledges=[
  [[365,595,196]],
  [[37,201,325],[684,812,288]],
  [[365,595,196]],
  [[145,319,308],[656,848,202]],
  [[220,355,313],[605,762,230]],
  [[34,184,299],[776,926,299]],
  [[90,310,318],[650,870,318],[371,589,205]],
  [[172,362,302],[587,823,210]]
]
// 隐藏石台：只在窥视（疯狂 ≥50）时存在。全部可由地面或既有石台单跳到达，不参与主线可达性。
const veiled=[
  [[250,350,290]],
  [[540,640,270]],
  [[200,320,150]],
  [[540,620,160]],
  [[400,540,180]],
  [],
  [[420,540,120]],
  [[60,160,130]]
]
// 隐藏石台上的互动：sedative 拾取镇定剂，inscription 读取该敌种的真名铭文。
const hiddenKinds=['sedative','inscription','inscription','sedative','inscription',null,'sedative','inscription']
const hiddenFoes=[null,'hound','guard',null,'seer',null,null,'boss']
export const platforms=id=>ledges[id].map(([left,right,y])=>({left,right,y}))
export const hiddenLedges=id=>(veiled[id]||[]).map(([left,right,y])=>({left,right,y,hidden:true}))
export function hiddenProp(id){
  const kind=hiddenKinds[id]
  if(!kind)return null
  const [left,right,y]=veiled[id][0]
  return {x:(left+right)/2,y,kind,foe:hiddenFoes[id],label:kind==='sedative'?'拾取镇定剂':'读真名铭文'}
}
function anchor(room,index){
  const [left,right,y]=ledges[room][index]
  return {x:(left+right)/2,y}
}
export const bells=['低钟','中钟','高钟'].map((label,i)=>({
  ...anchor(6,i),label,sound:['low','mid','high'][i]
}))
export const lectern={...anchor(7,1),label:'取回声抄本'}
export function branchTarget(id,p,near){
  if(id===6&&p.bells<bells.length)return bells.find(near)
  if(id===7&&!p.archive&&near(lectern))return lectern
}
export function togglePin(p,room){
  if(!p.visited.includes(room))return
  const id=String(room)
  if(p.pins.includes(id))p.pins=p.pins.filter(pin=>pin!==id)
  else p.pins.push(id)
}
export function gates(id,p){
  const gate=(x,to,label,lock='',y=450)=>({x,y,to,label,lock})
  switch(id){
    case 0:return [
      gate(80,1,'墓园'),gate(880,2,'回廊',p.key?'':'缺少墓园铜钥'),
      gate(480,'lever',p.bridge?'吊桥已降':'放下吊桥',p.wing?'':'需要翼印',196),
      ...(p.shortcut?[gate(695,4,'钟桥捷径')]:[])]
    case 1:return [gate(880,0,'返回外墙'),gate(80,6,'沉钟水窖',p.key?'':'缺少墓园铜钥')]
    case 2:return [gate(80,0,'外墙'),gate(880,3,'高塔'),gate(480,4,'悬钟桥',p.wing?'':'需要翼印',196)]
    case 3:return [gate(80,2,'返回回廊'),gate(880,7,'书库捷径',p.archive?'':'从书库另一侧开启')]
    case 4:return [gate(80,2,'回廊'),gate(405,0,p.shortcut?'外墙捷径':'开启外墙捷径'),gate(880,5,'断誓大厅',p.bridge?'':'外墙绞盘未启动')]
    case 6:return [gate(880,1,'返回墓园'),gate(80,7,'白烬书库',p.bells<3?'需敲响三钟':p.wing?'':'需要翼印')]
    case 7:return [gate(80,6,'沉钟水窖'),gate(880,3,'高塔捷径',p.archive?'':'先取回声抄本')]
    default:return []
  }
}
export function goal(id,p){
  if(id===6)return p.bells<3?'低 → 中 → 高　·　敲钟 '+p.bells+'/3':
    p.wing?'三钟齐鸣 · 向左进入书库':'三钟齐鸣 · 先回高塔取翼印'
  if(id===7)return p.archive?'抄本归位 · 右侧捷径通往高塔':'二段跳上右台，取回声抄本'
  if(id===5)return '终战 · 击败断誓骑士'
  if(!p.key)return id===1?'击败猎犬，取铜钥':'向左进入墓园，寻找铜钥'
  if(id===1)return '铜钥入手 · 左探水窖，右返外墙'
  if(!p.wing)return id===3?'击败凝视者，获得翼印':'向右前往高塔'
  if(id===3)return '翼印 · 空中再按一次跳跃，向左返回'
  if(id===0)return !p.bridge?'在中间连续长跳两次，上台启动绞盘':p.shortcut?'走右侧捷径前往钟桥':'向右回到回廊'
  if(id===2)return '在中央二段跳，登上钟桥入口'
  return p.bridge?'吊桥已降 · 向右迎战':'走中央捷径回外墙，上高台放下吊桥'
}
export function travel(id,p,g){
  if(!g||g.lock)return id
  if(g.to==='lever'){p.bridge=true;return id}
  if(id===4&&g.to===0)p.shortcut=true
  return g.to
}
export function reward(id,p){
  if(!p.cleared.includes(id))p.cleared.push(id)
  if(id===1)p.key=true
  if(id===3)p.wing=true
}

// Optional detours live on existing collision geometry, not screen-space marks.
export function shrine(id){
  const index=({1:0,3:1,4:1})[id]
  if(index===undefined)return null
  return anchor(id,index)
}

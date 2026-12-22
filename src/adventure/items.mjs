// 装备数据表（data/items.json）：装配进配置、校验、经济规则。纯函数，不触 DOM。
// 物品记录沿用 sim/build.mjs 的形状 [槽位族, 名称, 重量 kg, 加成{}]；
// 价格与来源不进 c.build.items，放在 economy.items，resolveBuild 只读前四位。
import {rooms} from './route.mjs'
import {foe} from './ai.mjs'

// GDD 底线：18 个槽位、60 件物品、6 套预设、每个槽位族至少 3 件。
export const LIMITS=Object.freeze({slots:18,items:60,presets:6,perSlot:3})
const SOURCE_KINDS=['start','shop','drop','room']
// resolveBuild 直接消费的属性键，缺任何一个对应导出量就成 NaN。
const REQUIRED_STATS=['speed','drive','brake','turn','air','capacity']
const GOLDEN=(Math.sqrt(5)-1)/2

const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const family=slot=>slot.replace(/[LR]$/,'')
const familiesOf=data=>new Set(Object.keys(isObj(data?.slots)?data.slots:{}).map(family))
const escapeRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const ecoOf=data=>isObj(data?.economy)?data.economy:null

// 返回新配置：只换 build 的四张表，surfaces / capacity / baseWeight 保持原值，再挂 economy（与 lore）。
export function applyItems(c,data){
  if(!isObj(c)||!isObj(c.build))throw TypeError('applyItems: 配置缺 build')
  if(!isObj(data))throw TypeError('applyItems: 缺 items 数据表')
  const out={...c,build:{...c.build,slots:data.slots,stats:data.stats,items:data.items,presets:data.presets},
    economy:data.economy}
  if(data.lore!==undefined)out.lore=data.lore
  return out
}

// 浏览器用：拉取并解析 JSON；失败抛错而不是静默退回旧表。
export async function loadItems(url='data/items.json'){
  const res=await fetch(url)
  if(!res.ok)throw Error(url+' '+res.status)
  return res.json()
}

// 返回错误列表，空数组即通过。raw 传入文件原文时可查出被 JSON.parse 吞掉的重复 id。
export function validateItems(data,limits=LIMITS,raw=null){
  if(!isObj(data))return ['items 数据不是对象']
  const errors=[],fail=msg=>errors.push(msg)
  const {slots,stats,items,presets,economy,lore}=data
  const slotMap=isObj(slots)?slots:{},itemMap=isObj(items)?items:{}
  const ids=Object.keys(itemMap),fams=familiesOf(data)

  // 槽位
  if(!isObj(slots))fail('缺 slots')
  if(Object.keys(slotMap).length<limits.slots)
    fail(`槽位不足：${Object.keys(slotMap).length} < ${limits.slots}`)
  for(const [slot,label] of Object.entries(slotMap))
    if(typeof label!=='string'||!label.trim())fail(`槽位 ${slot} 缺中文名`)

  // 属性
  const statKeys=new Set(Object.keys(isObj(stats)?stats:{}))
  if(!statKeys.size)fail('缺 stats')
  for(const key of REQUIRED_STATS)if(!statKeys.has(key))fail(`stats 缺必要属性：${key}`)

  // 物品
  if(!isObj(items))fail('缺 items')
  if(ids.length<limits.items)fail(`物品不足：${ids.length} < ${limits.items}`)
  const named=new Map()
  for(const [id,rec] of Object.entries(itemMap)){
    const at='物品 '+id
    if(!Array.isArray(rec)||rec.length<4){fail(at+' 记录不是 [族, 名称, 重量 kg, 加成]');continue}
    const [own,name,kg,mods]=rec
    if(typeof own!=='string'||!fams.has(own))fail(`${at} 的族 ${own} 没有对应槽位`)
    if(typeof name!=='string'||!name.trim())fail(at+' 缺名称')
    else if(named.has(name))fail(`${at} 与 ${named.get(name)} 名称重复：${name}`)
    else named.set(name,id)
    if(typeof kg!=='number'||!Number.isFinite(kg)||kg<0)fail(`${at} 重量非法：${kg}`)
    if(!isObj(mods))fail(at+' 加成不是对象')
    else for(const [key,value] of Object.entries(mods)){
      if(!statKeys.has(key))fail(`${at} 的加成键不在 stats 里：${key}`)
      if(typeof value!=='number'||!Number.isFinite(value)||value===0)fail(`${at} 的加成值非法：${key}=${value}`)
    }
  }
  for(const fam of fams){
    const n=ids.filter(id=>itemMap[id]?.[0]===fam).length
    if(n<limits.perSlot)fail(`槽位族 ${fam} 物品不足：${n} < ${limits.perSlot}`)
  }
  if(typeof raw==='string')for(const id of ids){
    const hits=(raw.match(new RegExp('"'+escapeRe(id)+'"\\s*:\\s*\\[','g'))||[]).length
    if(hits>1)fail('重复 id：'+id)
  }

  // 预设
  if(!isObj(presets))fail('缺 presets')
  const names=Object.keys(isObj(presets)?presets:{})
  if(names.length<limits.presets)fail(`预设不足：${names.length} < ${limits.presets}`)
  for(const [name,gear] of Object.entries(isObj(presets)?presets:{})){
    if(!isObj(gear)){fail('预设 '+name+' 不是对象');continue}
    for(const [slot,id] of Object.entries(gear)){
      if(!Object.hasOwn(slotMap,slot))fail(`预设 ${name} 引用不存在的槽位：${slot}`)
      if(!Object.hasOwn(itemMap,id))fail(`预设 ${name} 引用不存在的物品：${id}`)
      else if(itemMap[id][0]!==family(slot))fail(`预设 ${name} 的 ${slot} 装了 ${itemMap[id][0]} 族的物品：${id}`)
    }
    const tagline=lore?.presets?.[name]
    if(typeof tagline!=='string'||!tagline.trim())fail('预设 '+name+' 缺一句定位（lore.presets）')
  }

  // 经济
  if(!isObj(economy))fail('缺 economy')
  else{
    if(typeof economy.currency!=='string'||!economy.currency.trim())fail('缺货币名')
    if(!Number.isInteger(economy.start)||economy.start<0)fail('起始货币非法：'+economy.start)
    if(typeof economy.dropChance!=='number'||!(economy.dropChance>=0&&economy.dropChance<=1))
      fail('掉落概率非法：'+economy.dropChance)
    const drops=isObj(economy.drops)?economy.drops:{},foes=Object.keys(drops)
    if(!isObj(economy.drops)||foes.length<3)fail('掉落表至少要三种敌人')
    for(const [foe,range] of Object.entries(drops))
      if(!isObj(range)||!Number.isInteger(range.min)||!Number.isInteger(range.max)||range.min<0||range.max<range.min)
        fail(`掉落表 ${foe} 区间非法`)
    const priced=isObj(economy.items)?economy.items:{}
    if(!isObj(economy.items))fail('缺 economy.items')
    for(const id of Object.keys(priced))if(!Object.hasOwn(itemMap,id))fail('economy.items 多出未知物品：'+id)
    for(const id of ids){
      const rec=priced[id]
      if(!isObj(rec)){fail(`物品 ${id} 缺 cost / source`);continue}
      if(typeof rec.cost!=='number'||!Number.isFinite(rec.cost)||rec.cost<=0)fail(`物品 ${id} cost 非正：${rec.cost}`)
      const src=rec.source
      if(!isObj(src)||!SOURCE_KINDS.includes(src.kind)){fail(`物品 ${id} source 非法：${JSON.stringify(src)}`);continue}
      if(src.kind==='drop'&&!Object.hasOwn(drops,src.foe))fail(`物品 ${id} 的掉落敌人不在表里：${src.foe}`)
      if(src.kind==='room'&&!(Number.isInteger(src.room)&&src.room>=0&&src.room<rooms.length))
        fail(`物品 ${id} 的来源房间非法：${src.room}`)
    }
  }
  return errors
}

// 价格与来源。未知物品 cost 为 0，于是永远买不起。
export function itemCost(data,id){
  const cost=ecoOf(data)?.items?.[id]?.cost
  return typeof cost==='number'&&Number.isFinite(cost)?cost:0
}
export function sourceOf(data,id){return ecoOf(data)?.items?.[id]?.source??null}
export function shopStock(data){
  const priced=ecoOf(data)?.items
  if(!isObj(priced))return []
  return Object.keys(priced).filter(id=>priced[id]?.source?.kind==='shop').sort()
}
export const dropPool=(data,foe)=>{
  const priced=ecoOf(data)?.items
  if(!isObj(priced))return []
  return Object.keys(priced).filter(id=>priced[id]?.source?.kind==='drop'&&priced[id].source.foe===foe).sort()
}

// rng 可以是 0–1 的数（用黄金比例散列成确定序列），或 i=>0–1 的确定函数。
const unit=v=>Math.min(Math.max(Number.isFinite(v)?v:0,0),1-Number.EPSILON)
const fract=v=>v-Math.floor(v)
function sequencer(rng){
  if(typeof rng==='function')return i=>unit(rng(i))
  const seed=Math.abs(Number.isFinite(rng)?rng:0)
  return i=>unit(fract(seed*Math.SQRT2+i*GOLDEN))
}

// 击杀掉落：{currency, items}。同一 rng 结果永远相同；最多掉一件该敌人的专属物品。
// 掉落表只按四档（hound / guard / seer / boss）登记；没登记的敌人按图鉴 tier 回退到同档。
export function dropsFor(data,type,rng=0){
  const eco=ecoOf(data),tier=isObj(eco?.drops?.[type])?type:foe(data,type)?.tier
  const range=eco?.drops?.[tier]
  if(!isObj(range))return {currency:0,items:[]}
  const at=sequencer(rng),min=Math.max(0,Math.trunc(range.min))
  const span=Math.max(0,Math.trunc(range.max)-min)+1
  const pool=dropPool(data,tier),chance=Number.isFinite(eco.dropChance)?eco.dropChance:0
  const hit=pool.length&&at(1)<chance?pool[Math.floor(at(2)*pool.length)%pool.length]:null
  return {currency:min+Math.floor(at(0)*span),items:hit?[hit]:[]}
}

// 袋子 {currency, owned:[]}。所有函数都不改传入对象；买不起时原样返回同一个袋子。
const owns=(bag,id)=>Array.isArray(bag?.owned)&&bag.owned.includes(id)
const coins=bag=>typeof bag?.currency==='number'&&Number.isFinite(bag.currency)?bag.currency:0
const ownedBy=bag=>Array.isArray(bag?.owned)?[...bag.owned]:[]

export function newBag(data){
  const eco=ecoOf(data),priced=eco?.items
  const owned=isObj(priced)?Object.keys(priced).filter(id=>priced[id]?.source?.kind==='start').sort():[]
  return {currency:Number.isInteger(eco?.start)?eco.start:0,owned}
}
export function canAfford(bag,id,data){
  const cost=itemCost(data,id)
  return cost>0&&!owns(bag,id)&&coins(bag)>=cost
}
export function buy(bag,id,data){
  if(!canAfford(bag,id,data))return isObj(bag)?bag:{currency:0,owned:[]}
  return {currency:bag.currency-itemCost(data,id),owned:[...ownedBy(bag),id]}
}
// 进账：loot 形如 dropsFor 的返回；同一物品只记一次。
export function earn(bag,loot){
  const owned=ownedBy(bag)
  for(const id of Array.isArray(loot?.items)?loot.items:[])if(!owned.includes(id))owned.push(id)
  return {currency:coins(bag)+(Number.isFinite(loot?.currency)?Math.max(0,Math.trunc(loot.currency)):0),owned}
}

// 死亡掉落（GDD §5.1）：全部余烬留在倒下的位置；没带余烬再死一次，上一次的就消失。
export function dropStain(bag,where){
  const amount=coins(bag)
  return {bag:{...bag,currency:0},stain:amount>0?{room:where.room,x:where.x,y:where.y,amount}:null}
}
export function recoverStain(bag,stain){
  if(!stain)return {bag,stain}
  return {bag:{...bag,currency:coins(bag)+stain.amount},stain:null}
}
export const atStain=(stain,room,x,y)=>!!stain&&stain.room===room&&Math.abs(x-stain.x)<36&&Math.abs(y-stain.y)<64

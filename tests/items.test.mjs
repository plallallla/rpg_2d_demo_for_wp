import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveBuild} from '../src/sim/build.mjs'
import {createWorld, step} from '../src/sim/world.mjs'
import {applyItems, loadItems, validateItems, itemCost, sourceOf, shopStock, dropPool, dropsFor,
  newBag, canAfford, buy, earn, dropStain, recoverStain, atStain, LIMITS} from '../src/adventure/items.mjs'
import {openWardrobe, editWardrobe, commitWardrobe, drawWardrobe, itemPool} from '../src/adventure/wardrobe.mjs'
import {rooms, names as foeNames} from '../src/adventure/route.mjs'

const raw=readFileSync(new URL('../data/items.json',import.meta.url),'utf8')
const data=JSON.parse(raw)
const base=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const c=applyItems(base,data)
const slots=Object.keys(data.slots),names=Object.keys(data.presets)
const family=slot=>slot.replace(/[LR]$/,'')
const families=[...new Set(slots.map(family))]
const surfaces=Object.keys(base.build.surfaces)
const ids=Object.keys(data.items)
const power=item=>Object.values(item[3]).reduce((sum,v)=>sum+Math.max(v,0),0)
const build=(name,surface)=>resolveBuild(c,data.presets[name],surface)
const modified=(fn,rawText=raw)=>{const copy=structuredClone(data);fn(copy);return [copy,rawText]}

// 与 wardrobe.test.mjs 同款的记录型画布：中文一.em，ASCII 约半个。
function mock(){
  const texts=[]
  const ctx={
    texts,fillStyle:'#000',strokeStyle:'#000',font:'500 12px serif',textAlign:'left',
    textBaseline:'alphabetic',lineWidth:1,globalAlpha:1,globalCompositeOperation:'source-over',
    shadowColor:'',shadowBlur:0,
    fillRect(){},strokeRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},stroke(){},fill(){},
    save(){},restore(){},setLineDash(){},translate(){},rotate(){},scale(){},
    fillText(str,x,y){texts.push({str:String(str),x,y,align:this.textAlign,size:parseFloat(this.font.match(/[\d.]+px/)?.[0])||12})},
    measureText(str){
      const size=parseFloat(this.font.match(/[\d.]+px/)?.[0])||12
      let width=0
      for(const ch of String(str))width+=ch.charCodeAt(0)>255?size:size*.55
      return {width}
    },
    createLinearGradient(){return {addColorStop(){}}}
  }
  return ctx
}
const box=t=>{
  let w=0
  for(const ch of t.str)w+=ch.charCodeAt(0)>255?t.size:t.size*.55
  const x0=t.align==='center'?t.x-w/2:t.align==='right'?t.x-w:t.x
  return [x0,x0+w,t.y-t.size,t.y+3,t.str]
}

test('items.json 通过校验：18 槽位 / 65 物品 / 7 预设，每个族 ≥3 件',()=>{
  assert.deepEqual(validateItems(data,LIMITS,raw),[])
  assert.ok(slots.length>=LIMITS.slots,slots.length)
  assert.ok(ids.length>=LIMITS.items,ids.length)
  assert.ok(names.length>=LIMITS.presets,names.length)
  for(const slot of slots)assert.ok(itemPool(c,slot).length>=LIMITS.perSlot,slot)
  // 成对槽位（L/R）共用同一个族，其余一一对应
  for(const fam of families)assert.ok(slots.some(slot=>family(slot)===fam),fam)
  // 旧表里的预设名与全部旧物品 id 保持不变，旧存档与 trials / world 的默认配装才不会失效
  for(const name of Object.keys(base.build.presets))assert.ok(data.presets[name],'预设 '+name)
  for(const id of Object.keys(base.build.items)){
    assert.ok(data.items[id],'物品 '+id)
    assert.equal(data.items[id][0],base.build.items[id][0],id+' 换了族')
  }
})

test('每个族都有「无加成轻件」与「强加成重件」两极，重件更贵',()=>{
  for(const fam of families){
    const own=ids.filter(id=>data.items[id][0]===fam)
    const bare=own.filter(id=>!Object.keys(data.items[id][3]).length)
    assert.ok(bare.length>=1,fam+' 缺无加成轻件')
    const heavy=own.reduce((a,b)=>data.items[a][2]>=data.items[b][2]?a:b)
    assert.ok(power(data.items[heavy])>=10,fam+' 最重的 '+heavy+' 加成不够强')
    assert.ok(bare.every(id=>data.items[id][2]<data.items[heavy][2]),fam+' 轻件应更轻')
    assert.ok(bare.every(id=>data.economy.items[id].cost<data.economy.items[heavy].cost),fam+' 强件应更贵')
    // 配装页一次只列四行加成，超过四行会压到提示文字
    for(const id of own)assert.ok(Object.keys(data.items[id][3]).length<=4,id+' 加成超过四项')
  }
})

test('每件物品：cost 为正、source 合法、掉落与房间来源可追溯',()=>{
  const foes=Object.keys(data.economy.drops)
  assert.ok(foes.length>=3)
  for(const foe of foes)assert.ok(Object.hasOwn(foeNames,foe),'未知敌人 '+foe)
  const seen=new Set()
  for(const id of ids){
    const cost=itemCost(data,id)
    assert.ok(Number.isFinite(cost)&&cost>0,id+' cost')
    const src=sourceOf(data,id)
    assert.ok(src&&['start','shop','drop','room'].includes(src.kind),id+' source')
    if(src.kind==='drop'){assert.ok(foes.includes(src.foe),id+' foe');assert.ok(dropPool(data,src.foe).includes(id))}
    if(src.kind==='room')assert.ok(Number.isInteger(src.room)&&src.room>=0&&src.room<rooms.length,id+' room')
    seen.add(src.kind)
    assert.equal(cost,data.economy.items[id].cost)
  }
  assert.deepEqual([...seen].sort(),['drop','room','shop','start'],'四种来源都要用到')
  assert.equal(itemCost(data,'nope'),0)
  assert.equal(sourceOf(data,'nope'),null)
  assert.ok(shopStock(data).length>=6)
  for(const id of shopStock(data))assert.equal(sourceOf(data,id).kind,'shop')
})

test('每套预设在三种地面都能 resolveBuild，彼此不同，且定位与数值相符',()=>{
  assert.ok(names.length>=6)
  const signatures=new Set()
  for(const name of names){
    assert.ok(typeof data.lore.presets[name]==='string'&&data.lore.presets[name].length>=8,name+' 缺定位')
    for(const surface of surfaces){
      const b=build(name,surface)
      assert.equal(b.surface,surface)
      for(const key of ['weight','capacity','grip','inertia','speed','drive','brake','turn','air','drag'])
        assert.ok(Number.isFinite(b[key]),name+'.'+key)
      assert.ok(b.weight<=b.capacity*1.6,name+' 超载到钳位')
      signatures.add(name+':'+surface+':'+[b.speed.toFixed(1),b.drive.toFixed(1),b.grip.toFixed(3)].join('/'))
    }
    const w=createWorld(c,build(name,'stone'))
    w.hero.vx=260
    const x=w.hero.x
    while(w.hero.vx>0&&w.tick<100)step(w,{axis:-1},c)
    assert.ok(w.tick<100,name+' 应能停下')
  }
  assert.equal(signatures.size,names.length*surfaces.length,'预设 / 地面组合应各有数值')
  const rank=(surface,key)=>[...names].sort((a,b)=>build(a,surface)[key]-build(b,surface)[key])
  for(const surface of surfaces){
    // 极速 / 空中控制 / 重量 / 负重与抓地无关，三种地面结论一致
    assert.equal(rank(surface,'speed').at(-1),'游隼',surface+' 极速最高')
    assert.equal(rank(surface,'air').at(-1),'游隼',surface+' 空中控制最高')
    assert.equal(rank(surface,'speed')[0],'驮工',surface+' 极速最低')
    assert.equal(rank(surface,'weight')[0],'素身',surface+' 最轻')
  }
  for(const surface of surfaces.filter(s=>s!=='ice')){
    // 冰面上一切由冰爪决定，起步 / 转向 / 制动只在石板与木板上比
    assert.equal(rank(surface,'drive').at(-1),'夜枭',surface+' 起步最高')
    assert.equal(rank(surface,'turn').at(-1),'夜枭',surface+' 转向最高')
    assert.equal(rank(surface,'brake').at(-1),'驮工',surface+' 制动最强')
  }
  assert.equal(Math.max(...names.map(n=>build(n,'stone').capacity)),71)
  assert.ok(names.filter(n=>build(n,'stone').capacity===71).every(n=>n==='驮工'),'驮工 负重上限最高')
  assert.equal(Math.max(...names.map(n=>build(n,'ice').grip)),build('冰面客','ice').grip)
  // 铁卫：三种地面里最差的那种也不打滑
  const worst=names.map(n=>[n,Math.min(...surfaces.map(s=>build(n,s).grip))]).sort((a,b)=>b[1]-a[1])
  assert.equal(worst[0][0],'铁卫')
  assert.ok(worst[0][1]>=.75,'铁卫 最差抓地 '+worst[0][1])
})

test('applyItems 不改动传入配置，保留 surfaces / capacity / baseWeight，挂 economy',()=>{
  const before=JSON.stringify(base)
  const out=applyItems(base,data)
  assert.equal(JSON.stringify(base),before)
  assert.notEqual(out,base)
  assert.notEqual(out.build,base.build)
  assert.deepEqual(out.build.slots,data.slots)
  assert.deepEqual(out.build.stats,data.stats)
  assert.deepEqual(out.build.items,data.items)
  assert.deepEqual(out.build.presets,data.presets)
  assert.equal(out.build.surfaces,base.build.surfaces)
  assert.equal(out.build.capacity,base.build.capacity)
  assert.equal(out.build.baseWeight,base.build.baseWeight)
  assert.deepEqual(Object.keys(out.build).sort(),['baseWeight','capacity','items','presets','slots','stats','surfaces'])
  assert.equal(out.economy,data.economy)
  assert.equal(out.player,base.player)
  assert.equal(out.room,base.room)
  assert.equal(JSON.parse(JSON.stringify(out)).economy.currency,'余烬')
  assert.equal(base.economy,undefined)
  assert.throws(()=>applyItems(null,data),TypeError)
  assert.throws(()=>applyItems({},data),TypeError)
  assert.throws(()=>applyItems(base,null),TypeError)
  assert.deepEqual(commitWardrobe(openWardrobe(c,createWorld(c,build('铁卫','wood'))),c),build('铁卫','wood'))
})

test('validateItems 对各类非法数据各自报错',()=>{
  const cases=[
    ['加成键不在 stats 里',d=>{d.items.hood[3].jump=10},'加成键不在 stats 里'],
    ['物品族没有对应槽位',d=>{d.items.hood[0]='capet'},'没有对应槽位'],
    ['预设引用不存在的物品',d=>{d.presets.猎人.coat='nope'},'引用不存在的物品'],
    ['预设装了别的族',d=>{d.presets.猎人.coat='helm'},'族的物品'],
    ['预设引用不存在的槽位',d=>{d.presets.猎人.pocket='hood'},'引用不存在的槽位'],
    ['槽位不足',d=>{for(const k of ['cape','belt','charm','mask'])delete d.slots[k]},'槽位不足'],
    ['物品不足',d=>{for(const id of ids.slice(0,10))delete d.items[id]},'物品不足'],
    ['每族件数不足',d=>{delete d.items.fork},'槽位族 tongue 物品不足'],
    ['重复 id',d=>d,'重复 id：bar',raw.replace('"bone": ["nose"','"bar": ["nose"')],
    ['cost 非正',d=>{d.economy.items.hood.cost=0},'cost 非正'],
    ['缺 cost',d=>{delete d.economy.items.hood},'缺 cost / source'],
    ['source 非法',d=>{d.economy.items.hood.source={kind:'steal'}},'source 非法'],
    ['掉落敌人不在表里',d=>{d.economy.items.raven.source.foe='wraith'},'掉落敌人不在表里'],
    ['来源房间非法',d=>{d.economy.items.membrane.source.room=rooms.length},'来源房间非法'],
    ['缺定位',d=>{delete d.lore.presets.驮工},'缺一句定位'],
    ['stats 缺必要属性',d=>{delete d.stats.turn},'stats 缺必要属性'],
    ['重量非法',d=>{d.items.plate[2]=-16},'重量非法'],
    ['掉落表区间非法',d=>{d.economy.drops.hound={min:6,max:2}},'掉落表 hound 区间非法'],
    ['economy.items 多出未知物品',d=>{d.economy.items.ghost={cost:1,source:{kind:'shop'}}},'多出未知物品'],
    ['预设不足',d=>{for(const n of names.slice(3))delete d.presets[n]},'预设不足']
  ]
  assert.ok(cases.length>=6)
  for(const [label,fn,text,rawText] of cases){
    const [copy,copyRaw]=modified(fn,rawText??raw)
    const errors=validateItems(copy,LIMITS,copyRaw)
    assert.ok(errors.some(e=>e.includes(text)),label+' → '+JSON.stringify(errors))
  }
  assert.deepEqual(validateItems(null),['items 数据不是对象'])
  assert.deepEqual(validateItems({}),validateItems({}))
  assert.ok(validateItems({}).length>=10)
  // 文件本身没有重复 id（JSON.parse 会吞掉重复键，只能从原文数）
  assert.deepEqual(validateItems(data,LIMITS,raw),[])
})

test('loadItems：默认路径、透传 JSON、失败抛错',async()=>{
  const real=globalThis.fetch,calls=[]
  globalThis.fetch=async url=>{calls.push(url);return {ok:true,status:200,json:async()=>data}}
  try{
    assert.deepEqual(await loadItems(),data)
    assert.deepEqual(await loadItems('data/other.json'),data)
    assert.deepEqual(calls,['data/items.json','data/other.json'])
    globalThis.fetch=async()=>({ok:false,status:404})
    await assert.rejects(loadItems('data/missing.json'),/404/)
  }finally{globalThis.fetch=real}
})

test('dropsFor：同一 rng 结果确定、货币在区间内、物品只来自该敌人',()=>{
  for(const [foe,range] of Object.entries(data.economy.drops)){
    const pool=dropPool(data,foe),seen=new Set()
    let withItem=0
    for(let i=0;i<=200;i++){
      const s=i/200,r=dropsFor(data,foe,s)
      assert.deepEqual(r,dropsFor(data,foe,s),foe+' 应确定')
      assert.ok(Number.isInteger(r.currency)&&r.currency>=range.min&&r.currency<=range.max,foe+' '+s+' '+r.currency)
      assert.ok(r.items.length<=1&&r.items.every(id=>pool.includes(id)),foe+' '+JSON.stringify(r.items))
      seen.add(r.currency)
      if(r.items.length)withItem++
    }
    assert.ok(seen.size>=Math.min(3,range.max-range.min+1),foe+' 货币应有变化')
    assert.ok(!pool.length||withItem>0&&withItem<200,foe+' 物品掉落应有中有无')
  }
  // rng 也可以是 i=>0–1 的确定函数：第 0 位定货币，第 1 位定是否掉，第 2 位定掉哪件
  const hound=dropPool(data,'hound')
  assert.deepEqual(dropsFor(data,'hound',()=>0),{currency:2,items:[hound[0]]})
  assert.deepEqual(dropsFor(data,'hound',()=>0.999),{currency:5,items:[]})
  assert.deepEqual(dropsFor(data,'hound',i=>[0.999,0,0.999][i]),{currency:5,items:[hound.at(-1)]})
  assert.deepEqual(dropsFor(data,'hound',()=>1),{currency:5,items:[]},'越界的 rng 被钳回区间')
  assert.deepEqual(dropsFor(data,'wraith',0.5),{currency:0,items:[]})
  assert.deepEqual(dropsFor(data,'hound'),dropsFor(data,'hound',0))
  assert.deepEqual(dropsFor({},'hound',0.5),{currency:0,items:[]})
})

test('dropsFor：掉落表只登记四档，新敌人按图鉴 tier 回退到同档，图鉴没有的不掉',()=>{
  for(const [type,tier] of [['wretch','hound'],['stitcher','guard'],['shade','seer'],['bishop','boss']]){
    for(const s of [0,0.25,0.5,0.75,0.999])assert.deepEqual(dropsFor(data,type,s),dropsFor(data,tier,s),type+' 应按 '+tier+' 档掉落')
  }
  assert.deepEqual(dropsFor(data,'nope',0.5),{currency:0,items:[]})
})

test('buy：余额不足返回原袋子，足够时扣钱加入 owned，从不改动传入对象',()=>{
  const bag={currency:20,owned:['hood']}
  const snapshot=JSON.stringify(bag)
  assert.equal(buy(bag,'plate',data),bag,'买不起返回同一个袋子')
  assert.equal(canAfford(bag,'plate',data),false)
  assert.equal(buy(bag,'nope',data),bag)
  assert.equal(canAfford(bag,'nope',data),false)
  assert.equal(buy(bag,'hood',data),bag,'已拥有不可重复购买')
  assert.equal(canAfford(bag,'hood',data),false)
  assert.equal(buy(null,'hood',data).currency,0)
  assert.equal(canAfford(null,'hood',data),false)
  assert.equal(buy(undefined,'hood',data).owned.length,0)
  const out=buy(bag,'brim',data)
  assert.deepEqual(out,{currency:0,owned:['hood','brim']})
  assert.equal(JSON.stringify(bag),snapshot)
  assert.notEqual(out,bag)
  assert.deepEqual(buy(bag,'spikes',data),bag,'44 余烬买不起')
  const twice=buy(buy({currency:100,owned:[]},'spikes',data),'brim',data)
  assert.deepEqual(twice,{currency:36,owned:['spikes','brim']})
  assert.notEqual(twice.owned,bag.owned)
})

test('newBag / earn：起始袋、进账合并、重复物品只记一次',()=>{
  const bag=newBag(data)
  assert.deepEqual(bag,{currency:data.economy.start,owned:ids.filter(id=>sourceOf(data,id).kind==='start').sort()})
  assert.equal(bag.currency,30)
  assert.ok(bag.owned.length>=16,'每个族的轻件都在起始袋里')
  const snapshot=JSON.stringify(bag)
  const paid=earn(bag,{currency:9,items:['raven','hood','raven']})
  assert.deepEqual(paid,{currency:39,owned:[...bag.owned,'raven']})
  assert.equal(JSON.stringify(bag),snapshot)
  const loot=dropsFor(data,'guard',0.4)
  assert.equal(loot.items.length,1,'guard 在 rng=0.4 时掉一件')
  assert.deepEqual(earn(bag,loot),{currency:30+loot.currency,owned:[...bag.owned,...loot.items]})
  assert.deepEqual(earn(bag,dropsFor(data,'guard',0)),{currency:36,owned:bag.owned},'没掉东西只进钱')
  assert.deepEqual(earn(null,{currency:5,items:['raven']}),{currency:5,owned:['raven']})
  assert.deepEqual(earn(bag,null),{currency:30,owned:bag.owned})
  assert.deepEqual(newBag({}),{currency:0,owned:[]})
})

test('配装页读的是 applyItems 后的 18 个槽位，960×540 内排得下、文字不重叠',()=>{
  const w=createWorld(c,build('驮工','ice'))
  const s=openWardrobe(c,w)
  assert.equal(s.surface,'ice')
  for(const [i,slot] of slots.entries()){
    s.index=i
    const ctx=mock()
    drawWardrobe(ctx,s,c)
    const txt=ctx.texts.map(t=>t.str)
    assert.ok(txt.includes(c.build.slots[slot]),slot)
    for(const id of itemPool(c,slot))assert.ok(txt.includes(c.build.items[id][1]),id+' 应列出')
    const boxes=ctx.texts.map(box)
    for(const [x0,x1,y0,y1,label] of boxes)
      assert.ok(x0>=0&&x1<=960&&y0>=0&&y1<=540,'越界 '+label+' '+[x0,x1,y0,y1])
    for(let a=0;a<boxes.length;a++)for(let b=a+1;b<boxes.length;b++){
      const [ax0,ax1,ay0,ay1,al]=boxes[a],[bx0,bx1,by0,by1,bl]=boxes[b]
      if(ax0<bx1-.5&&bx0<ax1-.5&&ay0<by1-.5&&by0<ay1-.5)assert.fail('重叠 '+al+' / '+bl)
    }
  }
  // 7 套预设都能用数字键套用并提交
  names.forEach((name,i)=>{
    editWardrobe(s,'Digit'+(i+1),c)
    assert.equal(s.preset,name)
    assert.deepEqual(commitWardrobe(s,c),build(name,'ice'))
  })
  editWardrobe(s,'Digit9',c)
  assert.ok(names.includes(s.preset),'越界预设不改状态')
})

test('死亡掉落：余烬留在倒下的位置，回去可回收，没回收再死一次就消失（GDD §5.1）',()=>{
  const where={room:1,x:400,y:450}
  const first=dropStain(earn(newBag(data),dropsFor(data,'boss',.3)),where)
  assert.equal(first.bag.currency,0)
  assert.equal(first.stain.amount,30+dropsFor(data,'boss',.3).currency)
  assert.equal(first.stain.room,1)
  assert.equal(atStain(first.stain,1,where.x+30,where.y-40),true,'同房走到旁边即可回收')
  assert.equal(atStain(first.stain,1,where.x+40,where.y),false,'离太远不回收')
  assert.equal(atStain(first.stain,2,where.x,where.y),false,'别的房间不回收')
  const back=recoverStain(first.bag,first.stain)
  assert.equal(back.stain,null)
  assert.equal(back.bag.currency,first.stain.amount)
  assert.equal(back.bag.owned.length,newBag(data).owned.length,'装备不掉')
  const again=dropStain(first.bag,{room:3,x:100,y:450})
  assert.equal(again.stain,null,'身无余烬再死：上一次的消失')
  const stash=dropStain(earn(first.bag,{currency:7}),where)
  assert.equal(stash.bag.currency,0)
  assert.equal(stash.stain.amount,7,'只掉这一趟新捡的')
})
test('配装间标题行显示当前余烬',()=>{
  const s={...openWardrobe(c,null),bag:{currency:57,owned:[]}}
  const ctx=mock()
  drawWardrobe(ctx,s,c)
  const line=ctx.texts.map(t=>t.str).find(str=>str.includes('余烬 57'))
  assert.ok(line,'标题行应含「余烬 57」')
  assert.ok(line.includes('重量')&&line.includes('预设'),'与原有信息同一行')
})

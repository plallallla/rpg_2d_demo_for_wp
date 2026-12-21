import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveBuild} from '../src/sim/build.mjs'
import {createWorld} from '../src/sim/world.mjs'
import {openWardrobe,editWardrobe,commitWardrobe,drawWardrobe,wardrobeChanged,itemPool}
  from '../src/adventure/wardrobe.mjs'

const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const slots=Object.keys(c.build.slots),names=Object.keys(c.build.presets)
const PANEL_H=378
const world=()=>createWorld(c,resolveBuild(c,c.build.presets.猎人,'stone'))

// Records every draw call; CJK measures one em, ASCII about half, like a real context.
function mock(){
  const calls=[],texts=[]
  const ctx={
    calls,texts,fillStyle:'#000',strokeStyle:'#000',font:'500 12px serif',textAlign:'left',
    textBaseline:'alphabetic',lineWidth:1,globalAlpha:1,globalCompositeOperation:'source-over',
    shadowColor:'',shadowBlur:0,
    fillRect(...a){calls.push(['fillRect',...a])},
    strokeRect(...a){calls.push(['strokeRect',...a])},
    beginPath(){calls.push(['beginPath'])},
    closePath(){},
    moveTo(...a){calls.push(['moveTo',...a])},
    lineTo(...a){calls.push(['lineTo',...a])},
    stroke(){calls.push(['stroke'])},
    fill(){calls.push(['fill'])},
    save(){calls.push(['save'])},
    restore(){calls.push(['restore'])},
    setLineDash(){},translate(){},rotate(){},scale(){},
    fillText(str,x,y){
      calls.push(['fillText',str,x,y])
      texts.push({str:String(str),x,y,align:this.textAlign,size:parseFloat(this.font.match(/[\d.]+px/)?.[0])||12})
    },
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

test('开启：编辑态独立于世界，槽位全来自数据',()=>{
  const w=world(),before=JSON.stringify(w.build)
  const s=openWardrobe(c,w)
  assert.deepEqual(s.gear,{...c.build.presets.猎人})
  assert.notEqual(s.gear,w.build.gear)
  assert.deepEqual(s.preview,resolveBuild(c,c.build.presets.猎人,'stone'))
  assert.equal(s.index,0)
  assert.equal(s.preset,null)
  assert.equal(s.surface,'stone')
  assert.equal(wardrobeChanged(s,c),0)
  editWardrobe(s,'ArrowRight',c)
  assert.equal(JSON.stringify(w.build),before)
  assert.deepEqual(openWardrobe(c,w),openWardrobe(c,w))
})

test('↑↓ 遍历全部槽位并回绕，未知按键不动状态',()=>{
  const s=openWardrobe(c,world()),seen=[]
  for(let i=0;i<slots.length;i++){seen.push(s.index);editWardrobe(s,'ArrowDown',c)}
  assert.deepEqual(seen,slots.map((_,i)=>i))
  assert.equal(s.index,0)
  editWardrobe(s,'ArrowUp',c)
  assert.equal(s.index,slots.length-1)
  for(let i=0;i<slots.length;i++)editWardrobe(s,'ArrowUp',c)
  assert.equal(s.index,slots.length-1,'一整圈回到原处')
  const snapshot=JSON.stringify(s)
  for(const code of ['KeyA','Enter','Escape','Tab','Space','PageDown','',null,undefined,7])editWardrobe(s,code,c)
  assert.equal(JSON.stringify(s),snapshot)
})

test('←→ 在同类物品间循环，两端都能卸下',()=>{
  const s=openWardrobe(c,world())
  for(const [i,slot] of slots.entries()){
    s.index=i
    delete s.gear[slot]
    const pool=itemPool(c,slot)
    assert.ok(pool.length>=1,slot)
    editWardrobe(s,'ArrowRight',c)
    assert.equal(s.gear[slot],pool[0],slot)
    for(let k=1;k<pool.length;k++){
      editWardrobe(s,'ArrowRight',c)
      assert.equal(s.gear[slot],pool[k],slot)
    }
    editWardrobe(s,'ArrowRight',c)
    assert.equal(s.gear[slot],undefined,slot+' 应回到卸下')
    editWardrobe(s,'ArrowLeft',c)
    assert.equal(s.gear[slot],pool[pool.length-1],slot+' 应左向回绕')
    editWardrobe(s,'ArrowLeft',c)
    assert.equal(s.gear[slot],pool.length>1?pool[pool.length-2]:undefined,slot)
    assert.equal(s.index,i,'更换不移动选择')
  }
})

test('Delete 卸下，Digit1/2/3 套用预设，越界预设忽略',()=>{
  const s=openWardrobe(c,world())
  names.forEach((name,i)=>{
    editWardrobe(s,'Digit'+(i+1),c)
    assert.deepEqual(s.gear,{...c.build.presets[name]})
    assert.equal(s.preset,name)
    assert.deepEqual(commitWardrobe(s,c),resolveBuild(c,c.build.presets[name],'stone'))
  })
  const snapshot=JSON.stringify(s)
  editWardrobe(s,'Digit9',c)
  assert.equal(JSON.stringify(s),snapshot)
  s.index=slots.indexOf('shoes')
  editWardrobe(s,'Delete',c)
  assert.equal(s.gear.shoes,undefined)
  const expected={...c.build.presets[names.at(-1)]}
  delete expected.shoes
  assert.deepEqual(commitWardrobe(s,c),resolveBuild(c,expected,'stone'))
  const bare=JSON.stringify(s)
  editWardrobe(s,'Delete',c)
  assert.equal(JSON.stringify(s),bare)
})

test('提交：预览即所得，板甲更重更钝，冰爪在冰面更稳',()=>{
  const s=openWardrobe(c,world())
  const light=resolveBuild(c,c.build.presets.猎人,'stone')
  s.gear={...c.build.presets.猎人,coat:'plate'}
  editWardrobe(s,'ArrowDown',c)
  const plate=commitWardrobe(s,c)
  assert.deepEqual(s.preview,plate)
  assert.deepEqual(plate,resolveBuild(c,{...c.build.presets.猎人,coat:'plate'},'stone'))
  assert.ok(plate.weight>light.weight&&plate.inertia>light.inertia)
  assert.ok(plate.speed<light.speed&&plate.brake<light.brake)
  assert.equal(wardrobeChanged(s,c),1)
  assert.deepEqual(commitWardrobe(s,c),commitWardrobe(s,c))
  const ice=openWardrobe(c,{build:resolveBuild(c,c.build.presets.铁卫,'ice')})
  assert.equal(ice.surface,'ice')
  assert.equal(commitWardrobe(ice,c).surface,'ice')
  const boots={...c.build.presets.铁卫,shoes:'boots'}
  assert.ok(commitWardrobe(ice,c).grip>resolveBuild(c,boots,'ice').grip)
})

test('空值与脏数据安全，提交永不抛错',()=>{
  const cases=[{},{build:null},{build:{}},
    {build:{gear:{coat:'boots',hat:'nope',ringL:'swift',socks:'helm'},surface:'lava'}}]
  for(const w of cases){
    const s=openWardrobe(c,w)
    assert.equal(s.surface,'stone')
    assert.deepEqual(s.gear,w.build?.gear?{ringL:'swift'}:{})
    assert.ok(s.preview&&Number.isFinite(s.preview.speed))
    assert.deepEqual(commitWardrobe(s,c),resolveBuild(c,s.gear,'stone'))
    const ctx=mock()
    drawWardrobe(ctx,s,c)
    assert.ok(ctx.texts.length>40)
  }
  const s=openWardrobe(c,world())
  s.preview=null
  s.index=99
  drawWardrobe(mock(),s,c)
  s.gear={hat:'plate',coat:'helm'}
  assert.deepEqual(commitWardrobe(s,c),resolveBuild(c,{},'stone'))
  const codes=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Delete','Digit1','Digit2','Digit3',
    'Digit7','KeyQ','Enter','Backspace']
  const chaos=openWardrobe(c,world())
  for(let i=0;i<240;i++){
    editWardrobe(chaos,codes[i%codes.length],c)
    assert.ok(Number.isFinite(chaos.preview.speed))
  }
  const build=commitWardrobe(chaos,c)
  for(const [slot,id] of Object.entries(build.gear)){
    assert.ok(c.build.items[id],'未知物品 '+id)
    assert.equal(c.build.items[id][0],slot.replace(/[LR]$/,''),'槽位不符 '+slot)
  }
})

test('绘制：中文分栏、全部槽位物品、单位增减与按键说明',()=>{
  const s=openWardrobe(c,world())
  editWardrobe(s,'Digit1',c)
  slots.forEach((slot,i)=>{
    s.index=i
    const ctx=mock()
    drawWardrobe(ctx,s,c)
    const txt=ctx.texts.map(t=>t.str)
    for(const cap of ['配 装 间','装 备 槽 位','选 中 槽 位','全 身 属 性'])assert.ok(txt.includes(cap),cap)
    assert.ok(txt.includes(c.build.slots[slot]),c.build.slots[slot])
    assert.ok(txt.includes('卸下'),slot+' 缺卸下项')
    for(const id of itemPool(c,slot))assert.ok(txt.includes(c.build.items[id][1]),c.build.items[id][1])
  })
  s.index=slots.indexOf('shoes')
  const ctx=mock()
  drawWardrobe(ctx,s,c)
  const txt=ctx.texts.map(t=>t.str)
  for(const need of ['选择槽位','更换 / 卸下','套用预设','Enter','Esc','应用','取消'])
    assert.ok(txt.some(t=>t.includes(need)),need)
  for(const need of ['kg','px/s','px/s²','%','×'])assert.ok(txt.includes(need),need)
  assert.ok(txt.some(t=>/^[+-]\d/.test(t)),'缺增减高亮')
  for(const name of names)assert.ok(txt.includes(name),'预设名 '+name)
  assert.ok(txt.some(t=>t.includes('处未应用')))
})

test('绘制：960×540 内不越界、文字不重叠、可重复且不改状态',()=>{
  const s=openWardrobe(c,world())
  editWardrobe(s,'Digit3',c)                     // 最宽的一组增减数字
  slots.forEach((slot,i)=>{
    s.index=i
    const ctx=mock()
    drawWardrobe(ctx,s,c)
    const boxes=ctx.texts.map(box)
    for(const [x0,x1,y0,y1,label] of boxes)
      assert.ok(x0>=0&&x1<=960&&y0>=0&&y1<=540,'越界 '+label+' '+[x0,x1,y0,y1])
    for(let a=0;a<boxes.length;a++)for(let b=a+1;b<boxes.length;b++){
      const [ax0,ax1,ay0,ay1,al]=boxes[a],[bx0,bx1,by0,by1,bl]=boxes[b]
      if(ax0<bx1-.5&&bx0<ax1-.5&&ay0<by1-.5&&by0<ay1-.5)assert.fail('重叠 '+al+' / '+bl)
    }
    const panels=ctx.calls.filter(call=>call[0]==='fillRect'&&call[4]===PANEL_H)
    assert.equal(panels.length,3,'三栏面板')
  })
  s.index=3
  const a=mock(),b=mock(),snapshot=JSON.stringify(s)
  drawWardrobe(a,s,c)
  drawWardrobe(b,s,c)
  assert.deepEqual(a.calls,b.calls)
  assert.equal(JSON.stringify(s),snapshot)
  drawWardrobe(mock(),null,c)
  drawWardrobe(null,s,c)
})

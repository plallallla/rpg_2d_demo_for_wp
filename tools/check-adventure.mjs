// Verify a static checkout, without a browser, network access or npm dependencies.
// This is a gate graph check, not a replacement for the real jump tests.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {resolve,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {rooms,enemies,progress,travel,reward,gates,platforms,bells,lectern,shrine} from '../src/adventure/route.mjs'
import {DEFAULT_ROOMS,validateRooms} from '../src/adventure/room-format.mjs'
import {validateItems} from '../src/adventure/items.mjs'
import {lore} from '../src/adventure/lore.mjs'
import {sheets,backgrounds} from '../src/adventure/art.mjs'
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
assert.equal(rooms.length,backgrounds.length*2)
for(let room=0;room<rooms.length;room++){
  for(const a of platforms(room)){
    assert.ok(0<=a.left&&a.left<a.right&&a.right<=960&&a.y>80&&a.y<450,rooms[room])
  }
  for(const p of [shrine(room),...(room===6?bells:[]),room===7?lectern:null].filter(Boolean)){
    assert.ok(platforms(room).some(a=>p.x>=a.left&&p.x<=a.right&&a.y===p.y),'Floating prop in '+rooms[room])
  }
}

// Nodes include the gate state: entering the shortcut on the far side is an
// action, not an unconditional edge. Verify all reachable states can still win.
const queue=[],seen=new Map(),parents=new Map(),winning=new Set(),places=new Set()
const sig=(i,p)=>[i,+p.key,+p.wing,+p.bridge,+p.shortcut,p.bells,+p.archive].join(':')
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
  if(enemies[i]==='boss'){
    assert.ok(p.key&&p.wing&&p.bridge,'Boss gate bypass: '+id)
    winning.add(id)
    continue
  }
  const after=structuredClone(p)
  if(enemies[i])reward(i,after)
  if(i===6&&after.bells<bells.length)add(i,{...after,bells:after.bells+1},id)
  if(i===7&&!after.archive)add(i,{...after,archive:true},id)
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

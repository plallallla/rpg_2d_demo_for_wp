// DOM-free driver for the adventure's real event handlers and boot cycle.
// Each test file runs in its own Node test process; storage survives a simulated reload.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readSave} from '../src/adventure/save.mjs'
import {applyItems, validateItems} from '../src/adventure/items.mjs'
const json=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'))
// 页面启动时把 data/items.json 装进配置；测试读档也用同一份配置
const items=json('data/items.json')
assert.deepEqual(validateItems(items),[])
const c=applyItems(json('data/demo-v1.json'),items)
const store=new Map()
const storage={getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}

async function shell(id){
  const elements=new Map(),listeners={},text=[]
  let frame
  const ctx=new Proxy({fillText(str){text.push(String(str))},globalAlpha:1},{
    get:(o,k)=>o[k]??(()=>({addColorStop(){},width:60}))
  })
  const element=()=>({dataset:{},hidden:true,addEventListener(){},replaceChildren(){},setAttribute(){},
    getContext(){return ctx},clientWidth:960,width:960,height:540,closest(){return null}})
  const $=name=>{
    if(!elements.has(name))elements.set(name,element())
    return elements.get(name)
  }
  Object.assign(globalThis,{
    document:{querySelector:$,createElement:element,fullscreenEnabled:false},
    window:{localStorage:storage,addEventListener(type,fn){(listeners[type]??=[]).push(fn)}},
    location:{search:''},matchMedia:()=>({matches:false}),devicePixelRatio:1,
    ResizeObserver:class {observe(){}},Image:class {async decode(){}},
    Audio:class {pause(){}async play(){}},requestAnimationFrame:fn=>{frame=fn},
    fetch:async path=>({ok:true,json:async()=>json(path)})
  })
  await import('../src/adventure/main.mjs?shell='+id)
  await new Promise(r=>setImmediate(r))
  assert.ok(frame,'boot: '+$('#note').textContent)
  const send=(type,code)=>{
    const e={type,code,target:$('canvas'),preventDefault(){}}
    for(const fn of listeners[type]||[])fn(e)
  }
  const key=code=>{send('keydown',code);send('keyup',code)}
  let now=performance.now()
  const tick=count=>{for(let i=0;i<count;i++)frame(now+=17)}
  return {$,text,key,send,tick}
}

test('冒险入口：暂停编辑、存档、继续与重开确认',async()=>{
  const {key,send,tick,$,text}=await shell('start')
  $('#play').onclick()
  tick(2)
  assert.equal($('#menu').hidden,true)
  key('Tab')
  assert.ok(text.some(label=>label.includes('未解之锁')))
  key('KeyP')
  key('Tab')
  assert.deepEqual(readSave(storage,c).p.pins,['0'])
  key('KeyB');key('Digit3');key('Escape')
  assert.deepEqual(readSave(storage,c).build.gear,c.build.presets.猎人)
  key('KeyB');key('Digit3');key('Enter')
  assert.deepEqual(readSave(storage,c).build.gear,c.build.presets.铁卫)
  key('Digit2');tick(4)
  send('keydown','KeyV');tick(130);send('keyup','KeyV')
  send('blur')
  assert.equal($('#menu').className,'paused')
  const saved=readSave(storage,c)
  assert.equal(saved.weapon,'great')
  key('Escape')
  assert.equal($('#menu').hidden,true)
  const resume=await shell('continue')
  assert.equal(resume.$('#play').textContent,'继续冒险')
  resume.$('#play').onclick()
  resume.tick(2)
  assert.deepEqual(readSave(storage,c).build.gear,saved.build.gear)
  const next=await shell('new')
  window.confirm=()=>false
  next.$('#fresh').onclick()
  assert.equal(readSave(storage,c).weapon,'great')
  window.confirm=()=>true
  next.$('#fresh').onclick()
  assert.equal(readSave(storage,c).weapon,'blade')
  assert.deepEqual(readSave(storage,c).p.pins,[])
})

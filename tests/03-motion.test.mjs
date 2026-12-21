import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {clock} from '../src/platform/clock.mjs'
import {step,createWorld} from '../src/sim/world.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const run=(w,i={})=>step(w,{axis:0,held:0,pressed:0,released:0,...i},c)
test('clock and catch-up',()=>{
  for(const fps of [30,60,120]){
    let n=0
    const timer=clock(60,5)
    for(let i=0;i<fps;i++)timer.advance(1000/fps,()=>n++)
    assert.equal(n,60)
    timer.advance(250,()=>n++)
    assert.equal(n,65)
  }
})
test('jump arc and platform',()=>{
  for(const held of [0,1]){
    const w=createWorld(c)
    w.hero.x=100
    run(w,{held,pressed:1})
    let min=450
    for(let i=0;i<60;i++){
      min=Math.min(min,w.hero.y)
      run(w,{held})
    }
    assert.equal(w.hero.y,held?324:450)
    assert.ok(held?min>240&&min<250:min>400)
  }
})
test('dash cooldown, walls, independent reset',()=>{
  const w=createWorld(c)
  for(let i=0;i<8;i++)run(w,{pressed:i?0:2})
  assert.equal(w.hero.x,372)
  while(w.tick<26)run(w)
  assert.equal(run(w,{pressed:2}).length,0)
  assert.equal(run(w).length,1)
  for(let i=0;i<200;i++)run(w,{axis:1})
  assert.equal(w.hero.x,944)
  assert.equal(createWorld(c).hero.x,260)
})
test('coyote boundary',()=>{
  for(const n of [6,7]){
    const w=createWorld(c)
    Object.assign(w.hero,{x:198,y:324,vx:300})
    run(w,{axis:1})
    for(let i=0;i<n;i++)run(w)
    run(w,{pressed:1,held:1})
    assert.equal(w.hero.vy<0,n===6)
  }
})
test('landing buffer and air dash',()=>{
  const w=createWorld(c)
  Object.assign(w.hero,{grounded:false,y:430,vy:120})
  run(w,{pressed:1,held:1})
  for(let i=0;i<6;i++)run(w,{held:1})
  assert.ok(w.hero.vy<0)
  // Dash close to the apex so the cooldown expires before landing.
  for(let i=0;i<20;i++)run(w,{held:1})
  assert.equal(run(w,{pressed:2}).length,1)
  for(let i=0;i<27;i++)run(w)
  assert.equal(run(w,{pressed:2}).length,0)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveBuild} from '../src/sim/build.mjs'
import {createWorld,step} from '../src/sim/world.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const base=c.build.presets.猎人
function stop(gear,surface,axis=0){
  const w=createWorld(c,resolveBuild(c,gear,surface))
  w.hero.vx=260
  const x=w.hero.x
  while(w.hero.vx>0 && w.tick<100)step(w,{axis},c)
  assert.ok(w.tick<100)
  return w.hero.x-x
}
test('mass increases stopping distance; turning brakes faster',()=>{
  assert.ok(stop({...base,coat:'plate'},'stone')>stop(base,'stone'))
  assert.ok(stop(base,'stone',-1)<stop(base,'stone'))
})
test('shoe and surface interaction',()=>{
  const spikes={...base,shoes:'spikes'}
  assert.ok(stop(base,'ice')>stop(base,'wood'))
  assert.ok(stop(spikes,'ice')<stop(base,'ice'))
  assert.ok(stop(spikes,'stone')>stop(base,'stone'))
})
test('surface has no effect in flight',()=>{
  const velocities=Object.keys(c.build.surfaces).map(surface=>{
    const w=createWorld(c,resolveBuild(c,base,surface))
    Object.assign(w.hero,{vx:180,grounded:false,y:300})
    step(w,{axis:0},c)
    return w.hero.vx
  })
  assert.equal(new Set(velocities).size,1)
})
test('slot matching and stacked accessories',()=>{
  assert.throws(()=>resolveBuild(c,{coat:'boots'},'ice'))
  const a=resolveBuild(c,{ringL:'swift'},'stone')
  const b=resolveBuild(c,{ringL:'swift',ringR:'swift'},'stone')
  assert.ok(b.speed>a.speed)
  for(const gear of Object.values(c.build.presets)){
    assert.ok(Number.isFinite(resolveBuild(c,gear,'stone').drive))
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createWorld,step} from '../src/sim/world.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
for(const result of ['lost','won']){
  test('训练场完整对局 '+result,()=>{
    const w=createWorld(c)
    const events=[]
    for(let t=0;t<1600&&!w.result;t++){
      const attack=result==='won'&&Math.abs(w.knight.x-w.hero.x)<92 && t%4===0
      events.push(...step(w,{axis:t<35?1:0,pressed:attack?4:0,held:attack?4:0,released:0},c))
    }
    assert.equal(w.result,result)
    assert.equal(events.filter(e=>e.type==='Ended').length,1)
    const end=w.tick
    assert.deepEqual(step(w,{axis:1,pressed:4,held:4,released:0},c),[])
    assert.equal(w.tick,end)
    const fresh=createWorld(c,w.build)
    assert.equal(fresh.knight.hp,c.knight.maxHp)
    assert.equal(fresh.hero.hp,c.player.maxHp)
    assert.equal(fresh.build.surface,w.build.surface)
  })
}

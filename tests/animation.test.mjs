import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {enter,stepRoom} from '../src/adventure/game.mjs'
import {progress,gates,platforms,rooms} from '../src/adventure/route.mjs'
import {drawActor} from '../src/adventure/poses.mjs'
import {drawTerrain} from '../src/adventure/terrain.mjs'
import {drawHero} from '../src/adventure/weapon.mjs'
import {drawEnemy} from '../src/adventure/enemy.mjs'
import {effects,belt} from '../src/adventure/feedback.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
test('all rooms: finite geometry and balanced Canvas state through movement and hits',()=>{
  let depth=0
  const ctx=new Proxy({canvas:{width:960,height:540},save(){depth++},restore(){depth--;assert.ok(depth>=0)}},{
    get:(o,k)=>o[k]??((...args)=>{
      if(args.some(a=>typeof a==='number'&&!Number.isFinite(a)))throw Error(k+' nonfinite')
      if(k==='arc')assert.ok(args[2]>=0)
      return {addColorStop(){},width:60}
    })
  })
  for(let room=0;room<rooms.length;room++){
    const p=progress()
    p.wing=true
    const w=enter(c,p,room)
    for(let i=0;i<220;i++){
      if(i===145)w.hurtAt=w.tick
      const pressed=({2:1,19:1,71:2,83:256,120:8,152:256,183:16})[i]??(i%13===0?4:0)
      stepRoom(w,{axis:i%100<75?1:-1,held:i<36?1:i>=120&&i<141?8:0,pressed,released:0},c)
      drawTerrain(ctx,w,platforms(room),w.knight?[]:gates(room,p))
      drawHero(ctx,w,drawActor)
      drawEnemy(ctx,w)
      effects(ctx,w,true)
      belt(ctx,w)
      assert.equal(depth,0)
    }
  }
})

import {loadArt,sheets,backgrounds} from '../src/adventure/art.mjs'
import {drawAtlas} from '../src/adventure/atlas.mjs'
import {paintGame,titleArt} from '../src/adventure/presentation.mjs'
import {take,advance,length} from '../src/adventure/rehearsal.mjs'

test('图鉴与实战共用全部图集；切换武器、拖帧和无图降级可绘制',async()=>{
  const art=await loadArt(url=>{
    const buf=readFileSync(url)
    assert.equal(buf.toString('ascii',8,12),'WEBP')
    return url.pathname.split('/').pop().split('.')[0]
  })
  assert.deepEqual(Object.keys(art).sort(),[...sheets].sort())
  const seen=new Set()
  let depth=0
  const ctx=new Proxy({
    canvas:{width:960,height:540},
    save(){depth++},
    restore(){assert.ok(--depth>=0)},
    drawImage(id,...coords){
      assert.ok(sheets.includes(id))
      seen.add(id)
      assert.ok(coords.every(Number.isFinite))
      if(coords.length===8){
        const [x,y,width,height]=coords
        const [sw,sh]=backgrounds.includes(id)?[1182,1330]:[2172,724]
        assert.ok(x>=0&&y>=0&&x+width<=sw&&y+height<=sh,id)
      }
    }
  },{get:(o,k)=>o[k]??((...args)=>{
    for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a),String(k))
    return {addColorStop(){},width:60}
  })})
  for(const mode of [art,{}])titleArt(ctx,take(c,0,'blade'),mode,30)
  for(let n=0;n<rooms.length;n++)for(const weapon of ['blade','great','spear']){
    let w=take(c,n,weapon)
    drawAtlas(ctx,w,n,art)
    paintGame(ctx,w,{}, {still:true})
    for(let i=0;i<length;i++){
      w=advance(w,i,c)
      if(i%7===0)paintGame(ctx,w,art,{hud:i%2===0})
      assert.equal(depth,0)
    }
  }
  assert.deepEqual([...seen].sort(),[...sheets].sort())
})

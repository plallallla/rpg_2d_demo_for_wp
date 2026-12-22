import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createTrial,step,choose} from '../src/adventure/trials.mjs'
import {drawTrial} from '../src/adventure/trial-view.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))
const input=(pressed=0,held=0,axis=0,released=0)=>({pressed,held,axis,released})

test('试炼 HUD：每一波、每种敌人都可绘制，几何有限、Canvas 状态平衡，文案随波次与增益变化',()=>{
  const text=[]
  let depth=0
  const ctx=new Proxy({canvas:{width:960,height:540},globalAlpha:1,save(){depth++},restore(){depth--;assert.ok(depth>=0)},
    fillText(str){text.push(String(str))}},
    {get:(o,k)=>o[k]??((...args)=>{
      if(args.some(a=>typeof a==='number'&&!Number.isFinite(a)))throw Error(k+' nonfinite')
      if(k==='arc')assert.ok(args[2]>=0)
      return {addColorStop(){},width:60}
    })})
  const run=createTrial(c,{seed:9})
  const paint=()=>{text.length=0;drawTrial(ctx,run,null,{best:1200});assert.equal(depth,0)}
  for(let wave=1;wave<=8;wave++){
    assert.equal(run.phase,'fight')
    paint()
    const info=run.wave
    assert.ok(text.some(s=>s==='第 '+info+' 波'),'wave title '+info)
    assert.ok(text.some(s=>s.includes('分数 '+run.score)),'score')
    assert.ok(text.some(s=>s==='最佳 1200'),'best')
    assert.ok(text.some(s=>s.includes('周期 ')),'cycle')
    // 走几帧出现连击横幅与开波标题
    if(wave===1){
      run.world.hero.x=run.world.knight.x-65
      for(let t=0;t<9;t++)step(run,input(t===0?4:0),c)
      paint()
      assert.ok(text.some(s=>s.startsWith('连击 1 · ×1')),'combo')
      assert.ok(text.some(s=>s.includes(' · 灰烬猎犬')),'banner')
    }
    run.world.knight.hp=0
    for(let t=0;t<12&&run.phase==='fight';t++)step(run,input(),c)
    assert.equal(run.phase,'offer')
    assert.equal(drawTrial(ctx,run,null),undefined)
    choose(run,c,run.offer[0])
  }
  const chips=Object.entries(run.upgrades).filter(([,n])=>n>0).length
  run.world.knight.cd=99999
  paint()
  const names=['磨刃','淬体','疾行','歇息','翼印','魂灯','抄本']
  assert.equal(names.filter(n=>text.some(s=>s.includes(n))).length,chips)
})

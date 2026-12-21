import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initResources,creditMeleeHit,applyExecuteReward} from '../src/sim/resources.mjs'
const c=JSON.parse(readFileSync(new URL('../data/demo-v1.json',import.meta.url)))

// 自建夹具：只放资源结算用到的字段，先 initResources 再按用例覆盖初始值
const make=(o={})=>{
  const w={tick:0,hero:{hp:100},knight:{hp:120},player:{}}
  initResources(w,c)
  Object.assign(w.hero,o.hero)
  Object.assign(w.player,o.player)
  return w
}
// combat 已扣血的 DamageRequest
const hit=(actionId,moveId='light1',extra={})=>({source:'hero',target:'knight',actionId,moveId,amount:8,...extra})
const chain=(w,start,ev)=>['light1','light2','light3'].forEach((id,i)=>creditMeleeHit(w,hit(start+i,id),c,ev))
const ofType=(ev,type)=>ev.filter(e=>e.type===type)

test('初始 3 弹、25 疯狂、进度 0',()=>{
  const w=make()
  assert.equal(w.player.ammo,3)
  assert.equal(w.player.madness,25)
  assert.equal(w.player.hitCredit,0)
  assert.equal(w.stats.refunds,0)
})

test('0 弹下三次独立第一段命中补 1 弹',()=>{
  const w=make({player:{ammo:0}}),ev=[]
  assert.equal(creditMeleeHit(w,hit(1),c,ev),0)
  assert.equal(w.player.hitCredit,1)
  assert.equal(creditMeleeHit(w,hit(2),c,ev),0)
  assert.equal(w.player.hitCredit,2)
  assert.equal(creditMeleeHit(w,hit(3),c,ev),1)
  assert.equal(w.player.ammo,1)
  assert.equal(w.player.hitCredit,0)
  assert.equal(w.stats.refunds,1)
  assert.deepEqual(ofType(ev,'Refund'),[{type:'Refund',tick:0,amount:1,ammo:1,hitCredit:0}])
})

test('完整三连补 2 弹：3 次进度 1 + 末段额外 1',()=>{
  const w=make({player:{ammo:0}}),ev=[]
  chain(w,1,ev)
  assert.equal(w.player.ammo,2)
  assert.equal(w.player.hitCredit,0)
  assert.equal(w.stats.refunds,2)
  assert.deepEqual(ofType(ev,'Refund').map(e=>e.amount),[2])
})

test('进度跨连段保留，重击计入但无末段奖励',()=>{
  const w=make({player:{ammo:0}}),ev=[]
  creditMeleeHit(w,hit(1,'light1'),c,ev)
  creditMeleeHit(w,hit(2,'heavy'),c,ev)
  assert.equal(w.player.ammo,0)
  assert.equal(w.player.hitCredit,2)
  creditMeleeHit(w,hit(3,'light2'),c,ev)
  assert.equal(w.player.ammo,1)
  for(let i=0;i<3;i++)creditMeleeHit(w,hit(4+i,'heavy'),c,ev)
  assert.equal(w.player.ammo,2)
  assert.equal(w.player.hitCredit,0)
})

test('重复有效步、过期 ID、枪击与敌方伤害不计进度',()=>{
  const w=make({player:{ammo:0}}),ev=[]
  creditMeleeHit(w,hit(5,'light1'),c,ev)
  assert.equal(creditMeleeHit(w,hit(5,'light1'),c,ev),0)
  assert.equal(creditMeleeHit(w,hit(4,'light1'),c,ev),0)
  assert.equal(creditMeleeHit(w,hit(6,'shot'),c,ev),0)
  assert.equal(creditMeleeHit(w,hit(7,'light1',{source:'knight',target:'hero'}),c,ev),0)
  assert.equal(w.player.hitCredit,1)
  // 挥空不产生 DamageRequest，本函数不会被调用
  assert.equal(creditMeleeHit(w,hit(6,'light1'),c,ev),0)
  assert.equal(w.player.hitCredit,2)
  assert.deepEqual(ofType(ev,'Refund'),[])
})

test('5 弹完整三连只增加 1；满弹也消耗已完成的进度',()=>{
  const w=make({player:{ammo:5}}),ev=[]
  chain(w,1,ev)
  assert.equal(w.player.ammo,6)
  assert.equal(w.stats.refunds,1)
  assert.equal(w.player.hitCredit,0)
  const full=make({player:{ammo:6}}),ev2=[]
  chain(full,1,ev2)
  assert.equal(full.player.ammo,6)
  assert.equal(full.stats.refunds,0)
  assert.equal(full.player.hitCredit,0)
  assert.deepEqual(ofType(ev2,'Refund'),[])
})

test('处决：回 2 弹、疯狂 −15、恢复 4% 最大生命；满血不溢出、HP=0 不复活',()=>{
  // 合同 §4.4 样例：3 弹 25 疯狂，枪反成功后 2 弹 26 疯狂
  const w=make({player:{ammo:2,madness:26},hero:{hp:80}}),ev=[]
  assert.deepEqual(applyExecuteReward(w,10,c,ev),{tick:0,ammo:2,madness:-15,hp:4})
  assert.equal(w.player.ammo,4)
  assert.equal(w.player.madness,11)
  assert.equal(w.hero.hp,84)
  assert.equal(ofType(ev,'ExecuteReward').length,1)
  chain(w,11,ev)
  assert.equal(w.player.ammo,6)
  const full=make({player:{ammo:2,madness:26}})
  applyExecuteReward(full,1,c,[])
  assert.equal(full.hero.hp,100)
  const dead=make({hero:{hp:0}})
  applyExecuteReward(dead,1,c,[])
  assert.equal(dead.hero.hp,0)
})

test('同一处决只奖励一次，击杀后仍结算，之后的刀击照常计数',()=>{
  const w=make({knight:{hp:0}}),ev=[]
  assert.equal(applyExecuteReward(w,7,c,ev).ammo,2)
  assert.equal(applyExecuteReward(w,7,c,ev),null)
  assert.equal(applyExecuteReward(w,6,c,ev),null)
  assert.equal(w.player.ammo,5)
  assert.equal(w.player.madness,10)
  assert.equal(ofType(ev,'ExecuteReward').length,1)
  assert.equal(creditMeleeHit(w,hit(7,'light1'),c,ev),0)
  assert.equal(creditMeleeHit(w,hit(8,'light1'),c,ev),0)
  assert.equal(w.player.hitCredit,1)
})

test('疯狂不小于零、不超过 100；弹药钳制在 [0,6]，处决回弹不算近战回弹',()=>{
  const low=make({player:{ammo:5,madness:10}})
  assert.deepEqual(applyExecuteReward(low,1,c,[]),{tick:0,ammo:1,madness:-10,hp:0})
  assert.equal(low.player.madness,0)
  assert.equal(low.player.ammo,6)
  assert.equal(low.stats.refunds,0)
  const high=make({player:{ammo:0,madness:100}})
  applyExecuteReward(high,1,c,[])
  assert.equal(high.player.madness,85)
  assert.equal(high.player.ammo,2)
})

test('重新 initResources 清空弹药、疯狂、进度与统计',()=>{
  const w=make({player:{ammo:6,madness:90,hitCredit:2}})
  initResources(w,c)
  assert.deepEqual([w.player.ammo,w.player.madness,w.player.hitCredit,w.stats.refunds],[3,25,0,0])
})

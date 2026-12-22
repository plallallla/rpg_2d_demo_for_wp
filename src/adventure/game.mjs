import {separate} from './contact.mjs'
import {createWorld} from '../sim/world.mjs'
import {stepMotion} from '../sim/motion.mjs'
import {enemies,gates,travel,platforms,hiddenLedges,hiddenProp,reward,shrine,bells,lectern,branchTarget,wardRooms} from './route.mjs'
import {createEnemy,updateEnemy} from './enemy.mjs'
import {updateWeapon} from './weapon.mjs'
import {syncVeil,advanceVeil,useSedative,onKill,rest,PEEK} from './veil.mjs'
import {DEFAULT_TABLE,gunTable} from './moves.mjs'
import {isElite} from './ai.mjs'

// 近战 / 枪械的展示名（表内 label；顺序即数字键与 HUD 顺序）
const labels = t => Object.fromEntries(Object.entries(t).map(([id, k]) => [id, k.label ?? id]));
export const weapons = labels(DEFAULT_TABLE.weapons)
export const guns = labels(DEFAULT_TABLE.guns)
// 精英：处决降疯更多，非处决击杀也降疯（图鉴 elite，缺省除猎犬外都是精英）
export const elite = (type, c) => isElite(type, c)
// 窥视起隐藏石台进入碰撞；外侧绞盘拉起的吊桥会把首层石台向右延长
export function layout(w,c){
  const shown=w.veil.index>=PEEK
  w.physics.room.oneWay=[...platforms(w.room),...(shown?hiddenLedges(w.room):[])]
  if(w.room===0&&w.progress.bridge)w.physics.room.oneWay[0].right=667
}
export function enter(c,p,room,weapon='blade',build,gun='pistol'){
  const w=createWorld(c,build)
  // 外部构造的进度（手札、试炼）可能没有疯狂字段
  p.madness??=0;p.curses??=[];p.sedatives??=0;p.truenames??=[];p.pickups??=[]
  p.cursed??=p.curses.length>0
  if(!p.visited.includes(room))p.visited.push(room)
  w.hero.x=235
  w.knight=enemies[room]&&!p.cleared.includes(room)?createEnemy(enemies[room],c):null
  // 魂灯庇护按 Boss 房的 ward 表判定：列表里的魂灯全部点亮，才能抵挡该 Boss 的一击
  const ward=wardRooms(room)
  Object.assign(w,{ward:ward.length>0&&ward.every(id=>p.lamps.includes(id)),room,weapon,gun,ammo:6,events:[],progress:p,airJump:false,
    echoes:[],empowerShot:false,
    physics:{...c,room:{...c.room,oneWay:[]}}})
  w.gunSpec=gunTable(c,gun)
  syncVeil(w,c)
  layout(w,c)
  return w
}
export function close(w,g){
  return Math.abs(w.hero.x-g.x)<65&&Math.abs(w.hero.y-g.y)<20&&w.hero.grounded
}
function resonate(w,target){
  const p=w.progress
  if(target===lectern){
    p.archive=true
    w.copiedAt=w.tick
    w.events.push('archive')
    return
  }
  const correct=target===bells[p.bells]
  p.bells=correct?p.bells+1:0
  w.ring={target,at:w.tick,correct}
  w.events.push(correct?target.sound:'wrong')
}
export function stepRoom(w,i,c){
  const h=w.hero,p=w.progress
  w.events=[]
  if(w.result)return w
  if(w.stop>0){
    w.stop--
    // Keep single taps during hit-stop; never replay a shot.
    w.pending=(w.pending||0)|(i.pressed&~16)
    return w
  }
  if(w.pending){i={...i,pressed:i.pressed|w.pending};w.pending=0}
  const prevFacing=h.facing,ground=h.grounded,enemy=w.knight,oldHP=enemy?.hp,tier=w.veil.index
  w.attackBox=w.dangerBox=null
  if(i.pressed&1024)useSedative(w,c)
  if(i.pressed&256){w.swapUntil=w.tick+24;w.switchTo=null}
  if(w.swapUntil>w.tick&&(!w.wp||w.wp.act==="idle")){
    w.swapUntil=0;w.swapAt=w.tick;w.events.push("click")
    const list=Object.keys(weapons)
    w.weapon=w.switchTo||list[(list.indexOf(w.weapon)+1)%list.length]
  }
  // 换枪（X / 滚轮 = 2048 轮换，6–8 直选）：立即切换，不影响近战动作
  if(i.pressed&2048){w.gunTo=null;w.gunSwapUntil=w.tick+1}
  if(w.gunSwapUntil>w.tick){
    w.gunSwapUntil=0;w.gunAt=w.tick;w.events.push("click")
    const list=Object.keys(guns)
    w.gun=w.gunTo&&guns[w.gunTo]?w.gunTo:list[(list.indexOf(w.gun)+1)%list.length]
    w.gunSpec=gunTable(c,w.gun)
  }
  if(p.wing&&!h.grounded&&!w.airJump&&w.tick>=w.player.coyoteUntil&&
    w.tick>=w.player.dashEnd&&(i.pressed&1)){
    w.takeoff={x:h.x,y:h.y,at:w.tick,life:22}
    w.flipAt=w.tick
    w.airJump=true
    w.player.coyoteUntil=w.tick+1
  }
  if(w.room===0&&p.bridge&&w.tick-(w.leverAt??-30)>=24){
    w.physics.room.oneWay[0].right=667
  }
  const moves=[]
  stepMotion(w,i,w.physics,moves)
  if(moves.length){
    w.rush={x:h.x,y:h.y,at:w.tick,life:13,dir:h.facing}
    w.events.push('dash')
  }
  if(h.grounded)w.airJump=false
  if(!ground&&h.grounded){
    w.landAt=w.tick
    w.touchdown={x:h.x,y:h.y,at:w.tick,life:14}
  }
  separate(w,'hero')
  updateWeapon(w,i,c)
  if(h.facing!==prevFacing){w.turnAt=w.tick;w.turnFrom=prevFacing}
  if(w.knight){
    if(w.knight.hp>0)updateEnemy(w)
    separate(w,'enemy')
  }
  advanceVeil(w,i,c)
  if(w.veil.index!==tier)layout(w,c)
  if(w.events.includes('hurt')){w.hurtAt=w.tick;w.stop=3}
  if(w.events.includes('parry')||w.events.includes('ward')){w.parryAt=w.tick;w.stop=5}
  if(w.knight){
    if(enemy.hp<oldHP){
      w.damage={at:w.tick,x:enemy.x,y:enemy.y,amount:oldHP-Math.max(0,enemy.hp)}
      w.stop=w.weapon==='great'?4:2
    }
    if(h.hp<=0)w.result='lost'
    else if(w.knight.hp<=0){
      w.ashes={x:enemy.x,y:enemy.y,at:w.tick,life:42}
      w.rewardAt=w.tick
      reward(w.room,p)
      onKill(w,c,elite(enemy.type,c),w.wp.act==='exec'&&w.wp.hit)
      w.events.push('reward')
      w.knight=null
      if(w.room===5)w.result='won'
    }
  }else if(h.hp<=0)w.result='lost'
  if(!w.result&&!w.knight){
    // Accept an interaction tapped just before landing at the destination.
    if(i.pressed&128)w.interactUntil=w.tick+12
    if(w.tick<w.interactUntil){
      const target=branchTarget(w.room,p,a=>close(w,a))
      if(target){
        resonate(w,target)
        w.interactUntil=0
      }
      const altar=shrine(w.room)
      if(altar&&close(w,altar)){
        w.interactUntil=0
        if(!p.lamps.includes(w.room)){p.lamps.push(w.room);w.litAt=w.tick;w.events.push('pickup')}
        // 存档点休息：回满生命、疯狂降至 35、清除诅咒
        rest(w,c)
      }
      const secret=hiddenProp(w.room)
      if(secret&&w.veil.index>=PEEK&&close(w,secret)){
        w.interactUntil=0
        if(secret.kind==='sedative'&& !p.pickups.includes(w.room)){p.pickups.push(w.room);p.sedatives++;w.events.push('pickup')}
        else if(secret.kind==='inscription'){
          if(!p.truenames.includes(secret.foe))p.truenames.push(secret.foe)
          w.cardAt=w.tick;w.cardFoe=secret.foe
          w.events.push('archive')
        }
      }
      const g=gates(w.room,p).find(g=>close(w,g))
      if(g)w.interactUntil=0
      const lowered=p.bridge
      const to=travel(w.room,p,g)
      if(to!==w.room){
        const next=enter(c,p,to,w.weapon,w.build,w.gun)
        next.events.push('portal')
        return next
      }
      if(g?.lock){w.feedback=g.lock;w.feedbackUntil=w.tick+65}
      if(g?.to==='lever'&&!g.lock&&!lowered){w.leverAt=w.tick;w.events.push('winch')}
    }
  }
  w.tick++
  return w
}

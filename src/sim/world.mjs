import {resolveBuild} from './build.mjs'
import {stepMotion} from './motion.mjs'
import {initKnight,planKnight} from './knight.mjs'
import {initCombat,prepareHero,resolveCombat} from './combat.mjs'

const idle=()=>({kind:'idle',start:0,moveId:null,id:0,hitIds:new Set()})
export function createWorld(c,build=resolveBuild(c,c.build.presets.猎人,"stone")){
  const [x,y]=c.room.playerFeet,[kx,ky]=c.room.knightFeet
  const world={build,tick:0,result:null,lastDamageMove:null,nextActionId:1,
    hero:{x,y,vx:0,vy:0,grounded:true,facing:1,hp:c.player.maxHp,action:idle(),invulnerableUntil:0},
    knight:{x:kx,y:ky,vx:0,vy:0,grounded:true,facing:-1,hp:c.knight.maxHp,action:idle(),invulnerableUntil:0},
    player:{dashReadyAt:0,dashEnd:0,airDashUsed:false,coyoteUntil:0,bufferedUntil:{jump:0,dash:0}}}
  initKnight(world,c)
  initCombat(world,c)
  return world
}
export function step(world,input,c){
  const events=[]
  if(world.result)return events
  planKnight(world,c,events)
  const intent=prepareHero(world,input,c,events)
  stepMotion(world,intent,c,events)
  resolveCombat(world,c,events)
  world.tick++
  return events
}

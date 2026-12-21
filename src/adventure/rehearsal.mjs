// A local, deterministic take for the gallery. All movement, combat and effects
// go through the game step; nothing is written to the player's progress.
import {progress} from './route.mjs'
import {enter,stepRoom} from './game.mjs'

export const length=144
export function take(config,room,weapon){
  const p=progress()
  p.key=room>=2;p.wing=room>=4;p.bridge=room>=4
  if(room>=4)p.lamps=[1,3]
  if(room===5)p.lamps.push(4)
  if(room===7)p.bells=3
  const w=enter(config,p,room,weapon)
  if(w.knight){
    w.hero.x=400
    w.knight.x=485
  }
  return w
}

export function advance(w,frame,config){
  const pressed=frame===3?4:frame===31?8:0
  const held=frame>=31&&frame<68?8:0
  return stepRoom(w,{axis:0,pressed,held,released:frame===68?8:0},config)
}

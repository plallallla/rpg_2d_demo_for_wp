// 房间、门、机关与奖励全部来自 data/rooms.json（见 room-format.mjs）。
// 本模块只保留进度结构与手札打标；导出名与形状见 docs/work/interfaces.md §5。
import {DEFAULT_ROOMS,compileRooms} from './room-format.mjs'
const table=compileRooms(DEFAULT_ROOMS)
export const rooms=table.rooms
export const enemies=table.enemies
export const names=table.names
// 窥视阶段才显露的真名与真实弱点；铭文读过后永久记录在 truenames。
export const trueNames=table.trueNames
export const weaknesses=table.weaknesses
export const inscriptions=table.inscriptions
export function progress(){
  return {key:false,wing:false,bridge:false,shortcut:false,cleared:[],lamps:[],
    visited:[],pins:[],bells:0,archive:false,madness:0,cursed:false,curses:[],sedatives:0,truenames:[],pickups:[]}
}
export const platforms=table.platforms
export const hiddenLedges=table.hiddenLedges
export const hiddenProp=table.hiddenProp
export const bells=table.bells
export const lectern=table.lectern
export const gates=table.gates
export const goal=table.goal
export const travel=table.travel
export const reward=table.reward
export const shrine=table.shrine
export const branchTarget=table.branchTarget
export function togglePin(p,room){
  if(!p.visited.includes(room))return
  const id=String(room)
  if(p.pins.includes(id))p.pins=p.pins.filter(pin=>pin!==id)
  else p.pins.push(id)
}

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
    visited:[],pins:[],bells:0,archive:false,madness:0,cursed:false,curses:[],sedatives:0,truenames:[],
    pickups:[],catacomb:false,belfry:false,stacks:false}
}
// 每房一景的数据管道：表现层（art / scenery / music / atlas / 手札）一律按房号取，不再用 id>>1 或 clamp。
export const regions=table.regions
export const types=table.types
export const plates=table.plates
export const scenes=table.scenes
export const tracks=table.tracks
export const mapPoints=table.mapPoints
export const gateDefs=table.gateDefs
export const shortcuts=table.shortcuts
// Boss 房的庇护魂灯列表；wardOf(房间) 给出所在区域 Boss 的列表（HUD 用）。
export const wards=table.wards
export const wardRooms=table.wardRooms
export const wardOf=table.wardOf
export const platforms=table.platforms
export const hiddenLedges=table.hiddenLedges
export const hiddenProp=table.hiddenProp
export const bells=table.bells
export const bellsHome=table.bellsHome
export const lectern=table.lectern
export const lecternHome=table.lecternHome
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

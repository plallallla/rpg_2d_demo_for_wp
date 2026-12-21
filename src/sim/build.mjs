// Item records: [slot family, display name, kg, additive modifiers].
export const family=slot=>slot.replace(/[LR]$/,'')
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))

export function resolveBuild(c,gear,surface){
  const b=c.build
  const mods=Object.fromEntries(Object.keys(b.stats).map(k=>[k,0]))
  let weight=b.baseWeight
  for(const [slot,id] of Object.entries(gear)){
    const item=b.items[id]
    if(!b.slots[slot]||!item||item[0]!==family(slot))throw Error('Invalid gear: '+slot)
    weight+=item[2]
    for(const [key,value] of Object.entries(item[3])){
      if(!Object.hasOwn(mods,key))throw Error('Unknown modifier: '+key)
      mods[key]+=value
    }
  }
  const factor=k=>1+mods[k]/100
  const capacity=b.capacity+mods.capacity
  const load=clamp(weight/capacity,0,1.6)
  const inertia=.72+.58*load+.35*load*load
  const grip=clamp(b.surfaces[surface][1]*factor(surface),.18,1.5)
  const p=c.player
  return {gear:{...gear},surface,weight,capacity,grip,inertia,
    speed:p.speed*factor('speed')*clamp(1.08-.18*load,.76,1.06),
    drive:p.accel*factor('drive')*Math.sqrt(grip)/inertia,
    brake:p.brake*factor('brake')*grip/inertia,
    turn:p.turn*factor('turn')*grip/inertia,
    air:p.airAccel*factor('air')/Math.sqrt(inertia),
    drag:p.airDrag/inertia}
}

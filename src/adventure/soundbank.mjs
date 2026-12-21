// Separate from the training bank: running generate.py cannot clobber these stems.
export const soundNames={
  low:'低钟 · D',mid:'中钟 · F',high:'高钟 · A',wrong:'错序 · 失谐',
  archive:'抄本归位',winch:'绞盘落锁',ward:'庇护破碎',
  knife:'快刀破风',claymore:'重剑斩落',lance:'长枪突刺',
  water:'水窖 · 滴水',paper:'书库 · 纸页',choir:'圣堂 · 合唱'
}
export const soundURL=id=>new URL('../../assets/resonance/'+id+'.wav',import.meta.url).href
const beds=['choir',null,null,'choir',null,'choir','water','paper']

// Keep the ambience separate from the score. Never let a scheduled fade restart
// a paused track after the player mutes, switches tabs or opens the map.
export function soundBank(manifest,create=url=>new Audio(url)){
  const sounds=new Map()
  let bed=null
  for(const [id,url] of Object.entries(manifest)){
    const a=create(url)
    a.volume=.38
    sounds.set(id,a)
  }
  for(const id of Object.keys(soundNames)){
    const a=create(soundURL(id))
    a.loop=beds.includes(id)
    a.volume=a.loop?(id==='choir'?.09:.18):.42
    sounds.set(id,a)
  }
  function scene(room,active){
    const next=active?sounds.get(beds[room]):null
    if(!active)for(const a of sounds.values())a.pause()
    if(bed===next)return
    bed?.pause()
    bed=next
    bed?.play().catch(()=>{})
  }
  function play(id){
    const a=sounds.get(id)
    if(!a||a.loop)return
    a.currentTime=0
    a.play().catch(()=>{})
  }
  return {scene,play}
}

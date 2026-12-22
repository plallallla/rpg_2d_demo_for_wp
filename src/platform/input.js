// 位约定：jump=1 dash=2 light=4 heavy=8 shoot=16 sedative=1024 gunNext=2048；左右方向键移到 32/64，避免与动作位冲突
const bindings={KeyQ:16,Mouse3:16,KeyF:128,KeyE:256,KeyV:512,KeyC:1024,KeyX:2048,KeyA:32,ArrowLeft:32,KeyD:64,ArrowRight:64,Space:1,ShiftLeft:2,ShiftRight:2,KeyJ:4,Mouse0:4,KeyK:8,Mouse2:8}
export function bindInput(active,element=document.querySelector('canvas')){
  const keys=new Set()
  let held=0,pressed=0,released=0
  function set(code,down){
    if(down)keys.add(code)
    else keys.delete(code)
    let next=0
    for(const k of keys)next|=bindings[k]
    pressed|=next&~held
    released|=held&~next
    held=next
  }
  function key(e){
    if(!bindings[e.code]||!active())return
    e.preventDefault()
    if(!e.repeat)set(e.code,e.type==='keydown')
  }
  function mouse(e){
    const code='Mouse'+e.button
    if(!bindings[code]||(e.type==='mousedown'&&!active()))return
    if(e.type==='mousedown')e.preventDefault()
    set(code,e.type==='mousedown')
  }
  // 滚轮：游戏进行中每次滚动轮换一把枪（与 X 同一个位），阻止页面滚动
  function wheel(e){
    if(!active())return
    e.preventDefault()
    pressed|=2048
  }
  const on=[['keydown',key,window],['keyup',key,window],['mousedown',mouse,element],['mouseup',mouse,window],['contextmenu',e=>e.preventDefault(),element]]
  for(const [type,fn,target] of on)target.addEventListener(type,fn)
  element.addEventListener('wheel',wheel,{passive:false})
  return {
    sample(){
      const input={axis:Number(!!(held&64))-Number(!!(held&32)),held,pressed,released}
      pressed=released=0
      return input
    },
    clear(){keys.clear();held=pressed=released=0},
    dispose(){for(const [type,fn,target] of on)target.removeEventListener(type,fn);element.removeEventListener('wheel',wheel)}
  }
}

import {mountGear} from './view/gear.js'
import {resolveBuild} from './sim/build.mjs'
import {loadAssets} from './platform/assets.js'
import {bindInput} from './platform/input.js'
import {clock} from './platform/clock.mjs'
import {createWorld,step} from './sim/world.mjs'
import {draw} from './view/canvas.js'
import {createBattle} from './view/battle.js'

const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
const menu=document.querySelector('#menu'),play=document.querySelector('#play'),note=document.querySelector('#note')
const summary=document.querySelector('#summary'),muteButton=document.querySelector('#mute')
const debug=new URLSearchParams(location.search).has('debug')
const moveName=id=>!id?'':/^light/.test(id)?'快刀':id==='heavy'?'蓄力重击':id==='cleave'?'重劈':id==='shove'?'推撞':id
async function boot(){
  const assets=await loadAssets(),c=assets.config
  const battle=createBattle(assets)
  let w=createWorld(c),state='ready',last=0,muted=false
  let resume=false
  const gear=mountGear(c,()=>w.build,build=>{
    w.build=build
    try{localStorage.setItem('abyss.gear',JSON.stringify(build.gear))}catch{}
  },()=>{
    if(resume && document.hasFocus())change('playing')
    resize()
  })
  function openGear(){
    resume=state==='playing'
    pause()
  }
  document.querySelector('#equip').addEventListener('click',openGear)
  const input=bindInput(()=>state==='playing'&&!gear.open,canvas)
  const timer=clock(c.tickHz,c.maxCatchUpTicks)
  function change(next){
    state=next
    input.clear()
    w.player.bufferedUntil={jump:0,dash:0}
    // 暂停时蓄力直接取消而不是保留：否则恢复后首步会把它当作松开而出刀
    if(w.hero.action&&w.hero.action.kind==='charge')w.hero.action={kind:'idle',start:w.tick,moveId:null,id:0,hitIds:new Set()}
    timer.reset()
    last=performance.now()
    menu.hidden=state==='playing'
    summary.hidden=state!=='ended'
    play.textContent=state==='ready'?'开始训练':state==='ended'?'再来一次':'继续训练'
    note.textContent=state==='ready'?'按 Enter 开始':state==='ended'?'按 R 或 Enter 再来一次':'已暂停 · Esc 继续'
    if(state==='ended')showSummary()
  }
  function showSummary(){
    const won=w.result==='won'
    const lines=[
      '战斗用时 '+(w.tick/c.tickHz).toFixed(1)+' 秒　·　骑士 HP '+Math.max(0,Math.round(w.knight.hp))+' / '+c.knight.maxHp+'　·　你的 HP '+Math.max(0,Math.round(w.hero.hp))+' / '+c.player.maxHp,
      '最近受伤来源：'+(w.lastDamageMove?moveName(w.lastDamageMove):'无'),
      won?'骑士已倒下。想更快结束，可在收招时贴近打满三段再接蓄力重击。':'看到举剑预警就后撤或 Shift 冲刺躲开，等骑士收招再贴近反击。'
    ]
    summary.className=w.result
    summary.replaceChildren(Object.assign(document.createElement('h2'),{textContent:won?'胜　利':'败　北'}),...lines.map(s=>Object.assign(document.createElement('p'),{textContent:s})))
  }
  function pause(){if(state==='playing')change('paused')}
  function restart(){
    battle.reset()
    w=createWorld(c,w.build)
    change('playing')
  }
  function unlock(){try{battle.unlock()}catch(e){console.warn('音频不可用，已静音继续',e)}}
  function toggleMute(){
    muted=!muted
    battle.mute(muted)
    muteButton.textContent=muted?'静音中':'声音：开'
    muteButton.setAttribute('aria-pressed',String(muted))
  }
  play.disabled=false
  play.onclick=()=>{unlock();state==='ended'?restart():change('playing')}
  muteButton.disabled=false
  muteButton.onclick=()=>{unlock();toggleMute()}
  window.addEventListener('keydown',e=>{
    if(e.repeat||gear.open)return
    unlock()
    if(e.code==='KeyB'){document.querySelector('#equip').click();return}
    if(e.code==='KeyG'){
      const surfaces=Object.keys(c.build.surfaces)
      const next=surfaces[(surfaces.indexOf(w.build.surface)+1)%surfaces.length]
      w.build=resolveBuild(c,w.build.gear,next)
      resize()
    }
    if(e.code==='KeyM')toggleMute()
    if(e.code==='Enter' && state!=='playing'){e.preventDefault();state==='ended'?restart():change('playing')}
    if(e.code==='Escape'){if(state==='playing')change('paused');else if(state==='paused')change('playing')}
    if(e.code==='KeyR' && state!=='ready')restart()
  })
  window.addEventListener('blur',pause)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  function resize(){
    const scale=Math.min(devicePixelRatio,2)*canvas.clientWidth/c.room.size[0]
    canvas.width=Math.round(c.room.size[0]*scale)
    canvas.height=Math.round(c.room.size[1]*scale)
    draw(ctx,w,assets,debug,battle)
  }
  function frame(now){
    if(state==='playing'){
      // 每个补帧步的事件都单独派发，表现层不能只拿到最后一批
      timer.advance(Math.max(0,now-last),()=>{
        const events=step(w,input.sample(),c)
        if(events.length)battle.consume(events,w)
      })
      if(w.result)change('ended')
    }
    last=now
    draw(ctx,w,assets,debug,battle)
    requestAnimationFrame(frame)
  }
  change('ready')
  resize()
  window.addEventListener('resize',resize)
  requestAnimationFrame(frame)
}
boot().catch(err=>{
  console.error(err)
  note.textContent='场景加载失败，请检查静态服务和资源路径：'+err.message
  play.disabled=false
  play.textContent='重新加载'
  play.onclick=()=>location.reload()
})

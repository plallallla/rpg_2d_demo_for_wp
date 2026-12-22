// 钟楼试炼页面：ready → fight ↔ paused → offer → fight … → dead。世界随波次重建，清波那帧留作选单背景。
import {loadArt} from './art.mjs'
import {titleArt} from './presentation.mjs'
import {createMusic} from './music.mjs'
import {soundBank} from './soundbank.mjs'
import {drawTrial} from './trial-view.mjs'
import {createTrial,step,choose,pause,resume,summary,waveInfo,UPGRADES,readBest,writeBest} from './trials.mjs'
import {bindInput} from '../platform/input.js'
import {clock} from '../platform/clock.mjs'

const $=s=>document.querySelector(s)
const canvas=$('canvas'),ctx=canvas.getContext('2d'),menu=$('#menu'),button=$('#play'),note=$('#note'),cards=$('#cards'),record=$('#record')
const music=createMusic(),reduced=matchMedia('(prefers-reduced-motion: reduce)')
const back=document.createElement('canvas')
const qa=new URLSearchParams(location.search)
let sounds,run,c,timer,last=0,lastTitle=0,art,mode='ready',muted=false,storage,best,selection=0,debug=qa.has('debug')
const input=bindInput(()=>mode==='fight',canvas)
const ROMAN=['〇','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ']
const fresh=()=>{const s=readBest(storage);return {score:s.score,wave:s.wave,maxCombo:s.maxCombo}}
const seedOf=()=>Number(qa.get('seed'))||(Math.floor(Math.random()*0xffffffff)>>>0)

function audio(id){if(!muted)sounds.play(id)}
function syncAudio(){
  const active=!muted&&mode==='fight'
  music.mute(!active)
  sounds.scene(run.world?.room??1,active)
}
function toggleSound(){
  muted=!muted
  syncAudio()
  $('#sound').setAttribute('aria-pressed',String(muted))
}
function newRun(){
  run=createTrial(c,{seed:seedOf(),wave:Math.max(1,Number(qa.get('wave'))||1)})
  selection=0
}
function resize(){
  const width=Math.min(1920,Math.round(canvas.clientWidth*devicePixelRatio))
  if(width>0&&canvas.width!==width){
    canvas.width=width
    canvas.height=Math.round(width*9/16)
  }
  ctx.setTransform(canvas.width/960,0,0,canvas.height/540,0,0)
  paint()
}
function snapshot(){
  back.width=canvas.width;back.height=canvas.height
  back.getContext('2d').drawImage(canvas,0,0)
}
function paint(){
  if(mode==='ready')return titleArt(ctx,run.world,art,reduced.matches?0:Math.floor(performance.now()*.06))
  if(run.world)drawTrial(ctx,run,art,{debug,still:reduced.matches,best:best.score})
  else{ctx.fillStyle='#04070d';ctx.fillRect(0,0,960,540);ctx.drawImage(back,0,0,960,540)}
  record.textContent=best.score?'最佳 · 第 '+best.wave+' 波 · '+best.score+' 分 · 连击 '+best.maxCombo:'最佳 · 尚无纪录'
}
function markCards(){[...cards.children].forEach((el,i)=>el.classList.toggle('on',i===selection))}
function pickCard(i){
  if(run.phase!=='offer'||!run.offer[i])return
  audio('click')
  if(!choose(run,c,run.offer[i]))return
  music.setRoom(run.world.room)
  begin()
}
function show(next){
  mode=next
  input.clear();timer.reset()
  menu.hidden=false;menu.className=next
  button.textContent={ready:'开始试炼',paused:'继续',dead:'再来一次'}[next]
  $('h2').textContent={ready:'钟楼试炼',offer:'选择强化',paused:'旅途暂停',dead:'回响消散'}[next]
  const last=run.log.at(-1)
  note.textContent={
    ready:'四波一周期：猎犬、守墓重卫、凝视者，首领波收尾。清波后三选一强化，倒下时记录最佳。',
    offer:`第 ${last.wave} 波清空 · 奖励 +${last.bonus}${last.taken?'':' · 无伤 +50%'} · 下一波 ${waveInfo(run.wave).name} · 按 1 – 3 或回车选择`,
    paused:'按 Esc 继续 · R 重开',
    dead:''
  }[next]
  cards.replaceChildren()
  if(next==='offer'){
    selection=0
    run.offer.forEach((id,i)=>{
      const u=UPGRADES[id],el=document.createElement('button')
      el.className='card'
      el.innerHTML=`<kbd>${i+1}</kbd><b>${u.name}</b><span>${u.desc}</span><small>${u.max===Infinity?'可重复':ROMAN[run.upgrades[id]+1]+' / '+ROMAN[u.max]}</small>`
      el.onclick=()=>pickCard(i)
      cards.append(el)
    })
    markCards()
  }
  if(next==='dead'){
    const s=summary(run),record=best
    best=s.score>best.score?writeBest(storage,s):best
    note.textContent=`第 ${s.wave} 波倒下 · ${s.score} 分 · 最大连击 ${s.maxCombo}${s.score>record.score?' · 新纪录':' · 最佳 '+record.score}`
  }
  syncAudio();paint()
}
function begin(){
  menu.hidden=true
  mode='fight'
  input.clear();timer.reset();last=performance.now()
  try{music.start()}catch(e){console.warn('音频不可用',e)}
  music.setRoom(run.world.room)
  syncAudio()
  paint()
}
function pauseRun(){if(run.phase==='fight'){pause(run);show('paused')}}
function resumeRun(){resume(run);begin()}
function restart(){newRun();begin()}
function frame(now){
  if(mode==='fight'){
    timer.advance(Math.max(0,now-last),()=>{
      if(run.phase!=='fight')return
      const room=run.world.room
      step(run,input.sample(),c)
      run.world?.events.forEach(id=>audio(id))
      if(run.world&&run.world.room!==room)music.setRoom(run.world.room)
      if(run.phase!=='fight')snapshot()
    })
    if(run.phase==='offer')show('offer')
    else if(run.phase==='dead')show('dead')
    else paint()
  }else if(mode==='ready'&&!reduced.matches&&now-lastTitle>=1000/30){
    paint();lastTitle=now
  }
  last=now
  requestAnimationFrame(frame)
}
async function boot(){
  const read=async path=>{
    const res=await fetch(path)
    if(!res.ok)throw Error(path+' '+res.status)
    return res.json()
  }
  const [config,manifest,images]=await Promise.all([read('data/demo-v1.json'),read('assets/manifest.json'),loadArt()])
  c=config;art=images
  sounds=soundBank(manifest.sounds)
  timer=clock(c.tickHz,c.maxCatchUpTicks)
  try{storage=window.localStorage}catch{}
  best=fresh()
  newRun()
  resize()
  new ResizeObserver(resize).observe(canvas)
  button.disabled=false;button.textContent='开始试炼'
  button.onclick=()=>restart()
  $('#sound').onclick=()=>{toggleSound();$('#sound').blur()}
  $('#expand').hidden=!document.fullscreenEnabled
  $('#expand').onclick=async()=>{
    $('#expand').blur()
    if(document.fullscreenElement)await document.exitFullscreen()
    else await $('main').requestFullscreen()
  }
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return
    if(mode==='offer'){
      e.preventDefault()
      if(e.repeat&&!e.code.startsWith('Arrow'))return
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
        selection=(selection+(e.code==='ArrowRight'?1:-1)+run.offer.length)%run.offer.length
        markCards()
      }else if(e.code==='Enter'||e.code==='Space')pickCard(selection)
      else if(/^Digit[123]$/.test(e.code))pickCard(Number(e.code.at(-1))-1)
      return
    }
    if(e.repeat)return
    if(e.code==='KeyM')return toggleSound()
    if(e.code==='KeyH'){debug=!debug;paint()}
    if(e.code==='Enter'&&mode!=='fight'){e.preventDefault();return mode==='paused'?resumeRun():restart()}
    if(e.code==='Escape'){if(mode==='fight')pauseRun();else if(mode==='paused')resumeRun()}
    if(e.code==='KeyR'&&mode!=='ready')restart()
    if(mode==='fight'&&/^Digit[123]$/.test(e.code)&&run.world){
      run.world.switchTo=['blade','great','spear'][Number(e.code.at(-1))-1]
      run.world.swapUntil=run.world.tick+24
    }
  })
  window.addEventListener('blur',()=>{if(mode==='fight')pauseRun()})
  requestAnimationFrame(frame)
}
boot().catch(e=>{
  note.textContent='载入失败，请通过本地 HTTP 服务打开。'
  button.disabled=false;button.textContent='重新加载';button.onclick=()=>location.reload()
  console.error(e)
})

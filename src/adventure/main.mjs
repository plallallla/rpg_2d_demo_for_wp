import {resolveBuild} from '../sim/build.mjs'
import {loadArt} from './art.mjs'
import {paintGame,titleArt} from './presentation.mjs'
import {createMusic} from './music.mjs'
import {enter,stepRoom} from './game.mjs'
import {progress,rooms,togglePin} from './route.mjs'
import {drawAtlas} from './atlas.mjs'
import {soundBank} from './soundbank.mjs'
import {readSave,writeSave,clearSave} from './save.mjs'
import {CURSES} from './veil.mjs'
import {openWardrobe,editWardrobe,commitWardrobe,drawWardrobe} from './wardrobe.mjs'
import {bindInput} from '../platform/input.js'
import {clock} from '../platform/clock.mjs'

const $=s=>document.querySelector(s)
const canvas=$('canvas'),ctx=canvas.getContext('2d'),menu=$('#menu'),button=$('#play')
const music=createMusic()
let sounds,selection,outfit,storage,continuation
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let muted=false,mode='intro',w,c,timer,last=0,art,debug=new URLSearchParams(location.search).has('debug')
const input=bindInput(()=>mode==='play',canvas)
function checkpoint(){
  if(mode==='intro'||w.result)return
  const ok=writeSave(storage,w)
  $('#saved').textContent=ok?'已自动保存':'本次进度仅在页面内保留'
}
function audio(id){
  if(!muted)sounds.play(id)
}
function syncAudio(){
  const active=!muted&&mode==='play'
  music.mute(!active)
  sounds.scene(w.room,active)
}
function toggleSound(){
  muted=!muted
  syncAudio()
  $('#sound').setAttribute('aria-pressed',String(muted))
}
function updateRoute(){
  const p=w.progress
  const marks=[['key','墓园铜钥'],['wing','二段跳'],['bridge','吊桥'],['shortcut','捷径'],['lamps','魂灯 '+p.lamps.length+'/3']]
  if(p.visited.includes(6))marks.push(['archive',p.archive?'回声抄本':'钟鸣 '+p.bells+'/3'])
  const route=$('#route')
  const key=marks.map(([k])=>k==='lamps'?p.lamps.length:+p[k]).join('')+':'+p.bells
  if(route.dataset.state===key)return
  route.dataset.state=key
  route.replaceChildren(...marks.map(([k,name])=>{
    const on=k==='lamps'?p.lamps.length===3:p[k]
    const el=document.createElement(on?'b':'span')
    el.textContent=(on?'◆ ':'◇ ')+name
    return el
  }))
}
function paint(){
  if(mode==='intro')titleArt(ctx,w,art,reduced.matches?0:Math.floor(performance.now()*.06))
  else if(mode==='map')drawAtlas(ctx,w,selection,art)
  else if(mode==='wardrobe')drawWardrobe(ctx,outfit,c)
  else{
    paintGame(ctx,w,art,{debug,still:reduced.matches})
    updateRoute()
  }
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
function pause(next){
  if(next==='paused')checkpoint()
  mode=next
  w.pending=0
  input.clear()
  timer.reset()
  menu.className=next
  menu.hidden=false
  syncAudio()
  $('#chapter').textContent=rooms[w.room]
  $('h2').textContent={lost:'回响消散',paused:'旅途暂停',won:'断誓骑士已倒下'}[next]
  button.textContent={lost:'重试本房间',paused:'继续',won:'再走一次'}[next]
  $('#note').textContent=next==='won'?'铜钥、翼印与吊桥 · 教会外墙通关':next==='lost'?'已保留探索进度 · 可以按 E 换一种武器':'按 Esc 继续'
}
function start(retry=false){
  const from=mode
  if(mode==='intro'&&continuation){
    const {p,room,weapon,build}=continuation
    w=enter(c,p,room,weapon,build)
    continuation=null
  }else if(mode==='won'){
    clearSave(storage)
    w=enter(c,progress(),0,'blade',w.build)
  }else if(mode==='lost'||retry){
    // 复活：疯狂回落至 25，诅咒保留直到存档点休息
    if(mode==='lost')w.progress.madness=25
    w=enter(c,w.progress,w.room,w.weapon,w.build)
  }
  $('#fresh').hidden=true
  mode='play';menu.hidden=true;$('#route').hidden=false
  if(from!=='paused')checkpoint()
  input.clear();timer.reset();last=performance.now()
  try{music.start()}catch(e){console.warn('音频不可用',e)}
  music.setRoom(w.room)
  syncAudio()
  paint()
}
function openPanel(name){
  if(name==='wardrobe')outfit=openWardrobe(c,w)
  mode=name
  input.clear()
  timer.reset()
  selection=w.room
  syncAudio()
  paint()
}
function mapKey(code){
  if(code==='Escape'||code==='Tab')return start()
  const ids=w.progress.visited.slice().sort((a,b)=>a-b)
  const delta=code==='ArrowLeft'?-1:code==='ArrowRight'?1:0
  selection=ids[(ids.indexOf(selection)+delta+ids.length)%ids.length]
  if(code==='KeyP'){togglePin(w.progress,selection);checkpoint()}
  paint()
}
function gearKey(code){
  if(code==='Escape'||code==='KeyB')return start()
  if(code==='Enter'){
    w.build=commitWardrobe(outfit,c)
    return start()
  }
  editWardrobe(outfit,code,c)
  paint()
}
const saveEvents=new Set(['portal','reward','pickup','winch','archive','low','mid','high','wrong','witness','rest','sedative','veil-up','veil-down'])
// 疯狂系统事件借用现有音源：升阶、见证、回声、镇定、休息
const soundOf={'veil-up':'peek','veil-down':'click','echo':'hit','sedative':'click','rest':'reward'}
let lastTitle=0
function frame(now){
  if(mode==='play'){
    timer.advance(Math.max(0,now-last),()=>{
      if(w.result)return
      const old=w.room
      w=stepRoom(w,input.sample(),c)
      if(old!==w.room){music.setRoom(w.room);syncAudio()}
      w.events.forEach(id=>audio(soundOf[id]??id))
      if(w.events.some(id=>saveEvents.has(id))||w.swapAt===w.tick-1&&!w.stop)checkpoint()
    })
    paint()
    if(w.result)pause(w.result)
  }else if(mode==='intro'&&!reduced.matches&&now-lastTitle>=1000/30){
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
  let build
  try{
    storage=window.localStorage
    const gear=JSON.parse(storage.getItem('abyss.gear'))
    if(gear)build=resolveBuild(c,gear,'stone')
  }catch{}
  w=enter(c,progress(),0,'blade',build)
  resize()
  new ResizeObserver(resize).observe(canvas)
  button.disabled=false;button.textContent='开始冒险'
  continuation=readSave(storage,c)
  // QA 入口：?play=<room>&madness=<n>&curses=numb,lure,frail&sedatives=<n>&wing=1 直接进入指定疯狂状态
  const qa=new URLSearchParams(location.search)
  if(qa.has('play')){
    const p=progress()
    p.madness=Math.min(100,Number(qa.get('madness'))||0)
    p.curses=(qa.get('curses')??'').split(',').filter(id=>CURSES.some(x=>x.id===id))
    p.cursed=p.curses.length>0
    p.sedatives=Math.min(9,Number(qa.get('sedatives'))||0)
    if(qa.has('wing'))p.wing=true
    continuation={p,room:Math.min(rooms.length-1,Number(qa.get('play'))||0),weapon:qa.get('weapon')||'blade',build}
    start()
  }else if(continuation){
    button.textContent='继续冒险'
    $('#note').textContent='上次到达 · '+rooms[continuation.room]
    $('#fresh').hidden=false
    $('#fresh').onclick=()=>{
      if(!window.confirm('重新开始将覆盖本次冒险进度，确定继续？'))return
      clearSave(storage)
      continuation=null
      start()
    }
  }
  button.onclick=()=>start()
  $('#sound').onclick=()=>{toggleSound();$('#sound').blur()}
  $('#expand').hidden=!document.fullscreenEnabled
  $('#expand').onclick=async()=>{
    $('#expand').blur()
    if(document.fullscreenElement)await document.exitFullscreen()
    else await $('main').requestFullscreen()
  }
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return
    if(mode==='wardrobe'&&e.code!=='KeyM'){
      e.preventDefault()
      if(!e.repeat||e.code.startsWith('Arrow'))gearKey(e.code)
      return
    }
    if((mode==='play'||mode==='map')&&e.code==='Tab'&&!e.shiftKey)e.preventDefault()
    if(e.repeat)return
    if(mode==='map'&&e.code!=='KeyM'){
      if(!e.shiftKey)mapKey(e.code)
      return
    }
    if(e.code==='Tab'&&!e.shiftKey&&mode==='play')return openPanel('map')
    if(e.code==='KeyB'&&mode==='play')return openPanel('wardrobe')
    if(e.code==='KeyH'){debug=!debug;paint()}
    if(mode==='play'&&/^Digit[123]$/.test(e.code)){
      w.switchTo=['blade','great','spear'][Number(e.code.at(-1))-1]
      w.swapUntil=w.tick+24
    }
    if(e.code==='Enter'&&mode!=='play'&&!e.target.closest('button,a')){e.preventDefault();start()}
    if(e.code==='Escape'){if(mode==='play')pause('paused');else if(mode==='paused')start()}
    if(e.code==='KeyR'&&mode!=='intro')start(true)
    if(e.code==='KeyM')toggleSound()
  })
  window.addEventListener('blur',()=>{if(mode==='play')pause('paused')})
  window.addEventListener('pagehide',checkpoint)
  requestAnimationFrame(frame)
}
boot().catch(e=>{
  $('#note').textContent='载入失败，请通过本地 HTTP 服务打开。'
  button.disabled=false;button.textContent='重新加载';button.onclick=()=>location.reload()
  console.error(e)
})

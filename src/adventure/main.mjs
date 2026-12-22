import {resolveBuild} from '../sim/build.mjs'
import {loadArt} from './art.mjs'
import {paintGame,titleArt} from './presentation.mjs'
import {createMusic} from './music.mjs'
import {enter,stepRoom,weapons,guns} from './game.mjs'
import {drawLoadout} from './weapon.mjs'
import {validateBestiary} from './ai.mjs'
import {progress,rooms,togglePin,enemies} from './route.mjs'
import {drawAtlas} from './atlas.mjs'
import {soundBank} from './soundbank.mjs'
import {readSave,writeSave,clearSave} from './save.mjs'
import {CURSES} from './veil.mjs'
import {openWardrobe,editWardrobe,commitWardrobe,drawWardrobe} from './wardrobe.mjs'
import {applyItems,loadItems,validateItems,dropsFor,earn,newBag,dropStain as spawnStain,recoverStain as recover,atStain} from './items.mjs'
import {bindInput} from '../platform/input.js'
import {clock} from '../platform/clock.mjs'

const $=s=>document.querySelector(s)
const canvas=$('canvas'),ctx=canvas.getContext('2d'),menu=$('#menu'),button=$('#play')
const music=createMusic()
let sounds,selection,outfit,storage,continuation
// 余烬经济在页面层：袋子跨局保留；死亡时全部余烬掉在倒下的位置（GDD §5.1）
const BAG_KEY='abyss.bag'
let bag,stain,notice
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let muted=false,mode='intro',w,c,timer,last=0,art,debug=new URLSearchParams(location.search).has('debug')
const input=bindInput(()=>mode==='play',canvas)
function checkpoint(){
  if(mode==='intro'||w.result)return
  const ok=writeSave(storage,w)
  $('#saved').textContent=ok?'已自动保存':'本次进度仅在页面内保留'
}
const roundCoins=v=>Number.isFinite(v)?Math.max(0,Math.trunc(v)):0
function loadBag(items){
  const fresh=newBag(items)
  let saved=null
  try{saved=JSON.parse(storage.getItem(BAG_KEY)||'null')}catch{}
  if(!saved||typeof saved!=='object')return {bag:fresh,stain:null}
  const owned=Array.isArray(saved.owned)?[...new Set(saved.owned.filter(id=>items.items[id]))]:fresh.owned
  const s=saved.stain
  const stain=s&&rooms[s.room]&&roundCoins(s.amount)>0&&Number.isFinite(s.x)&&Number.isFinite(s.y)
    ?{room:s.room,x:s.x,y:s.y,amount:roundCoins(s.amount)}:null
  return {bag:{currency:roundCoins(saved.currency),owned},stain}
}
function saveBag(){
  try{storage.setItem(BAG_KEY,JSON.stringify({...bag,stain}))}catch{}
}
function toast(text){
  notice={text,until:performance.now()+2400}
}
function collectDrops(){
  const drop=dropsFor(c,enemies[w.room]||'hound',Math.random())
  bag=earn(bag,drop);saveBag()
  const parts=[]
  if(drop.currency)parts.push('+ '+drop.currency+' 余烬')
  for(const id of drop.items)parts.push('+ '+c.build.items[id][1])
  if(parts.length)toast(parts.join('　'))
}
function dropStain(){
  const next=spawnStain(bag,{room:w.room,x:Math.round(w.hero.x),y:Math.round(w.hero.y)})
  bag=next.bag;stain=next.stain;saveBag()
}
function recoverStain(){
  toast('回收 '+stain.amount+' 余烬')
  const next=recover(bag,stain)
  bag=next.bag;stain=next.stain;saveBag()
}
function drawStain(){
  if(!stain||stain.room!==w.room)return
  const pulse=.6+.4*Math.sin(performance.now()*.006)
  ctx.save()
  ctx.shadowColor='#ffcf8a';ctx.shadowBlur=14*pulse
  ctx.fillStyle='#ffcf8a'
  for(const [dx,dy,r] of [[-7,0,3],[0,-4,4],[7,1,3]]){ctx.beginPath();ctx.arc(stain.x+dx,stain.y-dy,r,0,Math.PI*2);ctx.fill()}
  ctx.shadowBlur=0
  ctx.fillStyle='#ffe9a8';ctx.textAlign='center';ctx.font='500 12px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
  ctx.fillText(stain.amount+' 余烬',stain.x,stain.y-24)
  ctx.restore()
}
function drawNotice(){
  if(!notice)return
  if(performance.now()>=notice.until){notice=null;return}
  ctx.save()
  ctx.font='500 14px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui'
  ctx.textAlign='center';ctx.textBaseline='middle'
  const width=ctx.measureText(notice.text).width+36
  ctx.fillStyle='#040f1cd9';ctx.fillRect(480-width/2,318,width,26)
  ctx.strokeStyle='#c9a94f88';ctx.lineWidth=1;ctx.strokeRect(480-width/2+.5,318.5,width-1,25)
  ctx.fillStyle='#ffe9a8';ctx.fillText(notice.text,480,331)
  ctx.restore()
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
    drawLoadout(ctx,w,c)   // 5 近战 + 3 枪械装备栏（覆盖旧 3 格栏）
    drawStain()
    drawNotice()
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
  if(next==='lost')dropStain()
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
  if(name==='wardrobe')outfit={...openWardrobe(c,w),bag}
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
      if(w.events.includes('reward')&&w.ashes)collectDrops()
      if(!w.result&&atStain(stain,w.room,w.hero.x,w.hero.y))recoverStain()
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
  const [config,items,manifest,images,bestiary]=await Promise.all([read('data/demo-v1.json'),loadItems(),read('assets/manifest.json'),loadArt(),read('data/bestiary.json')])
  const bad=validateItems(items)
  if(bad.length)throw Error('data/items.json：'+bad[0])
  c=applyItems(config,items);art=images
  c.bestiary=validateBestiary(bestiary,c.moves)   // 敌人图鉴：结构校验后挂到 c.bestiary
  sounds=soundBank(manifest.sounds)
  timer=clock(c.tickHz,c.maxCatchUpTicks)
  let build
  bag=newBag(items);stain=null
  try{
    storage=window.localStorage
    const saved=loadBag(items)
    bag=saved.bag;stain=saved.stain
    saveBag()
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
    // 1–5 直选近战（等空闲再换），6–8 直选枪械（立即换）；E / X / 滚轮 轮换见 input.js 与 stepRoom
    if(mode==='play'&&/^Digit[1-5]$/.test(e.code)){
      const id=Object.keys(weapons)[Number(e.code.at(-1))-1]
      if(id){w.switchTo=id;w.swapUntil=w.tick+24}
    }
    if(mode==='play'&&/^Digit[6-8]$/.test(e.code)){
      const id=Object.keys(guns)[Number(e.code.at(-1))-6]
      if(id){w.gunTo=id;w.gunSwapUntil=w.tick+1}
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

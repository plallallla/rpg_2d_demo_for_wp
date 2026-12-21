import {loadArt} from './art.mjs'
import {paintGame} from './presentation.mjs'
import {take,advance,length} from './rehearsal.mjs'
import {rooms} from './route.mjs'

const $=s=>document.querySelector(s)
const canvas=$('canvas'),ctx=canvas.getContext('2d')
const still=matchMedia('(prefers-reduced-motion: reduce)').matches
const scrub=$('#scrub'),play=$('#motion')
const [art,config]=await Promise.all([loadArt(),fetch('data/demo-v1.json').then(r=>r.json())])
let room=0,weapon='blade',world,frame=0,running=false,last=0,request
ctx.scale(canvas.width/960,canvas.height/540)

function render(at){
  if(!world||at<frame){
    world=take(config,room,weapon)
    frame=0
  }
  while(frame<at)world=advance(world,frame++,config)
  scrub.value=frame
  paintGame(ctx,world,art,{still,hud:false})
}
function loop(now){
  if(now-last>=1000/30){
    const steps=Math.min(4,Math.floor((now-last)*.03))
    last+=steps*1000/30
    if(now-last>200)last=now
    render((frame+steps)%length)
  }
  request=requestAnimationFrame(loop)
}
function motion(on){
  running=on
  cancelAnimationFrame(request)
  play.textContent=on?'暂停':'播放'
  if(on){last=performance.now();request=requestAnimationFrame(loop)}
}
function change(){
  world=null
  render(({blade:14,great:21,spear:16})[weapon])
  canvas.setAttribute('aria-label',rooms[room]+'实机动作预览')
  for(const b of document.querySelectorAll('[data-room]'))b.setAttribute('aria-pressed',Number(b.dataset.room)===room)
  for(const b of document.querySelectorAll('[data-weapon]'))b.setAttribute('aria-pressed',b.dataset.weapon===weapon)
}
for(const b of document.querySelectorAll('[data-room]'))b.onclick=()=>{room=Number(b.dataset.room);change()}
for(const b of document.querySelectorAll('[data-weapon]'))b.onclick=()=>{weapon=b.dataset.weapon;change()}
play.onclick=()=>motion(!running)
scrub.max=length-1
scrub.oninput=()=>{motion(false);render(scrub.valueAsNumber)}
change()
$('#still').hidden=true
$('#demo').hidden=false
motion(!still)
document.addEventListener('visibilitychange',()=>{if(document.hidden)motion(false)})
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)motion(false)}).observe(canvas)

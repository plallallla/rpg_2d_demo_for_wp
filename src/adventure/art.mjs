// The two backgrounds in each atlas share a horizontal seam at 665.
// Exclude a few pixels either side so resampling never bleeds into the other scene.
import {plates} from './route.mjs'
export const backgrounds=['moonfall','vespers','eclipse','cistern']
export const sheets=[...backgrounds,'stone','gates','relics','hunter','foes','chimes']
const frames={
  passage:['gates',133,0,535,718], seal:['gates',820,0,530,718],
  sanctuary:['gates',1500,0,533,718],
  shrine:['relics',78,0,393,720], crane:['relics',525,148,615,562],
  monument:['relics',1162,0,438,720], lantern:['relics',1758,0,285,720],
  ruins:['stone',8,42,2156,202,40], choir:['stone',8,288,2156,176,18],
  inferno:['stone',8,516,2156,195,23],
  sentry:['foes',80,20,561,704], oracle:['foes',790,20,505,704],
  lord:['foes',1477,0,605,724],
  bell:['chimes',58,0,427,724],book:['chimes',617,67,394,650],
  wingArch:['chimes',1106,0,505,717],candles:['chimes',1700,0,402,716],
  // 猎人立绘是一张 1536×1024 的透明图，没有逐帧条带：这里登记整身 / 头部 / 围巾三个区域，
  // 坐标由 alpha 通道实测（内容外接框 27,15–1519,1013），供 anim.mjs 的 flipbook 取矩形。
  hunterFigure:['hunter',27,15,1493,999],hunterHead:['hunter',530,10,220,175],hunterScarf:['hunter',700,120,620,330]
}

// 裁切表读取：anim.mjs 的 flipbook 通过这两个函数取矩形，避免在别处再写一份坐标。
export function frameRect(id){
  const f=frames[id]
  if(!f)return undefined
  const [sheet,x,y,w,h,edge]=f
  return {sheet,x,y,w,h,edge}
}
export function frameIds(sheet){
  return Object.keys(frames).filter(id=>frames[id][0]===sheet)
}

export async function loadArt(decode=async url=>{
  const image=new Image()
  image.src=url.href
  await image.decode()
  return image
}){
  const art={}
  await Promise.all(sheets.map(async name=>{
    try{
      art[name]=await decode(new URL('../../assets/nocturne/'+name+'.webp',import.meta.url))
    }catch(err){
      // A lost image must not block play. The old vector pass remains available.
      console.warn('Nocturne: using vector fallback for',name,err)
    }
  }))
  return art
}

// Coordinates are centre/base for props and centre/walkable edge for platforms.
export function stamp(ctx,art,id,x,y,width,height){
  const [sheet,l,t,sw,sh,edge]=frames[id]
  if(!art?.[sheet])return false
  const h=height??width*sh/sw
  ctx.drawImage(art[sheet],l,t,sw,sh,x-width/2,y-(edge===undefined?h:edge*h/sh),width,h)
  return true
}

export function bloom(ctx,x,y,r,color,power=1){
  const grad=ctx.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,color)
  grad.addColorStop(1,color+'00')
  ctx.save()
  ctx.globalAlpha*=power
  ctx.globalCompositeOperation='lighter'
  ctx.fillStyle=grad
  ctx.fillRect(x-r,y-r,r*2,r*2)
  ctx.restore()
}

// 浮尘配色按房号循环；形状与漂移方向是美术层的每房参数（不是关卡数据）。
const dust=['#b5fff4','#f1bcff','#ffab50','#b8ebff','#ccedff','#ff7853','#53eee2','#ffe8a7']
// 每间房的浮尘种类：dust 圆点 / leaf 叶形 / paper 纸页 / water 水镜波纹 / rain 斜雨 / ember 赤烬。
const WEATHER=['dust','leaf','leaf','dust','rain','ember','water','paper',
  'dust','leaf','water','water','water','water','ember',
  'rain','rain','rain','rain','ember','paper','paper','paper','dust']
// 塔窗吊灯摆锤与 Boss 房心脏赤光：0–7 与旧版一致，新增房按同类场景扩展。
const CENSER=[3,13,18,21],EMBER=[5,14,19]
const random=i=>{const v=Math.sin(127.1*i+4.1)*43758.545;return v-Math.floor(v)}
const motes=Array.from({length:70},(_,i)=>({
  u:random(7*i), v:random(7*i+1), z:random(7*i+2), phi:random(7*i+3)*6.28
}))

function weather(ctx,kind,color,t,offset){
  const leaves=kind==='leaf'||kind==='paper', rain=kind==='rain'
  ctx.save()
  ctx.fillStyle=ctx.strokeStyle=color
  for(let i=0;i<motes.length;i++){
    const {u,v,z,phi}=motes[i]
    const a=t*(.012+z*.017)+phi
    const dx=offset*(.4+z)+Math.sin(a)*9
    const x=((u*1080+dx+t*(rain?.81:leaves?.27:.055)*(1+z)+1080)%1080)-60
    const y=((v*500+t*(rain?4.3:leaves?.38:-.22)*(.5+z))%500+500)%500-20
    ctx.globalAlpha=(.3+.2*Math.sin(a))*(.4+z*.6)
    ctx.beginPath()
    if(rain){
      ctx.moveTo(x,y);ctx.lineTo(x+3*z,y+17*z)
      ctx.lineWidth=.6;ctx.stroke()
    }else if(kind==='paper'&&i%4===0){
      ctx.save();ctx.translate(x,y);ctx.rotate(.7*Math.sin(a))
      ctx.scale(1,Math.cos(a))
      ctx.moveTo(-7,3);ctx.quadraticCurveTo(-4,1,-5,-5)
      ctx.lineTo(6,-5);ctx.lineTo(5,5);ctx.closePath();ctx.fill()
      ctx.restore()
    }else if(kind==='water'&&i<42){
      ctx.ellipse(x,396+39*z+Math.sin(a)*1.2,3+16*z,.35+z*.55,0,0,6.29)
      ctx.fill()
    }else if(leaves||kind==='ember'){
      ctx.ellipse(x,y,1+z*3,Math.abs(Math.cos(a))*1.2+.2,a,0,6.29)
      ctx.fill()
    }else{
      ctx.arc(x,y,.4+z,0,6.29)
      ctx.fill()
    }
  }
  ctx.restore()
}

// 图集（背景四选一）来自 data/rooms.json 的 background 字段；同一图集上下两幅按房号奇偶取。
export function drawPlate(ctx,w,art,title=false,still=false){
  const id=w.room|0, image=art?.[plates[id]]
  if(!image)return false
  const tone=dust[id%dust.length]
  const t=still?0:w.tick
  const offset=still||title?0:((480-w.hero.x)/480)*16
  ctx.save()
  ctx.drawImage(image,3,3+(id%2)*665,1176,659,-24+offset,-1,1008,565)
  const tint=ctx.createLinearGradient(0,0,0,540)
  tint.addColorStop(0,'#03091890')
  tint.addColorStop(.22,'#040c1709')
  tint.addColorStop(.46,'#07142b33')
  tint.addColorStop(.76,'#040b18ab')
  tint.addColorStop(1,'#020710ff')
  ctx.fillStyle=tint
  ctx.fillRect(0,0,960,540)
  // Horizontal layers move at different rates. Haze stays behind collision geometry.
  for(let j=0;j<4;j++){
    ctx.save()
    ctx.translate(110+240*j+offset*2+Math.sin(t*.006+j*3)*50,394+23*Math.cos(t*.009+j))
    ctx.scale(1,.24)
    bloom(ctx,0,0,260,tone,.055)
    ctx.restore()
  }
  if(CENSER.includes(id)){
    ctx.save()
    ctx.translate(529+offset,119)
    ctx.rotate(t*.003)
    ctx.strokeStyle='#fff5c5ab'
    ctx.beginPath();ctx.moveTo(0,14);ctx.lineTo(0,-97);ctx.stroke()
    ctx.restore()
  }
  if(EMBER.includes(id))bloom(ctx,479+offset,135,120,'#ff531e',(.14+.08*Math.sin(t*.04))*(w.knight?.phase===2?2:1))
  if(!still)weather(ctx,WEATHER[id]??'dust',tone,t,offset)
  const shade=ctx.createRadialGradient(467,250,213,467,250,550)
  shade.addColorStop(0,'#02091700')
  shade.addColorStop(1,'#020712b0')
  ctx.fillStyle=shade
  ctx.fillRect(0,0,960,540)
  ctx.restore()
  return true
}

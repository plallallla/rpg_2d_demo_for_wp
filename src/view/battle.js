const SOUNDS=['warning','swing','hit','hurt','dash','reward','defeat']
const RED='#FF6277',WHITE='#F4FAFF',AMBER='#FFB842',INK='rgba(6,10,20,.86)'

export function createBattle(assets){
  const c=assets.config,m=assets.manifest,im=assets.images||{}
  const [W,H]=c.room.size
  const moves=new Map((c.knight.moves||[]).map(v=>[v.id,v]))
  const fx=[],bars={hero:bar0(),knight:bar0()}
  const au={ctx:null,master:null,duck:null,buffers:{},voices:new Set(),muted:false,at:{}}
  const bytes={},sil=new Map()
  let shakeStart=-1,shakeUntil=-1,shakeAmp=0,flashKnight=-1
  let redStart=-1,redUntil=-1,redPeak=0,walkX=null,walkPhase=0,ready=null

  if(m.sounds&&typeof fetch==='function')for(const id of SOUNDS){
    const src=m.sounds[id]
    if(src)bytes[id]=fetch(new URL(src,document.baseURI)).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
  }

  function bar0(){return{value:null,trail:0,hold:0,flash:-1,tick:-1}}
  function move(id){return id?moves.get(id):null}
  function body0(isKnight){return isKnight?c.knight.body:c.player.body}

  function tickBar(b,hp,t){
    if(b.tick===t)return
    b.tick=t
    if(b.value===null){b.value=hp;b.trail=hp}
    if(hp<b.value){b.hold=t+26;b.flash=t+10}
    b.value=hp
    if(t>=b.hold&&b.trail>hp)b.trail=Math.max(hp,b.trail-Math.max(.5,(b.trail-hp)*.07))
    if(b.trail<hp)b.trail=hp
  }

  function prepare(){
    if(ready)return ready
    ready=(async()=>{
      const AC=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!AC)return
      const ctx=new AC()
      au.ctx=ctx
      au.master=ctx.createGain()
      au.master.gain.value=au.muted?0:.9
      au.duck=ctx.createGain()
      au.duck.connect(au.master)
      au.master.connect(ctx.destination)
      const ids=Object.keys(bytes)
      const res=await Promise.all(ids.map(id=>bytes[id]))
      for(let i=0;i<ids.length;i++){
        if(!res[i])continue
        try{au.buffers[ids[i]]=await ctx.decodeAudioData(res[i])}catch(e){}
      }
    })()
    return ready
  }

  async function unlock(){
    try{
      await prepare()
      if(au.ctx&&au.ctx.state==='suspended')await au.ctx.resume()
    }catch(e){}
  }

  function play(id,{rate=1,gain=1,gap=0,priority=false}={}){
    const ctx=au.ctx
    if(!ctx||au.muted)return
    const buf=au.buffers[id]
    if(!buf)return
    const now=ctx.currentTime
    if(gap&&now-(au.at[id]??-9)<gap)return
    au.at[id]=now
    const src=ctx.createBufferSource(),g=ctx.createGain()
    src.buffer=buf
    src.playbackRate.value=rate
    g.gain.value=gain
    src.connect(g)
    g.connect(priority?au.master:au.duck)
    src.onended=()=>au.voices.delete(src)
    au.voices.add(src)
    src.start(now)
    if(priority){
      const d=au.duck.gain
      d.cancelScheduledValues(now)
      d.setValueAtTime(.28,now)
      d.linearRampToValueAtTime(1,now+.45)
    }
  }

  function stopAll(){
    for(const v of au.voices)try{v.stop()}catch(e){}
    au.voices.clear()
    if(au.duck){
      const d=au.duck.gain,now=au.ctx.currentTime
      d.cancelScheduledValues(now)
      d.setValueAtTime(1,now)
    }
  }

  function mute(v){
    au.muted=!!v
    if(au.master)au.master.gain.value=au.muted?0:.9
    if(au.muted)stopAll()
  }

  function shake(t,amp,dur){shakeStart=t;shakeUntil=t+dur;shakeAmp=amp}

  function addSlash(w,src,t){
    if(!src)return
    const hero=src!==w.knight,body=body0(!hero),f=src.facing||1
    fx.push({kind:'slash',x:src.x+f*body[0]*.95,y:src.y-body[1]*.58,f,start:t,dur:9,sc:hero?1.05:1.45})
  }

  function addHit(w,heroSide,t){
    const src=heroSide?w.hero:w.knight
    if(!src)return
    const body=body0(!heroSide)
    fx.push({kind:'hit',x:src.x,y:src.y-body[1]*.58,start:t,dur:15,seed:fx.length*.7})
    if(heroSide){
      redStart=t;redUntil=t+18;redPeak=.5
      shake(t,4.2,8)
      play('hurt',{gain:.85,gap:.1})
    }else{
      flashKnight=t+8
      shake(t,2.6,6)
      play('hit',{gain:.75,gap:.06})
    }
  }

  function consume(events,w){
    if(!events||!events.length)return
    for(const e of events){
      const t=e.tick??w.tick
      if(e.type==='Telegraph'){
        const s=move(e.moveId)
        play('warning',{rate:s&&s.parryTicks<=0?.72:1,gain:1,priority:true})
      }else if(e.type==='BladeActive'){
        addSlash(w,e.source==='hero'?w.hero:w.knight,t)
        play('swing',{gain:.6,gap:.05})
      }else if(e.type==='Hit')addHit(w,e.target!=='knight',t)
      else if(e.type==='Dash')play('dash',{gain:.45,gap:.08})
      else if(e.type==='Ended'){
        if(e.result==='won'){flashKnight=t+16;shake(t,3,12)}
        else{redStart=t;redUntil=t+60;redPeak=.6}
        play(e.result==='won'?'reward':'defeat',{gain:1,priority:true})
      }
    }
  }

  function pose(k,t){
    const a=k.action
    if(!a)return{lean:0,alpha:1}
    const age=t-a.start,s=a.kind==='attack'?move(a.moveId):null
    if(a.kind==='dead')return{lean:-1.5*Math.min(1,age/16),alpha:.5}
    if(a.kind==='hurt')return{lean:-.14*Math.max(0,1-age/12),alpha:1}
    if(a.kind==='charge')return{lean:-.2,alpha:1,tremble:1}
    if(!s)return{lean:0,alpha:1}
    if(age<s.windup)return{lean:-.18*Math.min(1,age/10),alpha:1}
    if(age<s.windup+s.active)return{lean:.3,alpha:1}
    return{lean:.3*Math.max(0,1-(age-s.windup-s.active)/14),alpha:1}
  }

  function silhouette(id,size){
    if(sil.has(id))return sil.get(id)
    const src=im[id]
    if(!src)return null
    const cv=document.createElement('canvas')
    cv.width=size[0]
    cv.height=size[1]
    const g=cv.getContext('2d')
    g.drawImage(src,0,0,size[0],size[1])
    g.globalCompositeOperation='source-in'
    g.fillStyle='#fff'
    g.fillRect(0,0,size[0],size[1])
    sil.set(id,cv)
    return cv
  }

  function rr(g,x,y,w,h,r){
    g.beginPath()
    g.moveTo(x+r,y)
    g.lineTo(x+w-r,y);g.arcTo(x+w,y,x+w,y+r,r)
    g.lineTo(x+w,y+h-r);g.arcTo(x+w,y+h,x+w-r,y+h,r)
    g.lineTo(x+r,y+h);g.arcTo(x,y+h,x,y+h-r,r)
    g.lineTo(x,y+r);g.arcTo(x,y,x+r,y,r)
    g.closePath()
  }

  function caption(g,x,y,s,color,big){
    g.save()
    g.font=big?'bold 15px system-ui':'bold 13px system-ui'
    const w=g.measureText(s).width+20
    g.fillStyle=INK
    rr(g,x-w/2,y-12,w,24,12);g.fill()
    g.strokeStyle=color
    g.globalAlpha=.45
    g.lineWidth=1
    rr(g,x-w/2,y-12,w,24,12);g.stroke()
    g.globalAlpha=1
    g.fillStyle=color
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText(s,x,y+1)
    g.restore()
  }

  function drawTrack(g,k,f,s,p,chestY,t){
    g.save()
    g.translate(k.x,chestY)
    g.scale(f,1)
    g.globalAlpha=.18+.5*p
    g.strokeStyle=RED
    g.lineWidth=3
    g.setLineDash([7,8])
    g.lineDashOffset=-t*.9
    if(s.parryTicks<=0){
      const L=s.reach*.9
      g.beginPath();g.moveTo(18,0);g.lineTo(L,0);g.stroke()
      g.setLineDash([])
      for(let i=1;i<=3;i++){
        const x=18+(L-18)*i/3
        g.beginPath();g.moveTo(x-8,-9);g.lineTo(x+2,0);g.lineTo(x-8,9);g.stroke()
      }
    }else{
      g.beginPath();g.arc(0,0,s.reach*.68,-2.45,-.3);g.stroke()
      g.setLineDash([])
      g.globalCompositeOperation='lighter'
      const r=5+7*p,gr=g.createRadialGradient(26,-39,0,26,-39,r*3)
      gr.addColorStop(0,`rgba(255,98,119,${.5+.4*p})`)
      gr.addColorStop(1,'rgba(255,98,119,0)')
      g.fillStyle=gr
      g.fillRect(26-r*3,-39-r*3,r*6,r*6)
    }
    g.restore()
  }

  function drawDiamond(g,k,p,lit,t){
    const x=k.x,y=k.y-c.knight.body[1]-32
    g.save()
    g.translate(x,y)
    if(!lit){
      const sc=1.7-.7*p
      g.save()
      g.scale(sc,sc)
      g.globalAlpha=.3+.55*p
      if(im.warning)g.drawImage(im.warning,-48,-48,96,96)
      else{
        g.strokeStyle=RED
        g.lineWidth=5
        g.beginPath();g.moveTo(0,-38);g.lineTo(38,0);g.lineTo(0,38);g.lineTo(-38,0);g.closePath();g.stroke()
      }
      g.restore()
      caption(g,0,-52,'准备','rgba(244,250,255,.8)')
    }else{
      const pulse=.5+.5*Math.sin(t*.45)
      g.save()
      g.scale(1+.06*pulse,1+.06*pulse)
      g.globalCompositeOperation='lighter'
      const gr=g.createRadialGradient(0,0,4,0,0,66)
      gr.addColorStop(0,`rgba(255,98,119,${.34+.16*pulse})`)
      gr.addColorStop(1,'rgba(255,98,119,0)')
      g.fillStyle=gr
      g.fillRect(-66,-66,132,132)
      g.globalCompositeOperation='source-over'
      g.beginPath();g.moveTo(0,-34);g.lineTo(34,0);g.lineTo(0,34);g.lineTo(-34,0);g.closePath()
      g.fillStyle='rgba(24,10,20,.9)'
      g.fill()
      g.strokeStyle=WHITE
      g.lineWidth=4
      g.stroke()
      g.fillStyle=WHITE
      g.font='bold 30px system-ui'
      g.textAlign='center'
      g.textBaseline='middle'
      g.fillText('Q',0,2)
      g.restore()
      caption(g,0,-56,'现在 Q',WHITE,true)
    }
    g.restore()
  }

  function drawShield(g,k,f,t){
    const x=k.x,y=k.y-c.knight.body[1]-32
    g.save()
    g.translate(x,y)
    g.scale(f,1)
    g.globalCompositeOperation='lighter'
    g.globalAlpha=.8+.2*Math.sin(t*.5)
    const gr=g.createRadialGradient(0,0,4,0,0,62)
    gr.addColorStop(0,'rgba(255,184,66,.32)')
    gr.addColorStop(1,'rgba(255,184,66,0)')
    g.fillStyle=gr
    g.fillRect(-62,-62,124,124)
    g.globalCompositeOperation='source-over'
    g.globalAlpha=1
    g.beginPath()
    g.moveTo(-27,-26);g.lineTo(27,-26);g.lineTo(27,4)
    g.quadraticCurveTo(27,26,0,35)
    g.quadraticCurveTo(-27,26,-27,4)
    g.closePath()
    g.fillStyle='rgba(26,16,8,.9)'
    g.fill()
    g.strokeStyle=AMBER
    g.lineWidth=4
    g.stroke()
    g.strokeStyle=WHITE
    g.lineWidth=5
    g.beginPath();g.moveTo(-15,-15);g.lineTo(15,13);g.moveTo(15,-15);g.lineTo(-15,13);g.stroke()
    g.restore()
    caption(g,x,y-54,'不可反 · Shift 躲避',AMBER,true)
  }

  function drawTelegraph(g,k,t){
    const a=k.action
    if(!a||a.kind!=='attack'&&a.kind!=='charge')return
    const s=move(a.moveId)
    if(!s)return
    const age=t-a.start
    const end=s.parryTicks>0?s.windup:s.windup+s.active
    if(age<0||age>=end)return
    const f=k.facing||1
    const anticipAt=Math.max(0,s.windup-s.anticipateTicks)
    const parryAt=Math.max(0,s.windup-s.parryTicks)
    if(age<anticipAt)return drawTrack(g,k,f,s,age/Math.max(1,anticipAt),k.y-c.knight.body[1]*.58,t)
    if(s.parryTicks<=0)drawShield(g,k,f,t)
    else drawDiamond(g,k,Math.min(1,(age-anticipAt)/Math.max(1,parryAt-anticipAt)),age>=parryAt,t)
  }

  function drawKnight(g,k,t){
    const f=k.facing||1,feet=c.knight.feet,body=c.knight.body
    const size=(m.images.knight||{}).size||[96,96]
    const a=k.action,s=a&&(a.kind==='attack'||a.kind==='charge')?move(a.moveId):null
    const wind=s?Math.max(0,Math.min(1,(t-a.start)/s.windup)):0
    const prev=walkX
    walkX=k.x
    const moving=prev!==null&&Math.abs(k.x-prev)>.4
    if(moving)walkPhase+=Math.abs(k.x-prev)*.16
    const p=pose(k,t)
    const chestY=k.y-body[1]*.58
    g.save()
    g.globalAlpha=.42
    g.fillStyle='#04070f'
    g.beginPath();g.ellipse(k.x,k.y+3,body[0]*.62,6,0,0,7);g.fill()
    g.restore()
    g.save()
    g.globalCompositeOperation='lighter'
    const R=58+26*wind,gr=g.createRadialGradient(k.x,chestY,4,k.x,chestY,R)
    gr.addColorStop(0,`rgba(255,98,119,${.13+.22*wind})`)
    gr.addColorStop(1,'rgba(255,98,119,0)')
    g.fillStyle=gr
    g.fillRect(k.x-R,chestY-R,R*2,R*2)
    g.restore()
    g.save()
    g.translate(k.x,k.y)
    if(moving&&(!a||a.kind==='idle'))g.translate(0,-Math.abs(Math.sin(walkPhase))*2.6)
    g.scale(f,1)
    if(p.tremble)g.rotate(Math.sin(t*1.7)*.02)
    g.rotate(p.lean)
    g.globalAlpha=p.alpha
    if(im.knight)g.drawImage(im.knight,-feet[0],-feet[1],size[0],size[1])
    else{
      g.fillStyle='#59627F'
      g.fillRect(-body[0]/2,-body[1],body[0],body[1])
      g.fillStyle=RED
      g.fillRect(body[0]/2-4,-body[1]+12,4,12)
    }
    if(t<flashKnight){
      const glow=silhouette('knight',size)
      if(glow){
        g.globalAlpha=p.alpha*Math.min(.9,(flashKnight-t)/8)
        g.drawImage(glow,-feet[0],-feet[1],size[0],size[1])
      }
    }
    g.restore()
    drawTelegraph(g,k,t)
  }

  function drawFx(g,t){
    for(let i=fx.length-1;i>=0;i--){
      const e=fx[i],p=(t-e.start)/e.dur
      if(p>=1||e.start>t){fx.splice(i,1);continue}
      if(p<0)continue
      g.save()
      g.globalCompositeOperation='lighter'
      if(e.kind==='slash'){
        const sc=e.sc*(.8+.55*p)
        g.translate(e.x,e.y)
        g.scale(e.f*sc,sc)
        g.rotate(-.35+.7*p)
        g.globalAlpha=(1-p)*.95
        if(im.slash)g.drawImage(im.slash,-48,-48,96,96)
        else{
          g.strokeStyle='#61FAEA'
          g.lineWidth=6
          g.beginPath();g.arc(0,0,40,-1.1,.9);g.stroke()
        }
      }else{
        const sc=1.35-.5*p
        g.translate(e.x,e.y)
        g.globalAlpha=1-p
        if(im.hit)g.drawImage(im.hit,-48*sc,-48*sc,96*sc,96*sc)
        g.strokeStyle=WHITE
        g.lineWidth=2
        g.globalAlpha=(1-p)*.55
        g.beginPath();g.arc(0,0,10+38*p,0,7);g.stroke()
        g.globalAlpha=1-p
        g.lineWidth=2.5
        for(let j=0;j<7;j++){
          const a=e.seed+j*Math.PI*2/7
          g.beginPath()
          g.moveTo(Math.cos(a)*(12+30*p),Math.sin(a)*(12+30*p))
          g.lineTo(Math.cos(a)*(18+46*p),Math.sin(a)*(18+46*p))
          g.stroke()
        }
      }
      g.restore()
    }
  }

  function drawVignette(g,t){
    if(t>=redUntil||redUntil<=redStart)return
    const a=redPeak*(redUntil-t)/(redUntil-redStart)
    const gr=g.createRadialGradient(W/2,H/2,H*.32,W/2,H/2,H*.86)
    gr.addColorStop(0,'rgba(214,58,52,0)')
    gr.addColorStop(1,`rgba(214,58,52,${a})`)
    g.fillStyle=gr
    g.fillRect(0,0,W,H)
  }

  function drawBar(g,b,t,o){
    const {x,y,w,h,label,max,color,trail,side}=o
    const pct=Math.max(0,Math.min(1,b.value/max)),tp=Math.max(0,Math.min(1,b.trail/max))
    g.save()
    g.fillStyle='rgba(6,10,20,.82)'
    rr(g,x-3,y-3,w+6,h+6,5);g.fill()
    g.strokeStyle='rgba(88,110,140,.7)'
    g.lineWidth=1
    rr(g,x-3,y-3,w+6,h+6,5);g.stroke()
    if(tp>pct){
      g.globalAlpha=.55
      g.fillStyle=trail
      g.fillRect(x,y,w*tp,h)
      g.globalAlpha=1
    }
    g.fillStyle=color
    g.fillRect(x,y,w*pct,h)
    g.fillStyle='rgba(255,255,255,.25)'
    g.fillRect(x,y,w*pct,3)
    g.fillStyle='rgba(6,10,20,.5)'
    for(let i=1;i<4;i++)g.fillRect(x+w*i/4,y,1,h)
    if(t<b.flash){
      g.fillStyle=`rgba(255,255,255,${.55*(b.flash-t)/10})`
      g.fillRect(x,y,w,h)
    }
    if(pct>0&&pct<=.25){
      g.strokeStyle=`rgba(255,98,119,${.35+.3*Math.sin(t*.4)})`
      g.lineWidth=2
      rr(g,x-3,y-3,w+6,h+6,5);g.stroke()
    }
    g.textBaseline='alphabetic'
    g.textAlign=side>0?'left':'right'
    g.font='12px system-ui'
    g.fillStyle='rgba(159,180,200,.95)'
    g.fillText(label,side>0?x:x+w,y-8)
    g.font='bold 13px system-ui'
    g.fillStyle='#eaf3f9'
    g.fillText(Math.max(0,Math.round(b.value))+' / '+max,side>0?x+w+10:x-10,y+h)
    g.restore()
  }

  function draw(g,w){
    g.setTransform(g.canvas.width/W,0,0,g.canvas.height/H,0,0)
    const t=w.tick,k=w.knight,h=w.hero
    if(h)tickBar(bars.hero,h.hp,t)
    if(k)tickBar(bars.knight,k.hp,t)
    g.save()
    if(t<shakeUntil&&shakeUntil>shakeStart){
      const a=shakeAmp*(shakeUntil-t)/(shakeUntil-shakeStart)
      g.translate(Math.sin(t*91.7)*a,Math.cos(t*47.3)*a*.7)
    }
    if(k)drawKnight(g,k,t)
    drawFx(g,t)
    g.restore()
    drawVignette(g,t)
    if(h)drawBar(g,bars.hero,t,{x:28,y:70,w:228,h:13,label:'生命',max:c.player.maxHp,color:'#71efe2',trail:'#e2604f',side:1})
    if(k)drawBar(g,bars.knight,t,{x:W-328,y:70,w:300,h:13,label:'红光骑士',max:c.knight.maxHp,color:RED,trail:'#ffcf8a',side:-1})
  }

  function reset(){
    stopAll()
    fx.length=0
    shakeStart=shakeUntil=-1
    flashKnight=-1
    redStart=redUntil=-1
    redPeak=0
    walkX=null
    walkPhase=0
    Object.assign(bars.hero,bar0())
    Object.assign(bars.knight,bar0())
  }

  return {unlock,consume,draw,mute,reset}
}

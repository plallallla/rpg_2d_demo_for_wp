"""深渊回响 · 原型资源。仅需 Python 3 标准库。"""
from pathlib import Path
import math, random, wave, struct, json
root=Path(__file__).resolve().parent
out=root/'assets'
out.mkdir(exist_ok=True)
colors=dict(common='#D6DFE9',fine='#51EDA2',rare='#52BBFF',epic='#C68AFF',legend='#FFB842')
manifest=dict(colors=colors,images={},sounds={})
def svg(key,body,w=96,h=96):
    name=key+'.svg'
    (out/name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" fill="none" stroke-linecap="round" stroke-linejoin="round">{body}</svg>')
    manifest['images'][key]=dict(src='assets/'+name,size=[w,h])
def line(d,c,s):
    return f'<path d="{d}" stroke="{c}" stroke-width="{s}"/>'
def fill(d,c):
    return f'<path d="{d}" fill="{c}"/>'
def dot(x,y,r,c):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>'
white='#F4FAFF'
for who,c,a in [('hero',white,'#48E6DD'),('shade','#9299B7','#FF566B')]:
    for pose,x,y,legs,arms in [
      ('idle',48,22,'M47 57L39 71 35 86M47 57L57 70 61 86','M48 38L36 47 32 58M48 38L57 52 69 46'),
      ('run1',56,24,'M45 58L33 74 15 68M45 58L63 64 69 86','M51 40L34 42 24 53M51 40L58 54 69 46'),
      ('run2',54,21,'M45 55L49 72 44 86M45 55L56 71 38 75','M50 37L44 52 54 59M50 37L58 51 69 46'),
      ('strike',61,29,'M48 60L32 73 17 86M48 60L70 68 75 86','M55 44L36 52 24 47M55 44L69 46 82 46'),
      ('hurt',35,26,'M47 58L35 72 28 86M47 58L60 69 63 86','M40 41L28 54 14 50M40 41L54 53 69 46')]:
        bx,by=(48,60) if pose=='strike' else (45,55 if pose=='run2' else 58) if pose.startswith('run') else (47,58 if pose=='hurt' else 57)
        body=line(legs+arms+f'M{x} {y+9}L{bx} {by}',c,6)
        if who=='hero':
            body+=fill(f'M{x+4} {y+13}l-19 -4 -21 6 10 1 -7 6 19 -6 18 3Z',a)
        else:
            body+=fill(f'M{x-9} {y}l-6 -19 12 11 12 -7 0 16Z',c)
        svg(who+'_'+pose,body+dot(x,y,11,c)+line(f'M{x+2} {y}l8 -2','#111525',5)+dot(x+7,y-1,2,a))
        manifest['images'][who+'_'+pose].update(feet=[48,89],hand=[82 if pose=='strike' else 69,46])
for tier,c in colors.items():
    for kind,d in [('sword','M29 42H77L91 48 77 54H29Z'),('spear','M60 48L72 39 94 48 72 57Z'),('axe','M56 48L71 31 89 26Q77 48 89 70L71 65Z')]:
        handle=line('M7 48H74' if kind!='sword' else 'M7 48H32','#919CB1',5)+line('M28 36V60' if kind=='sword' else 'M25 48H32',c,5)
        svg(kind+'_'+tier,handle+fill(d,c)+line('M34 46H76' if kind=='sword' else 'M69 48H82',white,2)+dot(6,48,4,c))
        manifest['images'][kind+'_'+tier]['pivot']=[16,48]
svg('slash',fill('M12 3Q146 48 12 93Q120 48 12 3','#61FAEA')+fill('M40 16Q125 48 40 80Q112 48 40 16',white))
svg('hit',fill('M48 0L54 39 81 16 59 44 96 48 56 54 71 77 51 57 48 96 42 55 0 48 38 43 20 17 45 39Z',white))
svg('gate',line('M17 91V39A31 31 0 0 1 79 39V91M10 91H86','#657693',6)+line('M28 87V40A20 20 0 0 1 68 40V87M48 38L56 52 48 66 40 52Z','#48E6DD',3))
rng=random.Random(8)
bg='<defs><linearGradient id="fog" x2="0" y2="1"><stop stop-color="#090c1a"/><stop offset="1" stop-color="#33425c"/></linearGradient></defs><rect width="960" height="540" fill="url(#fog)"/>'
bg+=dot(655,181,92,'#93B4CF')+dot(638,159,92,'#182238')
for i in range(120):
    bg+=dot(rng.randrange(960),rng.randrange(420),rng.random()*1.3,'#7CA4B9')
for layer in range(2):
    for x in range(-10,960,58+layer*28):
        y=rng.randrange(140,355)+layer*80
        bg+=fill(f'M{x} 480V{y}l36 -25 8 13V480Z',['#202C44','#131B30'][layer])
svg('abyss',bg+fill('M0 450H960V540H0Z','#0B101F')+line('M0 450H960','#536A80',3),960,540)
for tier,c in colors.items():
    for key,d in dict(blade='M27 45L72 43 94 35Q85 52 63 52H27Z',great='M27 36H78L94 48 78 60H27Z',pistol='M10 41H59V50H30L22 66H10L15 50H10Z',scatter='M4 43H55L81 34V62L55 53H31L14 63H6L14 51H4Z').items():
        if key in ('blade','great'):
            b=line('M4 48H27','#9FAEC1',6)+line('M26 33V63',c,5)+fill(d,c)+line('M31 48H69',white,2)
        else:
            b=fill(d,c)+line('M22 44H54','#212538',3)+dot(17,46,3,white)+line('M34 51Q31 64 23 56',c,2)
        svg(key+'_'+tier,b)
        manifest['images'][key+'_'+tier]['pivot']=[16,48]
red='#FF6277'
svg('warning',line('M48 7L89 48 48 89 7 48Z M48 28V53',red,6)+dot(48,66,4,white))
svg('parry',line('M48 3V93M3 48H93M21 21L75 75M75 21L21 75','#FFE898',4)+'<circle cx="48" cy="48" r="28" stroke="white" stroke-width="5"/>')
svg('gaze',fill('M6 48Q48 -2 90 48Q48 98 6 48','#CA8BFF')+dot(48,48,19,'#151329')+line('M48 38V58',white,5))
svg('knight',line('M45 53L33 86M45 53L64 86M45 38L66 47 74 30 M45 38L25 58','#ACB9D1',8)+fill('M21 72L31 31H57L67 72Z M30 29V10L42 4 56 10V29Z','#59627F')+line('M41 18H57M34 39L45 51 55 39',red,4)+line('M74 37V3M64 22H84',white,5))
arches=''.join(line(f'M{x} 450V218q0 -65 66 -112q66 47 66 112V450','#101627',24)+line(f'M{x+66} 126V450M{x} 232H{x+132}','#11182B',7) for x in range(14,950,160))
svg('church',bg+arches+fill('M0 450H960V540H0Z','#0B101F')+line('M0 450H960','#69778C',3),960,540)
# duration, starting Hz, ending Hz, filtered noise fraction, decay
for key,(dur,f,g,n,k) in dict(warning=(.24,680,1320,.03,2),parry=(.48,1680,890,.18,6),pistol=(.26,234,48,.82,7),scatter=(.54,130,31,.73,6),execute=(.46,405,37,.36,5),peek=(1.24,290,880,.14,2),witness=(1.8,640,49,.25,2),swing=(.19,600,75,.96,4),hit=(.16,195,36,.39,7),hurt=(.28,345,66,.18,5),dash=(.23,90,530,.9,4),pickup=(.38,740,1110,0,4),reward=(.78,523,1046,0,3),click=(.075,890,610,.02,6),defeat=(.87,240,42,.09,4),portal=(1.1,115,460,.12,3)).items():
    rate=44100
    data=bytearray()
    phase=low=0
    for i in range(int(rate*dur)):
        t=i/rate/dur
        freq=f+(g-f)*t
        if key in ('pickup','reward'):
            freq=f*[1,1.25,1.5,2][min(3,int(t*6))] if key=='reward' else (f if t<.22 else g)
        phase+=2*math.pi*freq/rate
        low+=.21*(rng.uniform(-1,1)-low)
        env=min(1,i/(950 if key in ('dash','swing','portal') else 95))*math.exp(-k*t)*min(1,(1-t)*18)
        v=env*((1-n)*(math.sin(phase)+.23*math.sin(phase*2.003))+n*low*2.6)
        data+=struct.pack('<h',int(24500*math.tanh(v)))
    with wave.open(str(out/(key+'.wav')),'wb') as wav:
        wav.setparams((1,2,rate,0,'NONE','not compressed'))
        wav.writeframes(data)
    manifest['sounds'][key]='assets/'+key+'.wav'
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))

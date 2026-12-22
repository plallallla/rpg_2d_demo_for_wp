// 关卡数据格式：data/rooms.json 的唯一解释器。
// 规则一律数据驱动，按书写顺序求值：锁规则第一条不满足者胜出，goal 第一条命中者胜出。
// DEFAULT_ROOMS 与 data/rooms.json 内容必须完全一致（tests/rooms.test.mjs 与 tools/check-adventure.mjs 双重校验）。
// 进度位：前 5 个是教会外墙主线，后 3 个是三个扩展区域「从后方开启」的捷径位。
export const FLAGS=['key','wing','bridge','shortcut','archive','catacomb','belfry','stacks']
export const SOUNDS=['low','mid','high']
export const SECRET_KINDS=['sedative','inscription']
export const CONDITION_KEYS=['flag','not','bells','bellsBelow','cleared']
// 区域 / 房间类型 / 背景图集 / 矢量场景 / 配乐档：全部四选一式枚举，validateRooms 逐项校验。
export const REGIONS=[
  {id:'church',name:'教会外墙'},{id:'crypt',name:'地下墓穴'},
  {id:'belfry',name:'倒悬钟楼'},{id:'library',name:'禁忌图书馆'}]
export const TYPES=[
  {id:'safe',name:'入口安全房'},{id:'combat',name:'战斗房'},{id:'platform',name:'平台房'},
  {id:'puzzle',name:'机关房'},{id:'reward',name:'奖励房'},{id:'save',name:'存档房'},{id:'boss',name:'Boss 房'}]
// 四张背景图集各含上下两幅（垂直接缝 665），房间取 id%2 那一幅，图集由 background 指定。
export const BACKGROUNDS=['moonfall','vespers','eclipse','cistern']
// scenery.mjs 的六个矢量场景（无图降级时使用），按名字取。
export const SCENES=['walls','grave','cloister','tower','bridge','hall']
// music.mjs 的配乐档名；参数表在 music.mjs，这里只锁名字（数据层不得 import 表现层）。
export const TRACKS=['outer','graveyard','cloister','tower','bridge','boss','water','archive',
  'chapel','relic','crypt','bossCrypt','belfry','bossBelfry','stacks']
// Boss 房判定：bestiary 的 role 在 data/bestiary.json，这里只留关卡格式需要的 id 清单。
export const BOSSES=['boss','bishop','bellspirit']
// 手札地图位（GDD §4.7 map_position）：8 列 × 4 行，格子互不重叠。
export const MAP={cols:8,rows:4}

export const DEFAULT_ROOMS={
  version:1,
  bounds:{width:960,height:540,ground:450,minY:80},
  foes:{
    hound:{name:'灰烬猎犬',trueName:'噬钟犬 · 瓦尔',weakness:'扑空后的后摇，背甲全开',
      inscription:'坟土之下，它咬住的第一口是钟绳。'},
    guard:{name:'守墓重卫',trueName:'守墓人 · 欧列格',weakness:'收招与背身是唯一破绽',
      inscription:'他守的不是墓，是第十一份誓约。'},
    seer:{name:'凝视者',trueName:'空瞳 · 塞拉菲',weakness:'蓄光时本体无防',
      inscription:'她的眼睛留在钟里，人只是回声。'},
    boss:{name:'断誓骑士',trueName:'断誓骑士 · 埃德蒙',weakness:'收招、背身，蓄力可破甲',
      inscription:'他斩断的誓言，仍握在另一只手里。'},
    wretch:{name:'爬行者',trueName:'指骨爬者 · 伊万',weakness:'贴地时下盘无甲，跃起后收势迟缓',
      inscription:'他们把没说完的忏悔埋进土里，土便学会了爬行。'},
    bellower:{name:'钟喉',trueName:'钟喉 · 帕维尔',weakness:'吞钟回响时张口最久，喉口无甲',
      inscription:'他吞下的是一口哑钟，从此只会替它喊疼。'},
    moth:{name:'灰蛾',trueName:'灰蛾 · 薇拉',weakness:'扑翼悬停时翅面最薄，落地即散',
      inscription:'每只灰蛾都带着一页烧掉的字，飞向有光的地方。'},
    pilgrim:{name:'朝圣者',trueName:'叩首者 · 谢尔盖',weakness:'叩首起身的前摇，背囊无防',
      inscription:'他们走到了，只是走反了方向。'},
    chorister:{name:'唱诗者',trueName:'唱诗者 · 安娜',weakness:'换气的间隙，张口时喉间无甲',
      inscription:'诗班只剩一人，她仍按四声部唱完。'},
    hollow:{name:'空壳骑士',trueName:'空壳骑士 · 米哈伊',weakness:'甲缝在冲锋收势时敞开，绕背可破',
      inscription:'甲胄里没有尸体，只有一份没缴回的誓约。'},
    stitcher:{name:'缝尸',trueName:'缝尸 · 格列布',weakness:'抛针后的收招，针线离手即无防',
      inscription:'他把别人缝起来，是为了不看见自己身上的线。'},
    gazer:{name:'窥视者',trueName:'窥视者 · 塔季扬娜',weakness:'凝视时本体静止，目光离身即无防',
      inscription:'她看得太久了，眼睛长在了墙上。'},
    shade:{name:'影仆',trueName:'影仆 · 无名',weakness:'离影三步即散，依附时随主同伤',
      inscription:'影仆没有名字，因为名字被主人拿去抵债。'},
    bishop:{name:'缝尸主教',trueName:'缝尸主教 · 涅斯托尔',weakness:'破部位后跪地硬直，缠布尽断时无甲',
      inscription:'他把自己也缝进了教区的账本里。'},
    bellspirit:{name:'倒悬钟灵',trueName:'倒悬钟灵 · 阿列克谢',weakness:'悬摆最高点时钟舌外露，落地瞬间无防',
      inscription:'钟没有被敲响，是钟自己在等人来敲。'}
  },
  rooms:[
    // ── 一、教会外墙（0–5 主线不改，8–9 为新支线）────────────────
    {name:'教会外墙',region:'church',type:'safe',background:'moonfall',scene:'walls',music:'outer',map:[1,1],
      enemy:null,
      platforms:[{left:365,right:595,y:196}],
      hidden:[{left:250,right:350,y:290}],
      hiddenProp:{kind:'sedative'},
      gates:[
        {x:80,to:1,label:'墓园'},
        {x:880,to:2,label:'回廊',locks:[{flag:'key',text:'缺少墓园铜钥'}]},
        {x:480,y:196,to:'lever',set:'bridge',
          label:{default:'放下吊桥',done:'吊桥已降',when:'bridge'},
          locks:[{flag:'wing',text:'需要翼印'}]},
        {x:695,to:4,label:'钟桥捷径',showIf:'shortcut'}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {when:{not:'bridge'},text:'在中间连续长跳两次，上台启动绞盘'},
        {when:{flag:'shortcut'},text:'走右侧捷径前往钟桥'},
        {text:'向右回到回廊'}]},
    {name:'无名墓园',region:'church',type:'combat',background:'moonfall',scene:'grave',music:'graveyard',map:[0,1],
      enemy:'hound',
      platforms:[{left:37,right:201,y:325},{left:684,right:812,y:288}],
      hidden:[{left:540,right:640,y:270}],
      hiddenProp:{kind:'inscription',foe:'hound'},
      shrine:0,reward:'key',
      gates:[
        {x:880,to:0,label:'返回外墙'},
        {x:80,to:6,label:'沉钟水窖',locks:[{flag:'key',text:'缺少墓园铜钥'}]},
        {x:748,y:288,to:8,label:'猎人遗骸'}],
      goal:[
        {when:{not:'key'},text:'击败猎犬，取铜钥'},
        {text:'铜钥入手 · 左探水窖，右返外墙'}]},
    {name:'破碎回廊',region:'church',type:'combat',background:'vespers',scene:'cloister',music:'cloister',map:[2,1],
      enemy:'guard',
      platforms:[{left:365,right:595,y:196}],
      hidden:[{left:200,right:320,y:150}],
      hiddenProp:{kind:'inscription',foe:'guard'},
      gates:[
        {x:80,to:0,label:'外墙'},
        {x:880,to:3,label:'高塔'},
        {x:480,y:196,to:4,label:'悬钟桥',locks:[{flag:'wing',text:'需要翼印'}]},
        {x:640,to:9,label:'忏悔室'}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {text:'在中央二段跳，登上钟桥入口'}]},
    {name:'祈祷高塔',region:'church',type:'combat',background:'vespers',scene:'tower',music:'tower',map:[3,1],
      enemy:'seer',
      platforms:[{left:145,right:319,y:308},{left:656,right:848,y:202}],
      hidden:[{left:540,right:620,y:160}],
      hiddenProp:{kind:'sedative'},
      shrine:1,reward:'wing',
      gates:[
        {x:80,to:2,label:'返回回廊'},
        {x:880,to:7,label:'书库捷径',locks:[{flag:'archive',text:'从书库另一侧开启'}]}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'击败凝视者，获得翼印'},
        {text:'翼印 · 空中再按一次跳跃，向左返回'}]},
    {name:'悬钟桥',region:'church',type:'save',background:'eclipse',scene:'bridge',music:'bridge',map:[4,1],
      enemy:null,
      platforms:[{left:220,right:355,y:313},{left:605,right:762,y:230}],
      hidden:[{left:400,right:540,y:180}],
      hiddenProp:{kind:'inscription',foe:'seer'},
      shrine:1,
      gates:[
        {x:80,to:2,label:'回廊'},
        {x:405,to:0,set:'shortcut',label:{default:'开启外墙捷径',done:'外墙捷径',when:'shortcut'}},
        {x:880,to:5,label:'断誓大厅',locks:[{flag:'bridge',text:'外墙绞盘未启动'}]},
        {x:300,y:313,to:15,label:'钟楼底层',locks:[{flag:'wing',text:'需要翼印'}]}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'向右前往高塔'},
        {when:{flag:'bridge'},text:'吊桥已降 · 向右迎战'},
        {text:'走中央捷径回外墙，上高台放下吊桥'}]},
    {name:'断誓大厅',region:'church',type:'boss',background:'eclipse',scene:'hall',music:'boss',map:[5,1],
      enemy:'boss',ward:[1,3,4],
      platforms:[{left:34,right:184,y:299},{left:776,right:926,y:299}],
      hidden:[],gates:[],
      goal:[{text:'终战 · 击败断誓骑士'}]},
    // ── 二、地下墓穴（6 水窖向下延伸，Boss 缝尸主教）──────────────
    {name:'沉钟水窖',region:'crypt',type:'puzzle',background:'cistern',scene:'bridge',music:'water',map:[0,2],
      enemy:null,
      platforms:[{left:90,right:310,y:318},{left:650,right:870,y:318},{left:371,right:589,y:205}],
      hidden:[{left:420,right:540,y:120}],
      hiddenProp:{kind:'sedative'},
      bells:[{platform:0,label:'低钟',sound:'low'},{platform:1,label:'中钟',sound:'mid'},
        {platform:2,label:'高钟',sound:'high'}],
      gates:[
        {x:880,to:1,label:'返回墓园'},
        {x:80,to:7,label:'白烬书库',
          locks:[{bells:3,text:'需敲响三钟'},{flag:'wing',text:'需要翼印'}]},
        {x:480,to:10,label:'地下墓穴',
          locks:[{bells:3,text:'需敲响三钟'},{flag:'wing',text:'需要翼印'}]}],
      goal:[
        {when:{bellsBelow:3},text:'低 → 中 → 高　·　敲钟 {bells}/3'},
        {when:{flag:'wing'},text:'三钟齐鸣 · 向左进入书库'},
        {text:'三钟齐鸣 · 先回高塔取翼印'}]},
    // ── 三、禁忌图书馆（7 书库向内延伸，无 Boss，真名奖励）────────
    {name:'白烬书库',region:'library',type:'puzzle',background:'cistern',scene:'tower',music:'archive',map:[1,3],
      enemy:null,
      platforms:[{left:172,right:362,y:302},{left:587,right:823,y:210}],
      hidden:[{left:60,right:160,y:130}],
      hiddenProp:{kind:'inscription',foe:'boss'},
      lectern:{platform:1,label:'取回声抄本'},
      gates:[
        {x:80,to:6,label:'沉钟水窖'},
        {x:880,to:3,label:'高塔捷径',locks:[{flag:'archive',text:'先取回声抄本'}]},
        {x:267,y:302,to:20,label:'书库深处',locks:[{flag:'archive',text:'先取回声抄本'}]}],
      goal:[
        {when:{flag:'archive'},text:'抄本归位 · 右侧捷径通往高塔'},
        {text:'二段跳上右台，取回声抄本'}]},
    // ── 教会外墙支线 ────────────────────────────────────────────
    {name:'猎人遗骸',region:'church',type:'reward',background:'moonfall',scene:'grave',music:'relic',map:[0,0],
      enemy:null,
      platforms:[{left:120,right:310,y:318},{left:600,right:790,y:230}],
      hidden:[{left:390,right:520,y:172}],
      hiddenProp:{kind:'sedative'},
      gates:[{x:880,to:1,label:'返回墓园'}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {when:{not:'wing'},text:'右高台离地 220 · 需要翼印'},
        {text:'窥视起石台显形 · 台上留着猎人的遗物'}]},
    {name:'忏悔室',region:'church',type:'save',background:'vespers',scene:'cloister',music:'chapel',map:[2,0],
      enemy:null,
      platforms:[{left:140,right:330,y:300},{left:630,right:820,y:208}],
      shrine:0,
      gates:[{x:880,to:2,label:'返回回廊'}],
      goal:[
        {when:{not:'key'},text:'向左进入墓园，寻找铜钥'},
        {text:'点亮魂灯休息 · 疯狂降至 35，清除诅咒'}]},
    // ── 地下墓穴 ────────────────────────────────────────────────
    {name:'墓穴入口',region:'crypt',type:'safe',background:'cistern',scene:'grave',music:'crypt',map:[1,2],
      enemy:null,
      platforms:[{left:120,right:330,y:318},{left:620,right:820,y:250}],
      shrine:0,
      gates:[
        {x:880,to:6,label:'返回水窖'},
        {x:80,to:11,label:'尸骸窄道'},
        {x:720,y:250,to:13,label:'骨窖捷径',showIf:'catacomb'}],
      goal:[
        {when:{not:'catacomb'},text:'向左深入墓穴'},
        {text:'吊闸已降 · 右上高台直达骨窖'}]},
    {name:'尸骸窄道',region:'crypt',type:'platform',background:'cistern',scene:'cloister',music:'crypt',map:[2,2],
      enemy:'wretch',
      platforms:[{left:90,right:270,y:330},{left:430,right:590,y:250},{left:760,right:920,y:300}],
      hidden:[{left:300,right:420,y:180}],
      hiddenProp:{kind:'inscription',foe:'wretch'},
      gates:[
        {x:880,to:10,label:'返回入口'},
        {x:80,to:12,label:'缝尸间'}],
      goal:[
        {when:{not:'catacomb'},text:'击败爬行者，向左深入'},
        {text:'吊闸已降 · 可从入口走捷径回骨窖'}]},
    {name:'缝尸间',region:'crypt',type:'combat',background:'cistern',scene:'hall',music:'crypt',map:[3,2],
      enemy:'stitcher',
      platforms:[{left:60,right:230,y:300},{left:410,right:570,y:196},{left:730,right:900,y:300}],
      hidden:[{left:600,right:700,y:140}],
      hiddenProp:{kind:'sedative'},
      gates:[
        {x:880,to:11,label:'返回窄道'},
        {x:490,y:196,to:13,label:'骨窖',locks:[{flag:'wing',text:'需要翼印'}]}],
      goal:[
        {when:{not:'wing'},text:'中央高台离地 254 · 需要翼印'},
        {text:'二段跳上中央高台，前往骨窖'}]},
    {name:'骨窖',region:'crypt',type:'save',background:'cistern',scene:'tower',music:'crypt',map:[4,2],
      enemy:null,
      platforms:[{left:80,right:240,y:300},{left:330,right:470,y:220},{left:560,right:700,y:300},{left:790,right:930,y:220}],
      shrine:1,
      gates:[
        {x:80,to:12,label:'返回缝尸间'},
        {x:160,y:300,to:10,set:'catacomb',label:{default:'降下墓穴吊闸',done:'墓穴吊闸',when:'catacomb'}},
        {x:860,y:220,to:14,label:'主教座堂',
          locks:[{flag:'key',text:'缺少墓园铜钥'},{flag:'wing',text:'需要翼印'},{flag:'bridge',text:'外墙绞盘未启动'}]}],
      goal:[
        {when:{not:'catacomb'},text:'左台绞轮 · 降下墓穴吊闸'},
        {when:{not:'bridge'},text:'回外墙启动绞盘，降下吊桥'},
        {text:'吊闸与吊桥俱备 · 右上高台迎战主教'}]},
    {name:'主教座堂',region:'crypt',type:'boss',background:'cistern',scene:'hall',music:'bossCrypt',map:[5,2],
      enemy:'bishop',ward:[10,13],
      platforms:[{left:60,right:200,y:299},{left:760,right:900,y:299}],
      hidden:[],
      gates:[{x:80,to:13,label:'返回骨窖'}],
      goal:[{text:'区域 Boss · 击败缝尸主教'}]},
    // ── 倒悬钟楼（4 悬钟桥向上延伸，Boss 倒悬钟灵）───────────────
    {name:'钟楼底层',region:'belfry',type:'safe',background:'eclipse',scene:'tower',music:'belfry',map:[4,0],
      enemy:null,
      platforms:[{left:120,right:320,y:312},{left:640,right:840,y:224}],
      shrine:0,
      gates:[
        {x:880,to:4,label:'返回悬钟桥'},
        {x:80,to:16,label:'倒悬廊'},
        {x:740,y:224,to:18,label:'钟舌捷径',showIf:'belfry'}],
      goal:[
        {when:{not:'belfry'},text:'向上深入钟楼'},
        {text:'吊笼已开 · 右上高台直达钟舌平台'}]},
    {name:'倒悬廊',region:'belfry',type:'combat',background:'eclipse',scene:'bridge',music:'belfry',map:[5,0],
      enemy:'moth',
      platforms:[{left:70,right:240,y:300},{left:400,right:560,y:210},{left:720,right:890,y:300}],
      hidden:[{left:290,right:410,y:150}],
      hiddenProp:{kind:'sedative'},
      gates:[
        {x:880,to:15,label:'返回钟楼底层'},
        {x:80,to:17,label:'钟腹'}],
      goal:[
        {when:{not:'belfry'},text:'击败灰蛾，向上进入钟腹'},
        {text:'绞轮已动 · 左行或回头走吊笼捷径'}]},
    {name:'钟腹',region:'belfry',type:'puzzle',background:'eclipse',scene:'bridge',music:'belfry',map:[6,0],
      enemy:'bellower',
      platforms:[{left:90,right:270,y:318},{left:620,right:800,y:318},{left:360,right:600,y:210}],
      gates:[
        {x:880,to:16,label:'返回倒悬廊'},
        {x:480,y:210,to:'lever',set:'belfry',
          label:{default:'摇动钟腹绞轮',done:'绞轮已动',when:'belfry'}},
        {x:80,to:18,label:'钟舌平台',locks:[{flag:'belfry',text:'钟腹绞轮未动'}]}],
      goal:[
        {when:{not:'belfry'},text:'击败钟喉，上中央高台摇动绞轮'},
        {text:'绞轮已动 · 左行上钟舌平台'}]},
    {name:'钟舌平台',region:'belfry',type:'platform',background:'eclipse',scene:'tower',music:'belfry',map:[7,0],
      enemy:null,
      platforms:[{left:60,right:220,y:300},{left:320,right:460,y:214},{left:560,right:700,y:300},{left:800,right:940,y:214}],
      shrine:1,
      gates:[
        {x:80,to:17,label:'返回钟腹'},
        {x:130,y:300,to:15,label:'钟楼吊笼'},
        {x:870,y:214,to:19,label:'钟灵之巅',
          locks:[{flag:'key',text:'缺少墓园铜钥'},{flag:'wing',text:'需要翼印'},{flag:'bridge',text:'外墙绞盘未启动'}]}],
      goal:[
        {when:{not:'belfry'},text:'钟腹的绞轮还没动'},
        {when:{not:'bridge'},text:'回外墙启动绞盘，降下吊桥'},
        {text:'右上高台 · 迎战倒悬钟灵'}]},
    {name:'钟灵之巅',region:'belfry',type:'boss',background:'eclipse',scene:'hall',music:'bossBelfry',map:[7,1],
      enemy:'bellspirit',ward:[15,18],
      platforms:[{left:40,right:190,y:290},{left:770,right:920,y:290}],
      hidden:[],
      gates:[{x:80,to:18,label:'返回钟舌平台'}],
      goal:[{text:'区域 Boss · 击败倒悬钟灵'}]},
    // ── 禁忌图书馆 ──────────────────────────────────────────────
    {name:'书库深处',region:'library',type:'combat',background:'cistern',scene:'cloister',music:'stacks',map:[2,3],
      enemy:'pilgrim',
      platforms:[{left:100,right:280,y:320},{left:420,right:600,y:230},{left:740,right:920,y:320}],
      gates:[
        {x:880,to:7,label:'返回书库'},
        {x:80,to:21,label:'禁书廊'},
        {x:510,y:230,to:22,label:'书架暗门',showIf:'stacks'}],
      goal:[
        {when:{not:'stacks'},text:'向左深入书库'},
        {text:'书架暗门已开 · 中台直达静默书阁'}]},
    {name:'禁书廊',region:'library',type:'combat',background:'cistern',scene:'tower',music:'stacks',map:[3,3],
      enemy:'hollow',
      platforms:[{left:70,right:240,y:300},{left:410,right:570,y:196},{left:740,right:910,y:300}],
      hidden:[{left:620,right:720,y:140}],
      hiddenProp:{kind:'inscription',foe:'hollow'},
      gates:[
        {x:880,to:20,label:'返回书库深处'},
        {x:80,to:22,label:'静默书阁'}],
      goal:[
        {when:{not:'stacks'},text:'击败空壳骑士，向左推进'},
        {text:'暗门已开 · 随时可走捷径回书库'}]},
    {name:'静默书阁',region:'library',type:'save',background:'cistern',scene:'cloister',music:'stacks',map:[4,3],
      enemy:null,
      platforms:[{left:110,right:300,y:316},{left:400,right:540,y:230},{left:700,right:860,y:230}],
      shrine:0,
      gates:[
        {x:880,to:21,label:'返回禁书廊'},
        {x:470,y:230,to:20,set:'stacks',label:{default:'推开书架暗门',done:'书架暗门',when:'stacks'}},
        {x:80,to:23,label:'真名圣龛',
          locks:[{cleared:14,text:'先击败缝尸主教'},{cleared:19,text:'先击败倒悬钟灵'}]}],
      goal:[
        {when:{not:'stacks'},text:'中台暗门 · 开出回书库的捷径'},
        {text:'左门通真名圣龛 · 需先败两位区域 Boss'}]},
    {name:'真名圣龛',region:'library',type:'reward',background:'cistern',scene:'hall',music:'chapel',map:[5,3],
      enemy:null,
      platforms:[{left:150,right:320,y:300},{left:520,right:680,y:220},{left:800,right:930,y:220}],
      hidden:[{left:360,right:480,y:160}],
      hiddenProp:{kind:'inscription',foe:'bellspirit'},
      gates:[{x:880,to:22,label:'返回静默书阁'}],
      goal:[{text:'窥视起石台显形 · 圣龛刻着倒悬钟灵的真名'}]}
  ]
}

const num=v=>typeof v==='number'&&Number.isFinite(v)
// 条件对象：{flag} 需要该位为真，{not} 需要该位为假，{bells} 需要钟数达标，{bellsBelow} 需要钟数不足，
// {cleared} 需要已清空该房。字符串 'bridge' 是 {flag:'bridge'} 的简写。全部条件同时成立才算成立。
function normalize(cond){return typeof cond==='string'?{flag:cond}:cond}
export function conditionMet(cond,p){
  const c=normalize(cond)
  if(!c)return true
  if(c.flag!==undefined&&!p[c.flag])return false
  if(c.not!==undefined&&p[c.not])return false
  if(c.bells!==undefined&&(p.bells||0)<c.bells)return false
  if(c.bellsBelow!==undefined&&(p.bells||0)>=c.bellsBelow)return false
  if(c.cleared!==undefined&&!(p.cleared||[]).includes(c.cleared))return false
  return true
}
// 文案里的 {bells} 之类占位符取自进度，编辑器预览也走这一条。
function fill(text,p){
  return typeof text==='string'&&p?text.replace(/\{(\w+)\}/g,(_,k)=>String(p[k]??'')):text
}
function labelOf(label,p){
  if(label===null||label===undefined)return ''
  if(typeof label==='string')return fill(label,p)
  const done=label.done&&conditionMet(label.when,p)
  return fill(done?label.done:label.default,p)
}
function anchorOf(room,index){
  const a=room.platforms[index]
  return a?{x:(a.left+a.right)/2,y:a.y}:null
}

// 返回错误文案列表；空数组即数据可用。每条错误都带定位前缀，编辑器原样显示。
export function validateRooms(data){
  const errors=[]
  const bad=(where,msg)=>errors.push(where+'：'+msg)
  if(!data||typeof data!=='object')return ['数据必须是 JSON 对象']
  if(data.version!==1)bad('version','只接受 1，收到 '+JSON.stringify(data.version))
  const b=data.bounds||{}
  if(!num(b.width)||!num(b.height)||!num(b.ground)||!num(b.minY)||!(b.minY>0&&b.minY<b.ground&&b.ground<=b.height))
    bad('bounds','需要 {width,height,ground,minY}，且 0 < minY < ground ≤ height')
  const width=num(b.width)?b.width:960,ground=num(b.ground)?b.ground:450,minY=num(b.minY)?b.minY:80
  if(!data.rooms||!Array.isArray(data.rooms)||!data.rooms.length){
    bad('rooms','房间列表不能为空')
    return errors
  }
  const count=data.rooms.length
  if(!data.foes||typeof data.foes!=='object'||!Object.keys(data.foes).length)bad('foes','敌人档案表不能为空')
  const foes=data.foes&&typeof data.foes==='object'?data.foes:{}
  for(const [id,f] of Object.entries(foes)){
    if(!f||typeof f!=='object'){bad('foes.'+id,'必须是对象');continue}
    for(const field of ['name','trueName','weakness','inscription'])
      if(typeof f[field]!=='string'||!f[field])bad('foes.'+id,'缺'+field)
  }
  // 条件字段检查：flag/not 必须是已知进度位，bells 类必须是 0..钟数 的整数。
  const bellsRooms=data.rooms.filter(r=>r&&Array.isArray(r.bells)&&r.bells.length)
  const bellTotal=bellsRooms.length?bellsRooms[0].bells.length:0
  const checkCond=(cond,where,optional)=>{
    if(cond===undefined||cond===null)return optional?void 0:bad(where,'缺条件')
    const c=normalize(cond)
    if(typeof c!=='object'){bad(where,'条件必须是字段名字符串或对象');return}
    const keys=Object.keys(c).filter(k=>k!=='text')
    if(!keys.length)bad(where,'条件缺字段（flag / not / bells / bellsBelow / cleared 至少一个）')
    for(const k of keys){
      if(!CONDITION_KEYS.includes(k)){bad(where,'未知条件字段 '+k);continue}
      const v=c[k]
      if(k==='flag'||k==='not'){
        if(!FLAGS.includes(v))bad(where,'"'+k+'" 必须是 '+FLAGS.join(' / ')+' 之一，收到 '+JSON.stringify(v))
      }else if(k==='cleared'){
        if(!Number.isInteger(v)||v<0||v>=count)bad(where,'"cleared" 必须是存在的房间号')
      }else if(!Number.isInteger(v)||v<0||v>bellTotal)bad(where,'"'+k+'" 必须是 0..'+bellTotal+' 的整数')
    }
  }
  const checkLedge=(a,where)=>{
    if(!a||typeof a!=='object'){bad(where,'必须是 {left,right,y}');return}
    if(!num(a.left)||!num(a.right)||!num(a.y)){bad(where,'left / right / y 必须是数字');return}
    if(!(a.left>=0&&a.left<a.right&&a.right<=width))bad(where,'左右端越界：'+a.left+'–'+a.right+'（房宽 '+width+'）')
    if(!(a.y>minY&&a.y<ground))bad(where,'高度越界：'+a.y+'（须在 '+minY+' 与地面 '+ground+' 之间）')
  }
  const pick=(list,where)=>value=>{
    if(!list.includes(value))bad(where,'必须是 '+list.join(' / ')+' 之一，收到 '+JSON.stringify(value))
  }
  const seen=new Set(),titles=new Set(),cells=new Set()
  data.rooms.forEach((room,id)=>{
    const at='房间 '+id
    if(!room||typeof room!=='object'){bad(at,'必须是对象');return}
    if(typeof room.name!=='string'||!room.name)bad(at,'缺 name')
    else if(titles.has(room.name))bad(at,'房间名重复：'+room.name)
    else titles.add(room.name)
    // 每房一景：区域 / 类型 / 背景图集 / 矢量场景 / 配乐档 / 手札地图位，缺一不可。
    pick(REGIONS.map(r=>r.id),at+' region')(room.region)
    pick(TYPES.map(t=>t.id),at+' type')(room.type)
    pick(BACKGROUNDS,at+' background')(room.background)
    pick(SCENES,at+' scene')(room.scene)
    pick(TRACKS,at+' music')(room.music)
    const m=room.map
    if(!Array.isArray(m)||m.length!==2||!Number.isInteger(m[0])||!Number.isInteger(m[1])
      ||m[0]<0||m[0]>=MAP.cols||m[1]<0||m[1]>=MAP.rows)
      bad(at+' map','需要 [列,行]，列 0..'+(MAP.cols-1)+'、行 0..'+(MAP.rows-1))
    else if(cells.has(m[0]+','+m[1]))bad(at+' map','地图位 '+m.join(',')+' 已被别的房间占用')
    else cells.add(m[0]+','+m[1])
    if(room.enemy!==null&&room.enemy!==undefined&&!foes[room.enemy])bad(at,'敌人 "'+room.enemy+'" 不在 foes 档案表里')
    // 类型自洽：安全房 / 存档房 / 奖励房不放强制战斗；Boss 只能住 Boss 房，Boss 房必须住 Boss。
    if(BOSSES.includes(room.enemy)!==(room.type==='boss'))
      bad(at,'type '+(room.type??'?')+' 与敌人 '+(room.enemy??'无')+' 不匹配：Boss 只能住在 Boss 房，Boss 房必须住 Boss')
    else if(room.enemy&&['safe','save','reward'].includes(room.type))
      bad(at,'type '+room.type+' 不该放敌人（战斗放 combat / platform / puzzle，安全房·存档房·奖励房留空）')
    // 魂灯庇护按 Boss 房声明：ward 列出必须点亮的魂灯房间（同区域存档房），全亮才抵挡该 Boss 一击。
    if(room.ward!==undefined&&room.ward!==null){
      const where=at+' ward'
      if(!Array.isArray(room.ward)||!room.ward.length)bad(where,'必须是非空的魂灯房间号数组')
      else if(room.type!=='boss')bad(where,'只有 Boss 房能声明庇护')
      else{
        if(new Set(room.ward).size!==room.ward.length)bad(where,'魂灯房间重复')
        room.ward.forEach((s,i)=>{
          const other=data.rooms[s]
          if(!Number.isInteger(s)||!other)bad(where+' '+i,'房间号不存在')
          else if(!Number.isInteger(other.shrine))bad(where+' '+i,'房间 '+s+' 没有魂灯（shrine）')
          else if(other.region!==room.region)bad(where+' '+i,'房间 '+s+' 不在 '+room.region+' 区域')
        })
      }
    }else if(room.type==='boss')bad(at,'Boss 房必须用 ward 声明庇护所需的魂灯房间')
    if(room.type==='save'&&!Number.isInteger(room.shrine))bad(at,'存档房必须有一盏魂灯（shrine）')
    if(!Array.isArray(room.platforms)||!room.platforms.length)bad(at,'至少要有一块平台（魂灯与机关需要落脚点）')
    else room.platforms.forEach((a,i)=>checkLedge(a,at+' 平台 '+i))
    if(room.hidden!==undefined&&!Array.isArray(room.hidden))bad(at,'hidden 必须是数组')
    else (room.hidden||[]).forEach((a,i)=>checkLedge(a,at+' 隐藏石台 '+i))
    if(room.hiddenProp!==null&&room.hiddenProp!==undefined){
      const s=room.hiddenProp,where=at+' 隐藏互动'
      if(!s||typeof s!=='object'){bad(where,'必须是 {kind,foe}')}
      else{
        if(!SECRET_KINDS.includes(s.kind))bad(where,'kind 必须是 '+SECRET_KINDS.join(' / ')+' 之一')
        if(s.kind==='inscription'&&!s.foe)bad(where,'铭文必须指定 foe')
        if(s.foe&&!foes[s.foe])bad(where,'foe "'+s.foe+'" 不在 foes 档案表里')
        if(!(room.hidden&&room.hidden.length))bad(where,'房间没有隐藏石台，互动无处安放')
      }
    }
    for(const key of ['shrine']){
      if(room[key]===undefined||room[key]===null)continue
      const i=room[key]
      if(!Number.isInteger(i)||!room.platforms||!room.platforms[i])bad(at+' 魂灯','平台索引 '+i+' 不存在')
    }
    if(room.reward!==undefined&&room.reward!==null&&!FLAGS.includes(room.reward))
      bad(at,'reward 必须是 '+FLAGS.join(' / ')+' 之一')
    const checkProp=(prop,where,extra)=>{
      if(!prop||typeof prop!=='object'){bad(where,'必须是 {platform,label}');return}
      if(typeof prop.label!=='string'||!prop.label)bad(where,'缺 label')
      if(!Number.isInteger(prop.platform)||!room.platforms||!room.platforms[prop.platform])
        bad(where,'平台索引 '+prop.platform+' 不存在')
      extra&&extra(prop,where)
    }
    if(room.bells!==undefined&&room.bells!==null){
      if(!Array.isArray(room.bells)||!room.bells.length)bad(at+' 三钟','必须是非空数组')
      else room.bells.forEach((bell,i)=>checkProp(bell,at+' 钟 '+i,(bell,where)=>{
        if(!SOUNDS.includes(bell.sound))bad(where,'sound 必须是 '+SOUNDS.join(' / ')+' 之一')
      }))
    }
    if(room.lectern!==undefined&&room.lectern!==null)checkProp(room.lectern,at+' 抄本')
    if(!Array.isArray(room.gates))bad(at,'gates 必须是数组')
    else room.gates.forEach((g,i)=>{
      const where=at+' 门 '+i
      if(!g||typeof g!=='object'){bad(where,'必须是对象');return}
      if(!num(g.x)||g.x<0||g.x>width)bad(where,'x 越界：'+g.x)
      if(g.y!==undefined&&(!num(g.y)||g.y<=minY||g.y>ground))bad(where,'y 越界：'+g.y)
      if(g.to!=='lever'&&(!Number.isInteger(g.to)||!data.rooms[g.to]))bad(where,'to 指向不存在的房间：'+JSON.stringify(g.to))
      else if(g.to===id)bad(where,'门指向自己')
      if(g.set!==undefined&&!FLAGS.includes(g.set))bad(where,'set 必须是 '+FLAGS.join(' / ')+' 之一')
      if(g.showIf!==undefined)checkCond(g.showIf,where+' showIf',true)
      if(g.label!==undefined&&g.label!==null&&typeof g.label!=='string'){
        if(typeof g.label!=='object'||typeof g.label.default!=='string'||typeof g.label.done!=='string'||g.label.when===undefined)
          bad(where,'label 必须是字符串或 {default,done,when}')
        else checkCond(g.label.when,where+' label.when',true)
      }
      if(g.locks!==undefined){
        if(!Array.isArray(g.locks))bad(where,'locks 必须是数组')
        else g.locks.forEach((lock,j)=>{
          const at2=where+' 锁 '+j
          if(!lock||typeof lock!=='object'){bad(at2,'必须是 {条件,text}');return}
          if(typeof lock.text!=='string'||!lock.text)bad(at2,'缺提示文案 text')
          checkCond(lock,at2)
        })
        }
      const key=g.x+'>'+g.to
      if(seen.has(id+':'+key))bad(where,'同一位置重复的门：'+key)
      seen.add(id+':'+key)
    })
    if(!Array.isArray(room.goal)||!room.goal.length)bad(at,'goal 必须是非空数组')
    else room.goal.forEach((rule,i)=>{
      const where=at+' 目标文案 '+i
      if(!rule||typeof rule!=='object'){bad(where,'必须是 {when,text}');return}
      if(typeof rule.text!=='string'||!rule.text)bad(where,'缺 text')
      if(rule.when===undefined){
        if(i!==room.goal.length-1)bad(where,'无条件的兜底文案只能排在最后')
      }else{
        if(i===room.goal.length-1)bad(where,'最后一条必须是无条件兜底文案，否则该状态没有目标')
        checkCond(rule.when,where+' when')
      }
    })
  })
  if(bellsRooms.length>1)bad('rooms','三钟只能放在一间房（现有 '+bellsRooms.length+' 间）')
  if(data.rooms.filter(r=>r&&r.lectern).length>1)bad('rooms','抄本只能放在一间房')
  data.rooms.forEach((room,id)=>{
    if(room&&Array.isArray(room.gates)&&!room.gates.length&&
      !data.rooms.some((other,from)=>from!==id&&other&&Array.isArray(other.gates)&&other.gates.some(g=>g.to===id)))
      bad('房间 '+id,'既没有出口，也没有任何门指向它')
  })
  return errors
}

// 返回与 route.mjs 同形状的导出表；调用方拿到的是稳定单例（bells / lectern 可用 === 比较）。
export function compileRooms(source){
  const data=source||DEFAULT_ROOMS
  const list=data.rooms
  const rooms=list.map(r=>r.name)
  const enemies=list.map(r=>r.enemy??null)
  const names={},trueNames={},weaknesses={},inscriptions={}
  for(const [id,f] of Object.entries(data.foes)){
    names[id]=f.name;trueNames[id]=f.trueName
    weaknesses[id]=f.weakness;inscriptions[id]=f.inscription
  }
  const bellRoom=list.find(r=>r.bells&&r.bells.length)
  const bells=bellRoom?bellRoom.bells.map(b=>({...anchorOf(bellRoom,b.platform),label:b.label,sound:b.sound})):[]
  const bellsHome=bellRoom?list.indexOf(bellRoom):-1
  const lecternRoom=list.find(r=>r.lectern)
  const lectern=lecternRoom?{...anchorOf(lecternRoom,lecternRoom.lectern.platform),label:lecternRoom.lectern.label}:null
  const lecternHome=lecternRoom?list.indexOf(lecternRoom):-1
  const platforms=id=>list[id].platforms.map(({left,right,y})=>({left,right,y}))
  const hiddenLedges=id=>(list[id]&&list[id].hidden||[]).map(({left,right,y})=>({left,right,y,hidden:true}))
  // 魂灯庇护：Boss 房的 ward 列表；wardOf 取所在区域 Boss 的列表，供 HUD 在任何房间显示本区进度。
  const wards=list.map(r=>r.ward?r.ward.slice():[])
  const wardRooms=id=>(list[id]&&wards[id])||[]
  const wardOf=id=>{
    const region=list[id]&&list[id].region
    const boss=list.find(r=>r.region===region&&r.type==='boss')
    return boss?wardRooms(list.indexOf(boss)):[]
  }
  // 每房一景：表现层（art / scenery / music / atlas / 手札）按这些表取值，不再用 id>>1 或 clamp。
  const regions=list.map(r=>r.region),types=list.map(r=>r.type)
  const plates=list.map(r=>r.background),scenes=list.map(r=>r.scene),tracks=list.map(r=>r.music)
  const mapPoints=list.map(r=>[r.map[0],r.map[1]])
  const gateDefs=id=>(list[id]&&list[id].gates||[]).map(g=>({...g}))
  // 捷径对：从另一侧开启后才出现的门（showIf），图上画虚线；成对取无序。
  const shortcuts=list.flatMap((room,a)=>(room.gates||[])
    .filter(g=>g.showIf!==undefined&&Number.isInteger(g.to))
    .map(g=>[a,g.to]))
  function hiddenProp(id){
    const room=list[id],secret=room&&room.hiddenProp
    if(!secret)return null
    const a=room.hidden[0]
    return {x:(a.left+a.right)/2,y:a.y,kind:secret.kind,foe:secret.foe??null,
      label:secret.kind==='sedative'?'拾取镇定剂':'读真名铭文'}
  }
  function shrine(id){
    const room=list[id]
    if(!room||!Number.isInteger(room.shrine))return null
    return anchorOf(room,room.shrine)
  }
  function gates(id,p){
    const room=list[id]
    if(!room)return []
    const out=[]
    for(const g of room.gates||[]){
      if(g.showIf!==undefined&&!conditionMet(g.showIf,p))continue
      let lock=''
      for(const rule of g.locks||[])if(!conditionMet(rule,p)){lock=rule.text;break}
      out.push({x:g.x,y:g.y??data.bounds.ground,to:g.to,label:labelOf(g.label,p),lock})
    }
    return out
  }
  function travel(id,p,g){
    if(!g||g.lock)return id
    const room=list[id]
    const def=room&&(room.gates||[]).find(d=>d.x===g.x&&d.to===g.to)
    if(def&&def.set)p[def.set]=true
    if(g.to==='lever')return id
    return g.to
  }
  function reward(id,p){
    if(!p.cleared.includes(id))p.cleared.push(id)
    const flag=list[id]&&list[id].reward
    if(flag)p[flag]=true
  }
  function goal(id,p){
    const room=list[id]
    if(!room)return ''
    for(const rule of room.goal||[])if(conditionMet(rule.when,p))return fill(rule.text,p)
    return ''
  }
  function branchTarget(id,p,near){
    const room=list[id]
    if(!room)return undefined
    if(room.bells&&p.bells<bells.length)return bells.find(near)
    if(room.lectern&&!p.archive&&near(lectern))return lectern
    return undefined
  }
  return {rooms,enemies,names,trueNames,weaknesses,inscriptions,bells,bellsHome,lectern,lecternHome,
    regions,types,plates,scenes,tracks,mapPoints,gateDefs,shortcuts,wards,wardRooms,wardOf,
    platforms,hiddenLedges,hiddenProp,shrine,gates,travel,reward,goal,branchTarget}
}

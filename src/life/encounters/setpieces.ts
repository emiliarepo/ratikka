import {transform,sides,V,type Part} from '../people/kit.js'
import type {Ground} from '../../town/ground/spatial.js'
import type {Anchor} from './figures.js'
import {castId,standing,tallness,type Company,type Member} from './company.js'
import {cruiseFerry} from './ferry.js'
import {createTimeline,isGateOpen,lerp,type BeatState,type GateContext,type SetPieceGate,type Timeline} from './choreography.js'
import {angle,clamp,smooth} from '../../core/route.js'
import {briskSpeed,runSpeed} from '../../core/stride.js'
import type {Dress,Spot} from '../people/index.js'
import type {Shine,Tint} from './lamps.js'
import type {Matrix4} from 'three'

export type SetPieceId=
  |'wrong-queue'
  |'wedding-queue'
  |'nihti-lift'
  |'sauna-break'
  |'sauna-raft'
  |'kayak-convoy'
  |'lucia-procession'
  |'tuska-sunscreen'
  |'harbour-umbrella'
  |'vappu-picnic'
  |'katajanokka-ferry'
  |'icebreaker-quay'
  |'pannier-cyclist'
  |'training-sprint'
  |'student-overalls'
  |'carpet-wash'
  |'sofa-measure'
  |'march-sun'
  |'outdoor-concert'
  |'market-stalls'
  |'helsinki-cup'
  |'brass-parade'
  |'harbour-crane'
  |'ice-rink'

export interface SetPieceSite {
  readonly id:SetPieceId
  readonly name:string
  readonly location:string
  readonly x:number
  readonly y:number
  readonly z:number
  readonly yaw:number
  readonly radius:number
  readonly water?:boolean
  /** Metres either side of the centre kept navigable along the hull in winter. */
  readonly winterPassage?:number
  readonly voice?:string
  /** Light after dark from the scene's own lamps, from 0 to 1. */
  readonly lamps?:number
  readonly gate:SetPieceGate
  readonly timeline:Timeline
}

/** Ground for people on foot. Roads, tracks and platforms are not. */
export const landKinds:ReadonlySet<string>=new Set(['granite','setts','ground','gravel','meadow','pavement','asphalt pavement','sand','quay'])

export const setPieceSites:readonly SetPieceSite[]=[
  {
    id:'wrong-queue',
    name:'The wrong queue',
    location:'Kamppi / Simonkatu',
    x:-658,y:16.43,z:93,yaw:1.18,radius:96,voice:'wrong-queue',
    gate:{fromHour:8,toHour:22},
    timeline:createTimeline([
      {phase:'kneel',duration:4},
      {phase:'queue',duration:5},
      {phase:'depart',duration:3},
      {phase:'confuse',duration:4}
    ])
  },
  {
    id:'wedding-queue',
    name:'Senate Square wedding photo queue',
    location:'Senaatintori',
    x:338,y:6.21,z:68,yaw:0,radius:96,voice:'wedding-queue',
    gate:{seasons:['spring','summer','autumn'],fromHour:9,toHour:20},
    timeline:createTimeline([
      {phase:'pose',duration:4},
      {phase:'flash',duration:2},
      {phase:'swap',duration:4},
      {phase:'wait',duration:3}
    ])
  },
  {
    id:'nihti-lift',
    name:'Nihti construction lift',
    location:'Nihti',
    x:1529,y:3.66,z:-943,yaw:3.14,radius:96,
    gate:{fromHour:7,toHour:19},
    timeline:createTimeline([
      {phase:'ascend',duration:4},
      {phase:'work',duration:5},
      {phase:'pan',duration:3},
      {phase:'descend',duration:4}
    ])
  },
  {
    id:'sauna-break',
    name:'Cooling off on the pavement',
    location:'Kallio',
    x:551.186,y:18.156,z:-1920.650,yaw:.17145,radius:58,lamps:.76,
    gate:{fromHour:12,toHour:23},
    timeline:createTimeline([{phase:'tell',duration:8},{phase:'return',duration:5},{phase:'arrive',duration:5},{phase:'reply',duration:8}])
  },
  {
    id:'sauna-raft',
    name:'Bay sauna raft',
    location:'Kruunuvuorenselkä',
    x:1280,y:0.2,z:-890,yaw:-0.65,radius:120,water:true,voice:'sauna-raft',
    gate:{seasons:['spring','summer','autumn'],fromHour:8,toHour:22},
    timeline:createTimeline([
      {phase:'cruise',duration:6},
      {phase:'stoke',duration:4},
      {phase:'drift',duration:5},
      {phase:'turn',duration:5}
    ])
  },
  {
    id:'kayak-convoy',
    name:'Merihaansilta kayak convoy',
    location:'Merihaka',
    x:1120,y:0.2,z:-1020,yaw:-0.42,radius:120,water:true,
    gate:{seasons:['spring','summer','autumn'],fromHour:7,toHour:21},
    timeline:createTimeline([
      {phase:'glide',duration:5},
      {phase:'stroke',duration:4},
      {phase:'thread',duration:5},
      {phase:'regroup',duration:4}
    ])
  },
  {
    id:'lucia-procession',
    name:'Lucia procession',
    location:'Senaatintori',
    x:328,y:6.65,z:62,yaw:5.11,radius:96,lamps:0.35,
    gate:{seasons:['winter'],fromHour:16,toHour:8},
    timeline:createTimeline([
      {phase:'approach',duration:5},
      {phase:'process',duration:6},
      {phase:'pause',duration:3},
      {phase:'recede',duration:4}
    ])
  },
  {
    id:'tuska-sunscreen',
    name:'Tuska sunscreen duo',
    location:'Suvilahti / Sörnäinen',
    x:1719,y:3.93,z:-1874,yaw:1.18,radius:96,voice:'tuska-sunscreen',
    gate:{seasons:['summer'],fromHour:10,toHour:21},
    timeline:createTimeline([
      {phase:'apply-left',duration:4},
      {phase:'handover',duration:2.5},
      {phase:'apply-right',duration:4},
      {phase:'admire',duration:2.5}
    ])
  },
  {
    id:'harbour-umbrella',
    name:'Harbour wind umbrella struggle',
    location:'Kauppatori',
    x:342,y:2.07,z:268,yaw:1.57,radius:96,voice:'harbour-umbrella',
    gate:{weather:['rain'],minWind:.7,fromHour:6,toHour:23},
    timeline:createTimeline([
      {phase:'stride',duration:3},
      {phase:'gust',duration:2.5},
      {phase:'invert',duration:4},
      {phase:'recover',duration:3.5}
    ])
  },
  {
    id:'vappu-picnic',
    name:'Vappu Kaivopuisto picnic exodus',
    location:'Kaivopuisto',
    x:454,y:11,z:1153,yaw:1.18,radius:96,voice:'vappu-picnic',
    gate:{seasons:['spring'],fromHour:9,toHour:22},
    timeline:createTimeline([
      {phase:'gather',duration:4},
      {phase:'parade',duration:5},
      {phase:'toast',duration:3},
      {phase:'stroll',duration:4}
    ])
  },
  {
    id:'katajanokka-ferry',
    name:'Baltic ferry looming at Katajanokka',
    location:'Katajanokka',
    x:1450,y:0.2,z:710,yaw:1.96,radius:700,water:true,winterPassage:80,
    gate:{fromHour:6,toHour:23},
    timeline:createTimeline([
      {phase:'approach',duration:16},
      {phase:'loom',duration:13},
      {phase:'glide',duration:12},
      {phase:'clear',duration:18}
    ])
  },
  {
    id:'icebreaker-quay',
    name:'Harbour icebreaker channel',
    location:'Kauppatori / Katajanokka',
    x:450,y:0.2,z:400,yaw:0,radius:160,water:true,winterPassage:25,
    gate:{seasons:['winter'],fromHour:7,toHour:21},
    timeline:createTimeline([
      {phase:'break',duration:6},
      {phase:'push',duration:5},
      {phase:'steady',duration:5},
      {phase:'reset',duration:4}
    ])
  },
  {
    id:'pannier-cyclist',
    name:'Yellow-pannier commuter racing the tram',
    location:'Mannerheimintie',
    x:-453,y:6.86,z:-91,yaw:0.39,radius:96,
    gate:{seasons:['spring','summer','autumn'],fromHour:7,toHour:21},
    timeline:createTimeline([
      {phase:'sprint',duration:4},
      {phase:'brake',duration:2.5},
      {phase:'wait',duration:3},
      {phase:'launch',duration:3.5}
    ])
  },
  {
    id:'training-sprint',
    name:'Missed-tram deliberate training run',
    location:'Rautatientori',
    x:-42,y:2.08,z:-144,yaw:0,radius:96,voice:'training-sprint',
    gate:{fromHour:7,toHour:22},
    timeline:createTimeline([
      {phase:'dash',duration:3},
      {phase:'miss',duration:2.5},
      {phase:'watch',duration:2.5},
      {phase:'jog',duration:5}
    ])
  },
  {
    id:'student-overalls',
    name:'Student overalls moving block',
    location:'Kauppatori',
    x:295,y:2.94,z:251,yaw:3.53,radius:96,
    gate:{seasons:['spring','autumn'],fromHour:10,toHour:22},
    timeline:createTimeline([
      {phase:'march',duration:5},
      {phase:'cheer',duration:3},
      {phase:'turn',duration:3},
      {phase:'stroll',duration:4}
    ])
  },
  {
    id:'carpet-wash',
    name:'Waterfront rag-rug carpet wash',
    location:'Hakaniemenranta',
    x:510,y:1.92,z:-903,yaw:3.14,radius:96,
    gate:{seasons:['summer'],fromHour:8,toHour:20},
    timeline:createTimeline([
      {phase:'scrub',duration:7},
      {phase:'wring',duration:2},
      {phase:'hang',duration:6},
      {phase:'breeze',duration:5}
    ])
  },
  {
    id:'sofa-measure',
    name:'Student doorway sofa measure',
    location:'Kallio / Karhupuisto',
    x:360,y:21.56,z:-1549,yaw:5.89,radius:96,voice:'sofa-measure',
    gate:{fromHour:8,toHour:21},
    timeline:createTimeline([
      {phase:'measure',duration:4},
      {phase:'compare',duration:3.5},
      {phase:'tilt',duration:3.5},
      {phase:'shrug',duration:3}
    ])
  },
  {
    id:'march-sun',
    name:'First sunny March day face-turn',
    location:'Esplanadi',
    x:213,y:3.27,z:218,yaw:3.14,radius:96,
    gate:{seasons:['spring'],fromHour:10,toHour:16},
    timeline:createTimeline([
      {phase:'arrive',duration:3},
      {phase:'tilt-up',duration:4},
      {phase:'bask',duration:5},
      {phase:'blink',duration:3}
    ])
  },
  {
    id:'outdoor-concert',
    name:'Kaisaniemi Park outdoor concert stage',
    location:'Kaisaniemi / Helsingin yliopisto',
    x:160,y:3.05,z:-478,yaw:1.18,radius:140,lamps:0.4,voice:'outdoor-concert',
    gate:{seasons:['summer','autumn'],fromHour:14,toHour:23},
    timeline:createTimeline([
      {phase:'soundcheck',duration:4},
      {phase:'verse',duration:6},
      {phase:'encore',duration:5},
      {phase:'bow',duration:3}
    ])
  },
  {
    id:'market-stalls',
    name:'Hakaniemi open-air market tents',
    location:'Hakaniementori',
    x:274,y:2.71,z:-1024,yaw:4.71,radius:120,lamps:0.2,voice:'market-stalls',
    gate:{seasons:['spring','summer','autumn'],fromHour:7,toHour:16},
    timeline:createTimeline([
      {phase:'browse',duration:5},
      {phase:'wave',duration:3.5},
      {phase:'weigh',duration:4},
      {phase:'handover',duration:3.5}
    ])
  },
  {
    id:'helsinki-cup',
    name:'Helsinki Cup youth football warm-up',
    location:'Eläintarha',
    x:-954,y:11.66,z:-2528,yaw:2.75,radius:120,
    gate:{seasons:['summer'],fromHour:8,toHour:20},
    timeline:createTimeline([
      {phase:'pass',duration:4.5},
      {phase:'huddle',duration:3.5},
      {phase:'count',duration:4},
      {phase:'cheer',duration:3}
    ])
  },
  {
    id:'brass-parade',
    name:'Marching brass band',
    location:'Aleksanterinkatu',
    x:67,y:2.07,z:111,yaw:4.71,radius:110,lamps:.35,
    gate:{seasons:['spring','summer','autumn'],fromHour:11,toHour:19},
    timeline:createTimeline([
      {phase:'march-in',duration:5},
      {phase:'fanfare',duration:4},
      {phase:'sway',duration:4},
      {phase:'march-out',duration:5}
    ])
  },
  {
    id:'harbour-crane',
    name:'Jätkäsaari slewing tower crane',
    location:'Jätkäsaari / Länsiterminaali',
    x:-1342,y:3.46,z:1083,yaw:1.57,radius:180,
    gate:{fromHour:7,toHour:20},
    timeline:createTimeline([
      {phase:'hoist',duration:5},
      {phase:'slew-left',duration:6},
      {phase:'lower',duration:4},
      {phase:'slew-right',duration:6}
    ])
  },
  {
    id:'ice-rink',
    name:'Rautatientori Jääpuisto winter skating rink',
    location:'Rautatientori',
    x:-57,y:1.83,z:-50,yaw:1.96,radius:120,lamps:0.4,
    gate:{seasons:['winter'],fromHour:10,toHour:22},
    timeline:createTimeline([
      {phase:'glide',duration:6},
      {phase:'spin',duration:4},
      {phase:'figure-eight',duration:6},
      {phase:'coast',duration:4}
    ])
  }
] as const

export type ClearanceCheck=(p:Pick<Anchor,'x'|'y'|'z'>,radius:number)=>boolean

const white=0xffffff,ink=0x202838,black=0x1b1c20,gold=0xffc45a
const warm:Tint=[1,.86,.66],rose:Tint=[1,.4,.55],sky:Tint=[.4,.75,1]
const coatColors=[0x2c4e6e,0x8f3d48,0x3a6e5c,0xd6963a,0x493d6e]
const kayakColors=[0xe84235,0xf7c52b,0x1eb3a8,0xf27824]

export function createSetPieces(part:Part,people:Pick<Company,'draw'>,pieces=setPieceSites,shine?:Shine){
  const phone=part(4,({box})=>{
    box(ink,0,0,0,.065,.12,.012)
    box(0x88e6ff,0,0,-.007,.055,.1,.004)
  })

  // Wedding props: veil, bouquet, tripod camera, flash burst
  const veil=part(2,({loft})=>{
    // Open towards the face.
    loft(0xfffdf8,[[-.34,.17,.03,.17],[-.1,.135,.03,.135],[.1,.118,.025,.115],[.2,.1,.03,.07],[.235,.03,.02,.03]],12)
  })
  const bouquet=part(2,({ball,rod})=>{
    rod(0x3a7a42,new V(0,-.14,0),new V(0,.02,0),.022)
    ball(0xf26d85,0,.07,0,.11,.09,.11)
    ball(0xffd25a,.06,.09,.04,.06,.06,.06)
    ball(0xffffff,-.05,.09,-.03,.06,.06,.06)
  })
  const tripod=part(1,({rod,box})=>{
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3
      rod(ink,new V(0,1.25,0),new V(.35*Math.cos(a),0,.35*Math.sin(a)),.018)
    }
    box(ink,0,1.32,0,.18,.13,.14)
    rod(0x465266,new V(0,1.32,-.07),new V(0,1.32,-.21),.048,.055)
  })
  const flash=part(2,({ball})=>ball(0xfffbe0,0,0,0,.38,.38,.38),'lamp')

  // Nihti construction scissor lift
  const liftBase=part(1,({box,ball})=>{
    box(0xe6a817,0,.34,0,1.65,.34,2.4)
    box(0x2d333b,0,.53,0,1.5,.06,2.2)
    for(const sx of sides)for(const sz of sides)
      ball(ink,sx*.78,.2,sz*.88,.14,.2,.2)
  })
  const strut=part(8,({box})=>box(0x3a4352,0,0,0,.075,1.0,.075))
  const liftDeck=part(1,({box,rod})=>{
    box(0xd99b16,0,0,0,1.58,.12,2.28)
    for(const sx of sides)for(const sz of sides)
      rod(0xe6a817,new V(sx*.75,.06,sz*1.1),new V(sx*.75,1.12,sz*1.1),.03)
    for(const h of [.58,1.1]){
      for(const sx of sides)box(0xe6a817,sx*.75,h,0,.045,.045,2.24)
      for(const sz of sides)box(0xe6a817,0,h,sz*1.1,1.54,.045,.045)
    }
  })
  const beacon=part(1,({ball})=>ball(0xffa41b,0,0,0,.11,.14,.11),'lamp')
  // Bay sauna raft
  const saunaHull=part(1,({box,rod})=>{
    // Pontoon logs + timber deck
    for(const sx of sides)rod(0x3a3f47,new V(sx*1.55,.15,-2.6),new V(sx*1.55,.15,2.6),.26)
    box(0x9e7144,0,.42,0,3.5,.14,5.1)
    // Wooden sauna cabin
    box(0x7c502c,0,1.45,-.45,2.6,1.95,2.7)
    // Pitched roof
    box(0x3b444f,-.72,2.62,-.45,1.65,.12,3.05,0,0,.32)
    box(0x3b444f,.72,2.62,-.45,1.65,.12,3.05,0,0,-.32)
    // Chimney stove pipe
    rod(0x282d33,new V(.75,2.6,-.75),new V(.75,3.75,-.75),.095)
    // Front deck benches
    for(const sx of sides)box(0xb58654,sx*1.1,.82,1.55,.55,.08,1.45)
    // Draped towels
    box(0x2fa8cc,-1.35,1.08,1.35,.08,.48,.42)
    box(0xe3564c,1.35,1.08,1.65,.08,.48,.42)
  })
  const saunaGlow=part(1,({box})=>box(0xffc766,0,1.45,.92,.95,.65,.05),'lamp')
  const porch=part(1,({box,loft,rod,ball})=>{
    const cedar=0x9e5931
    box(0x48291f,0,1.56,1.224,6.3,3.12,.082)
    for(let i=0;i<42;i++)box(i%2?0x603728:0x703f2c,-3.075+i*.15,1.56,1.19,.15,3.12,.1)
    box(ink,0,1.21,1.12,1.32,2.42,.13)
    for(const x of [-2.84,-1.23])box(ink,x,.22,.68,.09,.44,.49)
    for(let j=0;j<4;j++)box(cedar,-2.04,.45,.47+j*.13,2.03,.07,.121)
    for(let j=0;j<3;j++){
      const x=1.28+j*.68
      rod(ink,new V(x,1.81,1.14),new V(x,1.87,.98),.025)
      box([0x96afa4,0xf6e0cb,0xe29d76][j],x,1.37,1.025,.42,.89,.075)
      box(white,x,1.02,.98,.42,.07,.026)
    }
    loft(cedar,[[0,.16,.16],[.27,.2,.2],[.29,.21,.21]],12,2.78,0,.47)
    rod(ink,new V(2.78,.27,.47),new V(3,.72,.48),.019)
    ball(ink,3,.72,.48,.07,.05,.07)
  })
  const saunaDoor=part(1,({box})=>{
    for(let i=0;i<9;i++)box(i%2?0x9c5e33:0x8e532b,.064+i*.125,1.15,0,.122,2.3,.09)
    box(0xe4c085,.98,1.06,-.085,.06,.36,.1)
  })
  const saunaSign=part(1,({box,rod})=>{
    box(0xffcc79,0,1.15,1.04,1.16,2.3,.02)
    const letters=[[[1,0],[0,0],[0,1],[1,1],[1,2],[0,2]],[[0,2],[.5,0],[1,2],[.75,1],[.25,1]],
      [[0,0],[0,2],[1,2],[1,0]],[[0,2],[0,0],[1,2],[1,0]]]
    for(const [j,glyph] of [0,1,2,3,1].entries()){
      const path=letters[glyph].map(([x,y])=>new V((2-j)*.38+(.5-x)*.24,2.96-y*.2,1.045))
      for(let i=1;i<path.length;i++)rod(0xff3020,path[i-1],path[i],.023)
    }
  },'lamp')
  const smokePuff=part(8,({ball})=>ball(0xe8eef5,0,0,0,.22,.22,.22))

  // Merihaansilta kayaks + paddles
  const kayakHull=part(4,({loft,box,ball})=>{
    // Made standing up and laid on the water, bow first.
    loft(white,[[-2.3,.02,.02,.1],[-1.9,.12,.07,.05],[-1,.27,.14],[0,.31,.16],[1,.26,.14],[1.9,.11,.07,.05],[2.3,.02,.02,.1]],12,0,.12,0,-Math.PI/2)
    ball(ink,0,.25,-.2,.25,.17,.56)
    box(0x39404a,0,.36,.36,.36,.22,.05,-.2)
  })
  const paddle=part(4,({rod,box})=>{
    rod(0x2e3540,new V(-.95,0,0),new V(.95,0,0),.022)
    box(0xffe14d,-.98,0,0,.34,.14,.02)
    box(0xffe14d,.98,0,0,.34,.14,.02)
  })

  // Lucia procession: candles in hand and a crown of candles
  const candle=part(6,({rod})=>rod(0xfaf6eb,new V(0,-.05,0),new V(0,.24,0),.013))
  const flame=part(6,({ball})=>ball(0xffd35c,0,.275,0,.018,.042,.018),'lamp')
  const wreath=part(1,({ball,rod})=>{
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7
      ball(i%2?0x2e6e3e:0x3b7f49,.112*Math.cos(a),.19,.01+.122*Math.sin(a),.032,.018,.02,0,-a)
    }
    for(let i=0;i<6;i++){
      const a=(i+.5)*Math.PI/3,x=.108*Math.cos(a),z=.01+.118*Math.sin(a)
      rod(0xfaf6eb,new V(x,.195,z),new V(x,.285,z),.009)
    }
  })
  const crown=part(1,({ball})=>{
    for(let i=0;i<6;i++){
      const a=(i+.5)*Math.PI/3
      ball(0xffd86b,.108*Math.cos(a),.308,.01+.118*Math.sin(a),.011,.026,.011)
    }
  },'lamp')

  // Tuska sunscreen bottle
  const bottle=part(1,({box})=>{
    box(0xffd426,0,0,0,.075,.17,.045)
    box(0xffffff,0,.1,0,.04,.04,.04)
  })

  // Harbour umbrella (normal + inverted)
  const umbrellaNormal=part(1,({rod,loft})=>{
    rod(ink,new V(0,0,0),new V(0,.88,0),.016)
    loft(0x255b8a,[[.62,.58,.58],[.78,.42,.42],[.88,.06,.06]])
  })
  const umbrellaInverted=part(1,({rod,loft})=>{
    rod(ink,new V(0,0,0),new V(0,.88,0),.016)
    loft(0x255b8a,[[.72,.08,.08],[.88,.46,.46],[1.05,.62,.62]])
  })

  // Wave 2 props: Baltic ferry, icebreaker, bicycle with yellow panniers, rag rugs & rack, orange sofa
  const ferry=cruiseFerry(part)
  const icebreakerHull=part(1,({box,rod})=>{
    box(0x23282e,0,1.4,0,6.4,2.8,19.5)
    box(0xe8b41c,0,4.2,-1.5,5.4,3.0,9.5)
    box(0xf2f4f7,0,6.4,-2.2,4.4,1.6,5.2)
    rod(0x23282e,new V(0,7.2,-2.2),new V(0,9.4,-2.2),.14)
  })
  const iceChunk=part(8,({box})=>box(0xe6f0f5,0,0,0,1.25,.18,1.15))
  const panniers=part(1,({box})=>{
    for(const sx of sides)box(0xf5c418,sx*.17,.58,.6,.13,.33,.34)
  })
  const dryingRack=part(1,({rod,box,ball,loft})=>{
    const oak=0x9b7750,steel=0x9aaab0
    for(const x of [-3.34,0,3.34])rod(oak,new V(x,0,-1.23),new V(x,1.72,-1.23),.046)
    rod(oak,new V(-3.42,1.64,-1.23),new V(3.42,1.64,-1.23),.054)
    for(let i=0;i<30;i++){
      const edge=Math.min(i,29-i)
      const colour=edge===0?0x94826d:edge===1?0x826e59:edge===2?0x71604e:i%2?0x645546:0x594f42
      box(colour,0,.014,-1.41+i*.126,6.83,.026,.121)
    }
    for(const s of sides){
      const x=2.41*s
      for(let i=0;i<8;i++)box(oak,x+(i-3.5)*.123,.76,.93,.119,.09,2.52)
      for(const end of sides)for(const leg of sides)box(oak,x+.39*leg,.38,.93+1.09*end,.085,.76,.085)
      const tap=x+s*.48
      rod(steel,new V(tap,0,.58),new V(tap,1.21,.58),.024)
      rod(steel,new V(tap,1.21,.58),new V(x,1.21,.58),.021)
      rod(steel,new V(x,1.21,.58),new V(x,1.1,.58),.024)
      rod(0xb7d2e0,new V(x,1.1,.58),new V(x,.84,.58),.008)
      loft(0x398693,[[0,.127,.127],[.29,.17,.17],[.31,.184,.184]],12,s*1.83,.03,1.82)
      loft(0xe4b436,[[0,.058,.058],[.18,.06,.06],[.22,.025,.025]],9,tap,.81,1.54)
      box(0xe8ecdb,tap,1.045,1.54,.06,.04,.06)
      for(let i=0;i<29;i++)ball(0xeaf0e8,x+.28*Math.sin(i*7),.863,.93+.69*Math.cos(i*4),.042,.028,.039)
    }
  })
  const brush=part(2,({box})=>{
    box(0xc5813f,0,0,0,.2,.08,.105)
    box(0xf7eed3,0,-.05,0,.19,.042,.098)
  })
  const rugs=[[0x273b58,0xf5eddb,0xae373b],[0x437466,0xf5d290,0x513e38],[0xe3b453,0x9e4234,0xf8e6c6],
    [0x526fa0,0xe3e1ce,0x68334f],[0xac3d3c,0xede4c9,0x264160],[0x3c7581,0xf3e3c2,0xd78f32]]
    .map((colours,n)=>part(1,({box})=>{
      const length=1.17+n%3*.143
      for(let i=0;i<20;i++){
        const colour=colours[(i%5===0?2:i%3===0?1:i+n)%3]
        box(colour,0,-(i+.5)*length/20,0,.84,length/20+.001,.036)
      }
      for(let j=0;j<16;j++)box(0xe9e0ca,(j-7.5)*.052,-length-.036,0,.023,.081,.017)
    }))
  const roll=part(2,({rod})=>rod(white,new V(-.42,0,0),new V(.42,0,0),.142,.142,12))
  const drip=part(16,({ball})=>ball(0x9fcddd,0,0,0,.009,.038,.009))
  const orangeSofa=part(1,({box})=>{
    box(0xd96624,0,.38,0,2.35,.42,.92)
    box(0xc9581b,0,.78,.36,2.35,.58,.24)
    for(const sx of sides)box(0xc9581b,sx*1.08,.62,0,.22,.46,.92)
  })
  // Wave 3 large-event props: concert stage, market tents, soccer ball, brass horns, tower crane, ice rink
  const stageFrame=part(1,({box,rod})=>{
    // Deck, steel towers and roof, with somebody's living room on it: pleated curtains, a lake in a
    // gold frame and a rug
    box(0x4a4038,0,.55,0,9.2,1.1,5.2)
    box(0xd9cdb2,0,3.1,-2.45,9.0,4.2,.18)
    for(let i=0;i<15;i++)box(i%2?0xe6dcc6:0xcabc9e,(i-7)*.6,3.1,-2.34,.3,4.16,.06)
    box(0xb8893a,0,4.25,-2.28,1.9,1.2,.06)
    box(0xbfd9e4,0,4.45,-2.24,1.7,.6,.04)
    box(0x35563f,0,4.2,-2.23,1.7,.14,.04)
    box(0x4f88a6,0,3.94,-2.24,1.7,.38,.04)
    box(0x9c4a3c,0,1.115,.2,6.4,.03,2)
    box(0xe0c896,0,1.12,.2,6,.03,1.6)
    rod(0x6b4a2f,new V(-3.5,1.1,-1.6),new V(-3.5,2.75,-1.6),.03)
    rod(0x6b4a2f,new V(-3.5,1.1,-1.6),new V(-3.5,1.15,-1.6),.2)
    for(const sx of [-4.4,4.4])for(const sz of [-2.4,2.4])
      rod(0x9ba3ad,new V(sx,1.1,sz),new V(sx,5.4,sz),.12)
    box(0x2b313b,0,5.55,0,9.6,.35,5.6)
    // Speaker stacks flanking the stage
    for(const sx of [-4.9,4.9])box(0x1b1e24,sx,2.2,1.6,1.1,2.6,1.1)
  })
  const stageLamp=part(6,({ball})=>ball(white,0,0,0,.24,.24,.24),'lamp')
  const stageSpot=part(1,({ball,loft})=>{
    for(const sx of [-2.4,0,2.4])ball(0xfff1d6,sx,5.24,2.7,.17,.13,.17)
    // The standard lamp, and a string of bulbs along the curtain rail
    loft(0xff9a3d,[[-.2,.3,.3],[.2,.17,.17]],12,-3.5,2.9,-1.6)
    for(let i=0;i<13;i++)ball(0xffdc9a,(i-6)*.66,5.02-.1*(i%2),-2.2,.055,.07,.055)
  },'lamp')
  const marketTent=part(3,({box,rod})=>{
    for(const sx of [-1.45,1.45])for(const sz of [-1.2,1.2])
      rod(0x8a9299,new V(sx,0,sz),new V(sx,2.25,sz),.035)
    // Classic Helsinki orange-and-white market awning + wooden counter + strawberry crates
    box(0xeb641e,0,2.52,0,3.2,.42,2.7)
    box(0xf7f4ec,0,2.34,1.34,3.2,.18,.08)
    box(0x9e7144,0,.44,.88,2.85,.88,.72)
    for(const cx of [-.85,0,.85]){
      box(0xc49562,cx,.96,.88,.64,.16,.44)
      box(0xd92b3a,cx,1.06,.88,.54,.08,.36)
    }
  })
  const soccerBall=part(1,({ball})=>ball(0xf7f7f2,0,.14,0,.14,.14,.14))
  const brassHorn=part(5,({rod,ball,loft})=>{
    // From the lips forward: mouthpiece, valves and bell.
    rod(0xf2c230,new V(0,0,0),new V(0,0,-.36),.011,.014)
    for(let i=0;i<3;i++)rod(0xffda59,new V(0,-.055,-.17-i*.032),new V(0,.045,-.17-i*.032),.011)
    rod(0xf2c230,new V(0,-.055,-.1),new V(0,-.055,-.3),.01)
    loft(0xffda59,[[0,.013,.013],[.06,.026,.026],[.1,.05,.05],[.12,.075,.075]],16,0,0,-.36,-Math.PI/2)
    ball(0xb98f1c,0,0,-.475,.06,.06,.006)
  })
  const guitar=part(2,({ball,box})=>{
    // The neck points to the left hand.
    ball(0x8f2a2a,.1,0,0,.15,.13,.035)
    ball(0x8f2a2a,-.06,.005,0,.11,.1,.035)
    box(0xf0e6d2,.05,0,-.035,.15,.07,.006)
    box(0x3b2618,-.4,.02,-.02,.6,.045,.026)
    box(0x1b1c20,-.73,.03,-.02,.13,.075,.026)
  })
  const micStand=part(1,({rod,ball})=>{
    rod(0x2a2d33,new V(0,.01,0),new V(0,1.5,0),.012)
    rod(0x2a2d33,new V(0,0,0),new V(0,.02,0),.15,.15,16)
    ball(0x55595f,0,1.54,.01,.03,.042,.03,.5)
  })
  const craneMast=part(1,({box,rod})=>{
    box(0x7a7e82,0,.6,0,2.6,1.2,2.6)
    for(const sx of [-.65,.65])for(const sz of [-.65,.65])
      rod(0xebad14,new V(sx,1.2,sz),new V(sx,14.2,sz),.08)
    for(let h=2.4;h<14;h+=2.4)box(0xebad14,0,h,0,1.4,.12,1.4)
  })
  const craneJib=part(1,({box})=>{
    box(0xebad14,0,.45,3.5,1.1,.9,17.5)
    box(0x525961,0,.35,-4.6,1.6,1.1,2.2)
    box(0x283645,0.85,-.25,1.1,.95,1.15,1.3)
  })
  const craneLoad=part(1,({box,rod})=>{
    rod(0x2a3038,new V(0,0,0),new V(0,-3.2,0),.03)
    box(0xc95224,0,-3.35,0,4.6,.34,.42)
  })
  const craneBeacon=part(1,({ball})=>ball(0xff2e24,0,0,0,.16,.16,.16),'lamp')
  const rinkBoards=part(1,({box,rod})=>{
    // White ice sheet + perimeter dasher boards + 4 warm corner light poles
    box(0xdcebf5,0,.04,0,11.6,.08,7.6)
    for(const sz of [-3.9,3.9])box(0xf4f6f8,0,.55,sz,12.0,1.02,.18)
    for(const sx of [-5.9,5.9])box(0xf4f6f8,sx,.55,0,.18,1.02,7.8)
    for(const sx of [-5.8,5.8])for(const sz of [-3.8,3.8])
      rod(0x3a434d,new V(sx,0,sz),new V(sx,4.4,sz),.06)
  })
  const rinkLamp=part(4,({ball})=>ball(0xffe7a3,0,0,0,.22,.14,.22),'lamp')
  const tapeMeasure=part(1,({box})=>box(0xf5cb24,0,0,0,1.4,.04,.04))
  // Picnic basket, helium balloons
  const basket=part(1,({box,rod})=>{
    box(0xc9924b,0,-.18,0,.38,.26,.26)
    rod(0x8c5e2b,new V(-.16,-.05,0),new V(.16,-.05,0),.018)
  })
  const balloon=part(4,({rod,ball})=>{
    rod(0xd0d4dc,new V(0,0,0),new V(0,.95,0),.008)
    ball(white,0,1.16,0,.19,.24,.19)
  })

  interface Place {base:Matrix4;yaw:number;scene:string;lamps:number;clock:number;sample(clock:number):BeatState}
  type Way=(beat:BeatState,clock:number)=>readonly [x:number,z:number]
  interface Pose extends Partial<Omit<Member,'id'|'x'|'z'|'dress'>> {
    /** Metres in the frame of the scene. A way gives the place at any moment, and with it the steps. */
    at:readonly [number,number]|Way
    dress?:Dress
    left?:Spot;right?:Spot
    /** Slides rather than walks. */
    skates?:boolean
  }
  /** One person of a scene. Returns their own frame in metres, for things that go with them. */
  function person(place:Place,n:number,{at,y:up=0,yaw:turn=0,left,right,skates,...rest}:Pose){
    const {clock,base,sample}=place,id=castId(place.scene,n)
    const go=typeof at==='function'?at:undefined,[x,z]=go?go(sample(clock),clock):at as readonly [number,number]
    let heading=turn,footing:Member['footing']
    if(go){
      // The speed of now, not across the start of the next round.
      const [a,b]=go(sample(clock-.05),clock-.05),dx=x-a,dz=z-b,far=Math.hypot(dx,dz),speed=far<.4?far/.05:0
      const effort=Math.min(1,speed/1.15)
      heading+=skates?0:angle(turn,Math.atan2(-dx,-dz))*smooth(effort*1.8-.25)
      if(speed>.02){
        const height=rest.stage==='child'?.75:rest.tall??tallness(id)
        const along=-x*Math.sin(heading)-z*Math.cos(heading)
        footing=skates?{phase:clock*2.4+n,effort:.5}:
          {phase:along*4.48/height+n,effort,run:clamp((speed-briskSpeed)/(runSpeed-briskSpeed),0,1)}
      }
    }
    const e=base.elements,member:Member={
      ...(rest.stage==='child'?{}:{tall:tallness(id)}),lamps:place.lamps,...rest,id,
      x:e[0]*x+e[4]*up+e[8]*z+e[12],y:e[1]*x+e[5]*up+e[9]*z+e[13],z:e[2]*x+e[6]*up+e[10]*z+e[14],
      yaw:place.yaw+heading,
      ...(footing?{footing,pose:'walk' as const,speed:1}:{}),
      ...(left||right?{hands:{...(left?{left}:{}),...(right?{right}:{})}}:{})
    }
    people.draw(member,clock,rest.pose==='cycle'?-z:0)
    return standing(member)
  }

  return function updateSetPieces(
    eye:Pick<Anchor,'x'|'y'|'z'>,
    ground:Pick<Ground,'surface'>,
    ctx:GateContext & {stories?:import('../stories.js').Stories;steam?:(x:number,y:number,z:number,dx:number,dz:number,door:boolean)=>void},
    clock:number,
    blocked:ClearanceCheck,
    onSpeak?:(speaker:{x:number;y:number;z:number;role:string;visible:boolean})=>void
  ):boolean{
    let anyVisible=false
    for(const site of pieces){
      if(!isGateOpen(site.gate,ctx))continue
      const dx=eye.x-site.x,dz=eye.z-site.z
      if(Math.abs(eye.y-site.y)>28||dx*dx+dz*dz>site.radius*site.radius)continue

      let groundY=site.y
      if(!site.water){
        const hit=ground.surface(site.x,site.z,site.y)
        if(hit.blocked||!landKinds.has(hit.kind)||!Number.isFinite(hit.y)||Math.abs(hit.y-site.y)>1.2)continue
        groundY=hit.y
      }
      if(blocked({x:site.x,y:groundY,z:site.z},1.1))continue

      if(ctx.stories&&!ctx.stories.show(site.id,site))continue
      const {sample}=site.timeline,beat=sample(clock)
      const base=transform(null,site.x,groundY,site.z,0,site.yaw)
      const place:Place={base,yaw:site.yaw,scene:site.id,lamps:site.lamps??0,clock,sample}
      anyVisible=true
      if(site.voice)onSpeak?.({x:site.x,y:groundY,z:site.z,role:site.voice,visible:true})

      switch(site.id){
        case 'wrong-queue':{
          // Someone kneels to tie a shoelace and three people queue up behind. When the
          // leader walks away, the others look around for what they were waiting for.
          const kneel=beat.phase==='kneel'?beat.eased:beat.phase==='queue'?1:beat.phase==='depart'?1-smooth(beat.progress*3):0
          if(beat.phase!=='confuse')person(place,0,{
            at:b=>[0,b.phase==='depart'?-3.4*smooth((b.progress-.25)/.75):0],
            rise:-.47*kneel,bow:.72*kneel,reach:smooth(kneel*1.4-.2),
            ...(kneel>.1?{look:[0,-.35*kneel],left:[.05,.17,-.2],right:[.13,.17,-.2]}:{})
          })
          for(let i=0;i<3;i++){
            const queueing=beat.phase==='queue',lost=beat.phase==='confuse',busy=queueing&&i!==1
            const me=person(place,i+1,{
              at:b=>{
                const slot=1.05+i*.95,away=b.phase==='confuse'?b.eased:0
                return [(i%2?1:-1)*.85*away,(b.phase==='kneel'?slot+1.9*(1-smooth(b.progress*1.35-i*.17)):slot)+1.1*away]
              },
              yaw:lost?(i%2?-.5:.5)*beat.eased:0,
              ...(busy?{right:[.08,1.17,-.27],look:[.05,-.4]}:
                lost?{look:[.85*Math.sin(beat.elapsed*2.6+i*1.9),.08]}:queueing?{look:[(i%2?-.4:.4)*smooth(beat.elapsed*2),-.05]}:{})
            })
            if(busy)phone(me,white,.075,1.205,-.275,2.25)
          }
          break
        }
        case 'wedding-queue':{
          // One couple poses for the photographer. The next couple waits with a bouquet.
          const line:Way=b=>[b.phase==='swap'?1.9*b.eased:b.phase==='wait'?1.9:0,-.8]
          const bride={kind:'gown',top:0xfaf7f2,bottom:0xfaf7f2,second:0xe9dfd0} as const,groom={kind:'formal',top:0x23262e,bottom:0x23262e} as const
          const veiled={wears:'nothing',worn:(head:Matrix4,size:number)=>veil(head,0xfffdf8,0,0,0,0,0,0,size,size,size)} as const
          const held=beat.phase!=='swap',beam=beat.phase==='pose'||beat.phase==='flash'
          person(place,0,{at:(b,t)=>[line(b,t)[0]-.36,-.8],yaw:Math.PI-.18,dress:bride,...veiled,...(held?{left:[-.35,.86,-.08]}:{}),
            ...(beam?{look:[.06*Math.sin(clock),.04]}:{})})
          person(place,1,{at:(b,t)=>[line(b,t)[0]+.36,-.8],yaw:Math.PI+.18,dress:groom,...(held?{right:[.35,.86,-.08]}:{}),
            ...(beam?{look:[.05,.02]}:{})})
          tripod(base,white,0,0,1.55)
          person(place,2,{at:[0,2.04],bow:.14,left:[-.11,1.33,-.42],right:[.11,1.33,-.42],look:[0,.03]})
          if(beat.phase==='flash'&&beat.progress<.45){
            const pulse=.45*Math.sin(beat.progress/.45*Math.PI)
            flash(base,0xfffbe0,0,1.46,1.42,0,0,0,pulse,pulse,pulse)
          }
          const next:Way=b=>{
            const u=b.phase==='swap'?b.eased:b.phase==='wait'?1:0
            return [lerp(-2.7,-.36,u),lerp(.6,-.8,u)]
          }
          const waiting=person(place,3,{at:next,yaw:Math.PI-.18,dress:bride,...veiled,left:[-.03,1.02,-.27],right:[.03,1.05,-.27]})
          bouquet(waiting,white,0,1.12,-.29)
          person(place,4,{at:(b,t)=>{const [x,z]=next(b,t);return [x+.76,z]},yaw:Math.PI+.18,dress:{...groom,top:0x2f3b52,bottom:0x2f3b52}})
          break
        }
        case 'nihti-lift':{
          // Articulated scissor lift elevating & panning safely clear of tram catenary
          const liftH=beat.phase==='ascend'?lerp(1.2,4.1,beat.eased):
            beat.phase==='work'||beat.phase==='pan'?4.1:
            lerp(4.1,1.2,beat.eased)
          const panYaw=beat.phase==='pan'?Math.sin(beat.eased*Math.PI)*.42:0
          liftBase(base)
          // X-scissor struts
          const span=liftH-.55
          const angle=Math.atan2(.85,Math.max(.35,span))
          for(const sx of sides){
            strut(base,0x3a4352,sx*.62,.55+span/2,0,angle,0,0,1,Math.hypot(.85,span),1)
            strut(base,0x3a4352,sx*.62,.55+span/2,0,-angle,0,0,1,Math.hypot(.85,span),1)
          }
          const deck=transform(base,0,liftH,0,0,panYaw)
          liftDeck(deck)
          // Pulsing amber safety beacon
          const glow=.75+.45*Math.sin(clock*8)
          beacon(deck,0xffa41b,.72,1.22,1.05,0,0,0,glow,glow,glow)
          // Two workers at the rails, one on each side
          const work=beat.phase==='work'
          for(const [i,wz] of [-.45,.45].entries()){
            const side=i?-1:1,c=Math.cos(panYaw),q=Math.sin(panYaw),lx=side*.22
            person(place,i,{at:[lx*c+wz*q,wz*c-lx*q],y:liftH+.06,yaw:panYaw-side*Math.PI/2,
              wears:'hardhat',dress:{kind:'work',top:i?0xe8772a:0xd9dc35,bottom:0x2b3340,cap:i?0xf4f4ee:0xffd22b},bow:.08,
              left:[-.2,1.1,-.5],right:work?[.2,1.42+.1*Math.sin(clock*4+i),-.46]:[.2,1.1,-.5],
              look:[work?.12*Math.sin(clock*2+i):.4*Math.sin(clock*.7+i*2),work?.15:-.05]})
          }
          break
        }
        case 'sauna-break':{
          porch(base)
          saunaSign(base)
          const moving=beat.phase==='return'||beat.phase==='arrive'
          const opening=moving?Math.min(1,beat.elapsed*2,(5-beat.elapsed)*2):0
          if(opening>.25&&ctx.steam){
            const e=base.elements,x=.51*Math.sin(clock*4)
            ctx.steam(site.x+e[0]*x+e[8]*.49,groundY+2.23,site.z+e[2]*x+e[10]*.49,
              -e[8]*2.6+x,-e[10]*2.6,true)
          }
          saunaDoor(base,white,-.57,0,.98,0,.18+opening*.98)
          for(const n of [0,1])person(place,n,{at:[-2.56+n,.71],yaw:-.43+n*.62,pose:'sit',seat:.46,
            stage:n?'old':undefined,robe:!n,towel:!!n,look:[n?.52:-.6,.04*Math.sin(clock*2+n)]})
          for(const n of [0,1]){
            const local=(b:BeatState)=>b.phase==='return'?smooth((b.elapsed-n*1.9)/2.5):
              b.phase==='arrive'?1-smooth((b.elapsed-n*1.9)/2.5):0
            const t=local(beat)
            if(t>.97)continue
            const nod=beat.phase==='tell'?Math.max(0,1-Math.abs(beat.elapsed-7)*2):0
            const guest=person(place,n+2+(beat.phase==='arrive'||beat.phase==='reply'?2:0),{
              at:b=>[(n?2.16:1.04)*(1-local(b)),.94*local(b)],yaw:n?1.18:-1.04,
              robe:!!n,towel:!n,fade:Math.min(1,(1-t)*6),look:[.22*Math.sin(clock*2),-.4*nod],
              ...(!moving&&n?{right:[.31,1.22+.1*Math.sin(clock*5),-.37] as Spot}:{})})
            if(beat.phase==='arrive'||beat.phase==='reply'&&beat.elapsed<2){
              const e=guest.elements
              ctx.steam?.(e[12]+.21*Math.sin(clock*3+n),e[13]+1.36,e[14]-.2,.11,-.16,false)
            }
          }
          if(beat.phase==='tell')person(place,6,{at:b=>[-3.4+6.8*b.progress,-.64],yaw:-Math.PI/2,
            fade:Math.min(1,beat.elapsed*2,(8-beat.elapsed)*2),look:[0,0]})
          break
        }
        case 'sauna-raft':{
          // Floating sauna raft cruising across bay with rising chimney smoke & swimmers
          const cruiseX=beat.phase==='cruise'?lerp(-6,6,beat.eased):
            beat.phase==='stoke'?6:
            beat.phase==='drift'?lerp(6,2,beat.eased):
            lerp(2,-6,beat.eased)
          const bob=Math.sin(clock*1.8)*.12
          const roll=Math.sin(clock*1.3)*.035
          const raft=transform(base,cruiseX,bob,0,roll,0,roll*.6)
          saunaHull(raft)
          saunaGlow(raft)
          // Rising chimney steam/smoke puffs
          const puffCount=beat.phase==='stoke'?8:5
          for(let i=0;i<puffCount;i++){
            const f=(clock*.35+i/puffCount)%1
            const s=.55+f*1.3
            smokePuff(raft,0xe8eef5,.75+f*.65,3.85+f*2.2,-.75+Math.sin(clock+i)*.18,0,0,0,s,s,s)
          }
          // Two people in bathrobes on the benches, and two more in the water
          for(const side of sides)person(place,side<0?0:1,{at:[cruiseX+side*1.1,1.5],y:bob+.49,yaw:side*Math.PI/2,pose:'sit',seat:.37,robe:true,
            look:[.35*Math.sin(clock*.5+side),.05]})
          for(const [i,ox] of [-2.4,2.5].entries())person(place,i+2,{at:[cruiseX+ox,1.4+i*.6],y:bob-1.42+.05*Math.sin(clock*2.6+i*2.1),
            yaw:ox<0?-Math.PI/2:Math.PI/2,wears:'nothing',dress:{kind:'kit'},look:[.4*Math.sin(clock*.8+i),.12]})
          break
        }
        case 'kayak-convoy':{
          // 4 brightly coloured kayaks with synchronized paddling strokes
          const travel=beat.phase==='glide'?lerp(-9,-1,beat.eased):
            beat.phase==='stroke'?lerp(-1,5,beat.eased):
            beat.phase==='thread'?lerp(5,11,beat.eased):
            lerp(11,-9,beat.eased)
          const strokeRate=beat.phase==='stroke'||beat.phase==='thread'?5.2:2.6
          for(let i=0;i<4;i++){
            const kx=travel-i*5.2
            const kz=(i%2?1:-1)*(beat.phase==='thread'?lerp(1.45,.8,smooth(Math.min(beat.progress,1-beat.progress)*4)):1.45)+Math.sin(clock*1.2+i)*.25
            const kBob=Math.sin(clock*2.2+i*.9)*.04-.1
            // Bow towards where the convoy goes. The legs are under the deck.
            const heading=beat.phase==='regroup'?Math.PI/2:-Math.PI/2
            const kBase=transform(base,kx,kBob,kz,0,heading)
            kayakHull(kBase,kayakColors[i])
            const dip=Math.sin(clock*strokeRate+i*.35),blade=transform(null,0,.72+.05*Math.abs(dip),-.42,0,dip*.42,-dip*.5)
            const palm=(x:number):Spot=>{const v=new V(x,0,.01).applyMatrix4(blade);return [v.x,v.y+.33,v.z]}
            person(place,i,{at:[kx,kz],y:kBob-.33,yaw:heading,pose:'sit',seat:.43,wears:'helmet',
              dress:{kind:'vest',top:coatColors[i],cap:kayakColors[(i+1)%4]},left:palm(-.36),right:palm(.36),bow:.12,look:[.12*dip,.05]})
            paddle(blade.premultiply(kBase))
          }
          break
        }
        case 'lucia-procession':{
          // Candlelit winter procession walking in formation + spectators turning to watch
          const way=(b:BeatState)=>b.phase==='approach'?lerp(8,2,b.progress):
            b.phase==='process'?lerp(2,-4,b.progress):
            b.phase==='pause'?-4:
            lerp(-4,-10,b.eased)
          for(let i=0;i<5;i++){
            const flicker=1+.12*Math.sin(clock*11+i*2)
            const me=person(place,i,{
              at:b=>[i===0?0:i%2?-.48:.48,way(b)+i*1.15],
              dress:{kind:'gown',top:0xf7f5ef,bottom:0xf7f5ef,second:0xc92a35},left:[-.025,1.08,-.28],right:[.025,1.1,-.28],
              look:[0,.02],singing:.006+.01*Math.max(0,Math.sin(clock*3.1)),
              ...(i===0?{wears:'nothing' as const,worn:(head:Matrix4,size:number)=>{
                wreath(head,white,0,0,0,0,0,0,size,size,size)
                crown(head,0xffd86b,0,0,0,0,0,0,size,size,size)
              }}:{})
            })
            candle(me,white,0,1.12,-.29)
            flame(me,0xffd35c,0,1.12,-.29,0,0,0,1,flicker,1)
          }
          // Spectators along the kerb turn with the procession
          const passing=way(beat)
          for(const [i,sx] of [-2.4,2.4].entries()){
            const toward=Math.atan2(sx,-1-passing),body=sx>0?Math.PI/2:-Math.PI/2
            person(place,i+5,{at:[sx,-1],yaw:body+.5*angle(body,toward),look:[clamp(.5*angle(body,toward),-.8,.8),0]})
          }
          break
        }
        case 'tuska-sunscreen':{
          // Two festival-goers in black and pale face paint take turns with the sunscreen
          const paint={kind:'kit',top:black,bottom:black,paint:0xe9e5de} as const
          const swap=beat.phase==='handover'?beat.eased:beat.phase==='apply-right'?1:beat.phase==='admire'?1-beat.eased:0
          const dab:Spot=[-.03+.03*Math.sin(clock*7.5),1.5+.035*Math.cos(clock*7.5),-.55],hold:Spot=[.2,1.12,-.3],give:Spot=[.1,1.15,-.36]
          for(const n of [0,1]){
            const side=n?1:-1,busy=n?beat.phase==='apply-right':beat.phase==='apply-left',passing=beat.phase==='handover'
            const me=person(place,n,{at:[side*.36,0],yaw:side*Math.PI/2,tall:n?.99:1.01,dress:paint,
              ...(busy?{left:dab,right:hold,look:[0,.02]}:passing?{right:give,look:[-.05,-.25]}:
                beat.phase==='admire'?{look:[.5*Math.sin(beat.elapsed*2.2+n*3),.12]}:{look:[0,.22]})})
            if(n===(swap>.5?1:0)&&beat.phase!=='admire')bottle(me,white,passing?.1:.2,passing?1.2:1.17,passing?-.38:-.32,.2)
          }
          break
        }
        case 'harbour-umbrella':{
          // A commuter meets the harbour wind. The umbrella flips inside out and recovers.
          const gust=beat.phase==='gust'?beat.eased:beat.phase==='invert'?1:beat.phase==='recover'?1-beat.eased:0
          const shake=.05*gust*Math.sin(clock*9),flipped=beat.phase==='invert'
          const hold:Spot=[.13+shake,1.3+.06*gust,-.24-.1*gust]
          const me=person(place,0,{at:[0,0],bow:.22*gust,dress:{top:0x2b5a8a},right:hold,...(gust>.3?{left:[.05+shake,1.18+.06*gust,-.24-.1*gust]}:{}),
            look:[.1*Math.sin(clock*2),flipped?.4:-.1*gust]})
          const uBase=transform(me,hold[0],hold[1]-.1,hold[2],-.12-.34*gust,0,Math.sin(clock*8)*.12*(flipped?1:.15))
          if(flipped)umbrellaInverted(uBase)
          else umbrellaNormal(uBase)
          break
        }
        case 'vappu-picnic':{
          // Students in their white caps with a picnic basket and balloons
          const walk=(b:BeatState)=>b.phase==='gather'?0:
            b.phase==='parade'?-3.2*b.eased:
            b.phase==='toast'?-3.2:
            lerp(-3.2,-6,b.eased)
          const cheer=beat.phase==='toast'?smooth(Math.min(beat.progress,1-beat.progress)*5):0
          const colors=[0xff8eb4,0x7ce0ff,0xffe066]
          for(let i=0;i<3;i++){
            const up:Spot=[.24,1.86+.05*Math.sin(clock*6+i),-.18],carry:Spot=[.27,.79,-.03]
            const me=person(place,i,{
              at:b=>[(i-1)*.92,walk(b)+(i===1?-.35:.15)],wears:'cap',
              ...(i===0?{right:carry}:cheer>.02?{right:up,reach:i===1?1:cheer}:{}),
              ...(i===1?{left:[-.22,1.13,-.2] as Spot}:{}),
              ...(cheer>.4?{look:[(1-i)*.35,.12] as const}:{})
            })
            if(i===0)basket(me,white,.28,.86,-.03)
            if(i===1)for(let b=0;b<3;b++){
              const sway=Math.sin(clock*2.5+b*1.7)*.1
              balloon(me,colors[b],-.22,1.13,-.2,sway,0,sway+(b-1)*-.26)
            }
          }
          break
        }
        case 'katajanokka-ferry':{
          // Slowly back and forth with the thrusters. At the end of a round it is where it began.
          const travel=beat.phase==='approach'?lerp(-6,-1,beat.eased):
            beat.phase==='loom'?lerp(-1,3,beat.eased):
            beat.phase==='glide'?lerp(3,0,beat.eased):
            lerp(0,-6,beat.eased)
          ferry(transform(base,0,.05*Math.sin(clock*.5),travel,.002*Math.sin(clock*.4),0,.004*Math.sin(clock*.6)),clock,ctx.hour<8||ctx.hour>=17)
          break
        }
        case 'icebreaker-quay':{
          const surge=beat.phase==='break'?lerp(-10,-3,beat.eased):
            beat.phase==='push'?lerp(-3,4,beat.eased):
            beat.phase==='steady'?lerp(4,10,beat.eased):
            lerp(10,-10,beat.eased)
          const pitch=beat.phase==='break'||beat.phase==='push'?Math.sin(clock*3.2)*.03:0
          const ibBase=transform(base,0,.05,surge,pitch,0,0)
          icebreakerHull(ibBase,white,0,0,0)
          for(let i=0;i<8;i++){
            const side=i%2?1:-1
            const spread=3.6+(i>>1)*1.1+Math.sin(clock*2+i)*.35
            iceChunk(base,0xe6f0f5,side*spread,.05,surge+6-i*2.4,0,i*.7,0)
          }
          break
        }
        case 'pannier-cyclist':{
          const z=beat.phase==='sprint'?lerp(7,1.2,beat.eased):
            beat.phase==='brake'?lerp(1.2,-.2,beat.eased):
            beat.phase==='wait'?-.2:
            lerp(-.2,-8,beat.eased)
          const me=person(place,0,{at:[0,z],pose:'cycle',dress:{top:0x2b5876,cap:0xf5c418},
            ...(beat.phase==='wait'?{look:[.7*Math.sin(beat.elapsed*2.1),.3]}:{})})
          panniers(me)
          break
        }
        case 'training-sprint':{
          // Runs for the tram, misses it, catches their breath and jogs on
          const spent=beat.phase==='miss'?smooth(beat.progress*2):beat.phase==='watch'?1-smooth((beat.progress-.7)/.3):0
          person(place,0,{
            at:b=>[0,b.phase==='dash'?lerp(5.5,.2,b.progress):b.phase==='jog'?lerp(.2,-5.5,b.progress):.2],
            dress:{kind:'kit',top:0x8f3d48,bottom:0x22262e},
            ...(spent>.05?{bow:.62*spent+.03*Math.sin(clock*5),reach:spent,look:[0,.5*spent],left:[-.12,.58,-.2],right:[.12,.58,-.2]}:{})
          })
          break
        }
        case 'student-overalls':{
          const overallColors=[0xd93b3b,0x2e8b57,0xf2c929,0x2a6fb8,0x8b4da8,0xe87424]
          const cheer=beat.phase==='cheer'?smooth(Math.min(beat.progress,1-beat.progress)*5):0
          for(let i=0;i<6;i++){
            const col=i%3,row=Math.floor(i/3),wave=.07*Math.sin(clock*6.5+i)
            person(place,i,{
              at:b=>[(col-1)*.84,(b.phase==='march'?lerp(4.5,0,b.eased):b.phase==='stroll'?-4.5*b.eased:0)+row*.95],
              yaw:beat.phase==='turn'?Math.sin(beat.eased*Math.PI)*(col-1)*-.6:0,
              wears:'cap',dress:{kind:'overall',top:overallColors[i],bottom:overallColors[i]},
              ...(cheer>.02?{reach:cheer,right:[.36+wave,1.91,-.12] as Spot,...(i%2?{left:[-.36+wave,1.9,-.12] as Spot}:{}),look:[0,.18*cheer] as const,singing:.012*cheer}:{})
            })
          }
          break
        }
        case 'carpet-wash':{
          dryingRack(base)
          const hang=(n:number,x:number)=>{
            const sway=.053*Math.sin(clock*2.2+n)
            for(const side of sides)rugs[n](base,white,x,1.69,-1.23+side*.058,sway,0,0,1,side<0?.93:1,1)
            for(let j=0;j<2;j++){
              const f=(clock*1.56+n*.42+j*.34)%1
              drip(base,white,x+(j-.5)*.57,(.44-n%3*.143)*(1-f),-1.18)
            }
          }
          for(const [i,x] of [-2.84,-1.87,-.91,1.53].entries())hang(i,x)
          for(const n of [0,1]){
            const s=n?1:-1,wash=beat.phase==='scrub',waiting=beat.phase==='breeze'
            const carry=(b:BeatState)=>b.phase==='hang'?smooth(b.progress*2.4):b.phase==='breeze'?1:0
            const yieldGap=(b:BeatState)=>n?(b.phase==='hang'?smooth((b.progress-.49)*2.25):b.phase==='breeze'?1:0):0
            const along=(b:BeatState)=>s*1.59*(1-carry(b))+(.45+n*.81)*carry(b)+1.55*yieldGap(b)
            const x=along(beat),z=.94-1.47*carry(beat)
            const stroke=.41*Math.sin(clock*4.8+n)
            const smoothDown=waiting&&n?.32*Math.sin(beat.elapsed*3):0
            const lifted=beat.phase==='hang'?smooth((beat.progress-(n?.84:.35))*7):waiting?1:0
            const height=wash?.94:1.04+lifted*.58+smoothDown
            person(place,n,{at:b=>[along(b),.94-1.47*carry(b)],yaw:wash?-s*Math.PI/2:0,
              bow:wash?.49:waiting?.11:0,dress:{kind:'kit',top:n?0xd6963a:0x3a6e5c,bottom:n?0x354968:0x673e41},
              left:[-.24,height,-.52],right:[wash?stroke:.24,height,wash?-.66:-.52],
              look:[beat.phase==='hang'?-s*.75:0,wash?-.52:lifted*.17]})
            if(wash){
              for(const side of sides)rugs[4+n](base,white,s*2.41,.822,1.02,side*Math.PI/2,0,0,1,.76,1)
              brush(base,white,s*2.25,.931,.94+s*stroke)
            }else if(lifted<.95)roll(base,n?0x3c7581:0xac3d3c,x,height,z-.49)
            else hang(4+n,n?2.81:.45)
          }
          break
        }
        case 'sofa-measure':{
          // Will it fit in the tram? They measure, compare, tilt and give up.
          const tilt=beat.phase==='tilt'?Math.sin(beat.eased*Math.PI)*.3:0,lift=beat.phase==='tilt'?smooth(Math.min(beat.progress,1-beat.progress)*6):0
          orangeSofa(base,white,0,tilt*1.1,-1.15,0,0,tilt)
          const measuring=beat.phase==='measure'||beat.phase==='compare',shrug=beat.phase==='shrug'?smooth(Math.min(beat.progress,1-beat.progress)*5):0
          for(const n of [0,1]){
            const side=n?1:-1,y=tilt*1.1+.27+side*.8*Math.sin(tilt)
            person(place,n,{at:[side*.8,-.3],yaw:0,dress:{top:n?0x493d6e:0x2c4e6e},
              ...(measuring?{[n?'right':'left']:[side*.02,1.03,-.3],look:beat.phase==='compare'?[side*.75,.02]:[side*.25,-.4]}:
                lift>.02?{bow:.62*lift,rise:-.2*lift,reach:lift,left:[-.16,y,-.36],right:[.16,y,-.36],look:[0,.15*lift]}:
                {reach:shrug,left:[-.36,1.08,-.24],right:[.36,1.08,-.24],look:[side*.7*shrug,.05]})})
          }
          if(measuring)tapeMeasure(base,0xf5cb24,0,1.05,-.6,0,0,0,1.18,1,1)
          break
        }
        case 'march-sun':{
          // The first sun of the year. Everybody stops, faces it and closes the day.
          const tilt=beat.phase==='arrive'?0:beat.phase==='tilt-up'?beat.eased:beat.phase==='bask'?1:1-beat.eased
          for(let i=0;i<4;i++)person(place,i,{at:[(i-1.5)*.92,.12*(i%2)],yaw:.12*(1.5-i),dress:{top:coatColors[i]},bow:-.05*tilt,
            look:[(1-tilt)*.4*Math.sin(clock*.7+i*2),.05+.42*tilt]})
          break
        }
        case 'outdoor-concert':{
          stageFrame(base,white,0,0,0)
          stageSpot(base,white,0,0,0)
          // From the front edge of the roof onto faces, and from above onto the curtains
          for(const sx of [-2.4,0,2.4])shine?.(base,sx,5.24,2.7,9,24,warm)
          for(const sx of [-2.6,2.6])shine?.(base,sx,5.1,-1.1,6,11,(sx<0)===(beat.phase==='encore')?sky:rose)
          const lampColors=[0xff4f8b,0x4fd2ff,0xffd84f,0x8b6bff,0x4fff9f,0xff7a3d]
          const pulse=beat.phase==='encore'?8:beat.phase==='verse'?4.5:1.8
          for(let i=0;i<6;i++){
            const glow=Math.sin(clock*pulse+i*1.1)>-.2
            if(glow)stageLamp(base,lampColors[i],-3.5+i*1.4,5.2,2.1)
          }
          // The band faces the audience: two guitars and a singer
          const playing=beat.phase!=='bow',bend=playing?0:.6*Math.sin(beat.progress*Math.PI)
          for(let i=0;i<3;i++){
            const jump=beat.phase==='encore'&&i!==1?Math.abs(Math.sin(clock*6+i))*.12:0,strum=.07*Math.sin(clock*11+i)
            const me=person(place,i,{at:[(i-1)*2.1,.2],y:1.13+jump,yaw:Math.PI,lamps:.8,
              // Matching suits, bought for a cousin's wedding
              dress:{kind:'formal',top:0x1f7280,bottom:0x1f7280},bow:bend,
              look:[i===1?.25*Math.sin(clock*.8):.2*Math.sin(clock+i),i===1?.06:-.16],
              ...(i===1?{tall:1,...(playing?{left:[-.03,1.42,-.3] as Spot,right:[.05,1.36,-.29] as Spot,singing:beat.phase==='soundcheck'?0:.02*Math.max(0,Math.sin(clock*4.6))}:{})}:
                {left:[-.5,1.12,-.24] as Spot,right:[.1,.98+strum,-.27] as Spot})})
            if(i===1)micStand(me,white,0,0,-.3)
            else guitar(me,white,.08,1,-.2,0,0,-.14)
          }
          // The audience sways and lifts its hands
          for(let i=0;i<10;i++){
            const row=Math.floor(i/5),col=i%5,loud=beat.phase==='encore',up=loud?i%4!==3:beat.phase==='verse'?i%3===0:false
            const sway=Math.sin(clock*(loud?5.5:2.2)+i*.7),high=1.84+.08*Math.sin(clock*5.5+i)
            person(place,i+3,{
              at:[(col-2)*1.2+(row?.5:0),4.4+row*1.35],y:loud?.06*Math.abs(Math.sin(clock*5.5+i)):0,lean:.04*sway,
              look:[.08*sway,.2],...(up?{right:[.33+.06*sway,high,-.2] as Spot,...(i%2?{left:[-.33+.06*sway,high-.03,-.2] as Spot}:{})}:{})
            })
          }
          break
        }
        case 'market-stalls':{
          for(let i=0;i<3;i++){
            const tx=(i-1)*3.65,hi=beat.phase==='wave'
            marketTent(base,white,tx,0,0)
            // Behind the counter, towards the customers
            person(place,i,{at:[tx,.12],yaw:Math.PI,dress:{top:0xeb641e,cap:0xf7f4ec},
              ...(hi?{right:[.34+.08*Math.sin(clock*7+i),1.78,-.16] as Spot,look:[0,.05] as const}:
                beat.phase==='browse'?{look:[.4*Math.sin(clock*.8+i),0] as const}:
                {left:[-.16,1.1,-.42] as Spot,right:[.16,1.12+(beat.phase==='weigh'?.06*Math.sin(clock*4+i):0),-.42] as Spot,look:[0,-.25] as const})})
          }
          for(let i=0;i<4;i++){
            const near=beat.phase==='handover'?smooth(Math.min(beat.progress,1-beat.progress)*5):0
            const home=[-4,-3.2,.1,3.7][i]
            person(place,i+3,{
              at:(b,t)=>[home+(b.phase==='browse'?.45*Math.sin(b.progress*Math.PI*2)*(i%2?1:-1):0),1.95+(i%2)*.12],
              reach:near,...(near>.02?{right:[.12,1.12,-.42] as Spot}:{}),look:[.2*Math.sin(clock*.9+i),beat.phase==='wave'?.05:-.28]
            })
          }
          break
        }
        case 'helsinki-cup':{
          // Junior football: a few passes, then the coach counts everybody into a huddle
          const kits=[0x1f6fd4,0xd93838],passing=beat.phase==='pass',cheering=beat.phase==='cheer'
          const ball=passing?beat.progress*6:0,from=Math.floor(ball)%6,hop=ball%1,spot=(i:number)=>[Math.cos(i*Math.PI/3)*2.7,Math.sin(i*Math.PI/3)*1.9]
          const [ax,az]=spot(from),[bx,bz]=spot((from+1)%6)
          const ballX=passing?lerp(ax,bx,hop):2.7,ballZ=passing?lerp(az,bz,hop):.35
          soccerBall(base,white,ballX,.12*Math.sin(hop*Math.PI),ballZ)
          person(place,6,{at:[0,-2.5],yaw:Math.PI,dress:{top:ink,cap:ink},look:[beat.phase==='count'?.7*Math.sin(clock*2.2):.2*Math.sin(clock),-.18],
            ...(beat.phase==='count'?{right:[.16,1.3+.05*Math.sin(clock*7),-.5] as Spot}:cheering?{right:[.36,1.9,-.12] as Spot,left:[-.36,1.9,-.12] as Spot}:{})})
          for(let i=0;i<6;i++){
            const size=.72,ang=i*Math.PI/3
            const way=(b:BeatState)=>{
              const close=b.phase==='huddle'?smooth(b.progress*1.4):b.phase==='count'?1:b.phase==='cheer'?1-smooth((b.progress-.45)/.55):0,r=lerp(3.2,1.55,close)
              return [Math.cos(ang)*r,Math.sin(ang)*r*.75-.25*close] as const
            }
            const [px,pz]=way(beat),face=passing?Math.atan2(px-ballX,pz-ballZ):Math.atan2(px,pz+2.5)
            const up=cheering?smooth(Math.min(beat.progress*4,(1-beat.progress)*2.2)):0
            person(place,i,{at:way,yaw:face,stage:'child',dress:{kind:'kit',top:kits[i%2],bottom:i%2?0xf2f0ea:0x20242c},look:[0,passing?-.2:.22],
              ...(up>.02?{reach:up,left:[-.34*size,1.93*size,-.1] as Spot,right:[.34*size,1.93*size,-.1] as Spot}:{})})
          }
          break
        }
        case 'brass-parade':{
          const blow=beat.phase==='fanfare'?.16:0
          for(let i=0;i<5;i++){
            const col=i===0?0:(i%2?-.85:.85),row=i===0?0:Math.ceil(i/2)*1.2
            const me=person(place,i,{
              at:b=>[col,(b.phase==='march-in'?lerp(6.5,0,b.progress):b.phase==='march-out'?lerp(0,-6.5,b.progress):0)+row],
              yaw:beat.phase==='sway'?.16*Math.sin(beat.progress*Math.PI*4):0,tall:1,look:[0,blow],
              dress:{kind:'overall',top:0x1b355e,bottom:0x1b355e,cap:0xf2f0ea},
              left:[-.03,1.545+blow*.9,-.36],right:[.045,1.56+blow*.8,-.3]
            })
            brassHorn(me,white,0,1.605+blow*.12,-.135,blow*1.1,0,0)
          }
          break
        }
        case 'harbour-crane':{
          craneMast(base,white,0,0,0)
          const slew=beat.phase==='hoist'?-.45:
            beat.phase==='slew-left'?lerp(-.45,.85,beat.eased):
            beat.phase==='lower'?.85:
            lerp(.85,-.45,beat.eased)
          const trolleyZ=beat.phase==='hoist'||beat.phase==='lower'?8.5:9.8
          const dropY=beat.phase==='hoist'?lerp(-3.5,0,beat.eased):
            beat.phase==='lower'?lerp(0,-3.5,beat.eased):0
          const jibBase=transform(base,0,14.2,0,0,slew,0)
          craneJib(jibBase,white,0,0,0)
          craneLoad(jibBase,white,0,dropY,trolleyZ,0,Math.sin(clock*1.5)*.08,0)
          if(Math.sin(clock*4)>0)craneBeacon(jibBase,0xff2e24,0,1.25,12.1)
          // One guides the load by hand signals, the other watches it
          for(const [i,sx] of [-2.4,2.4].entries())person(place,i,{at:[sx,2.4],yaw:Math.atan2(sx,2.4)*.5+(i?.3:-.3),wears:'hardhat',
            dress:{kind:'work',top:i?0xe8772a:0xd9dc35,bottom:0x2b3340,cap:i?0xf4f4ee:0xffd22b},look:[.2*Math.sin(clock*.6+i),.38],
            ...(i?{}:{right:[.42,1.62+.12*Math.sin(clock*3),-.1] as Spot})})
          break
        }
        case 'ice-rink':{
          rinkBoards(base,white,0,0,0)
          for(const sx of [-5.8,5.8])for(const sz of [-3.8,3.8]){
            rinkLamp(base,0xffe7a3,sx,4.45,sz)
            shine?.(base,sx*.93,4.4,sz*.9,10,18,warm)
          }
          const eight=(b:BeatState)=>b.phase==='figure-eight'?smooth(Math.min(b.progress,1-b.progress)*5):0
          for(let i=0;i<6;i++){
            const path:Way=(b,t)=>{
              const a=t*.55+i*(Math.PI/3+.09),w=eight(b)
              return [4.2*Math.sin(a),2.6*lerp(Math.cos(a),Math.sin(a*2)*.85,w)]
            }
            const [x,z]=path(beat,clock),[px,pz]=path(sample(clock-.04),clock-.04),spin=beat.phase==='spin'&&i%3===0
            // Whole turns, so that a spin ends the way it began.
            person(place,i,{at:spin?[x,z]:path,y:.09,yaw:Math.atan2(px-x,pz-z)+(spin?beat.eased*Math.PI*8:0),skates:true,bow:spin?0:.16,
              dress:{top:coatColors[i%coatColors.length]},...(i%3===1?{stage:'child' as const}:{}),
              ...(spin?{left:[.04,1.2,-.2] as Spot,right:[-.04,1.2,-.2] as Spot}:{})})
          }
          break
        }
      }
    }
    return anyVisible
  }
}

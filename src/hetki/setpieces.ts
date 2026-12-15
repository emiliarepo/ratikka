import {transform,sides,V,type Part} from '../life/kit.js'
import type {Ground} from '../core/spatial.js'
import type {Anchor} from './figures.js'
import {createTimeline,isGateOpen,lerp,type GateContext,type SetPieceGate,type Timeline} from './choreography.js'

export type SetPieceId=
  |'wrong-queue'
  |'wedding-queue'
  |'nihti-lift'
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
  readonly gate:SetPieceGate
  readonly timeline:Timeline
}

const landKinds=new Set(['granite','setts','ground','gravel','meadow','pavement'])

export const setPieceSites:readonly SetPieceSite[]=[
  {
    id:'wrong-queue',
    name:'The wrong queue',
    location:'Kamppi / Simonkatu',
    x:-698,y:12.2,z:-26,yaw:1.42,radius:96,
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
    x:245,y:4.2,z:-165,yaw:0.15,radius:96,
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
    x:1546,y:3.65,z:-926,yaw:-3.08,radius:96,
    gate:{fromHour:7,toHour:19},
    timeline:createTimeline([
      {phase:'ascend',duration:4},
      {phase:'work',duration:5},
      {phase:'pan',duration:3},
      {phase:'descend',duration:4}
    ])
  },
  {
    id:'sauna-raft',
    name:'Bay sauna raft',
    location:'Kruunuvuorenselkä',
    x:1280,y:0,z:-890,yaw:-0.65,radius:120,water:true,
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
    x:1120,y:0,z:-1020,yaw:-0.42,radius:120,water:true,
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
    location:'Aleksanterinkatu',
    x:-182,y:4.5,z:118,yaw:1.57,radius:96,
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
    x:1715,y:3.1,z:-1580,yaw:-1.18,radius:96,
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
    x:362,y:1.85,z:256,yaw:-1.46,radius:96,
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
    x:395,y:2.8,z:1180,yaw:0.45,radius:96,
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
    x:1140,y:0,z:310,yaw:1.45,radius:180,water:true,
    gate:{fromHour:6,toHour:23},
    timeline:createTimeline([
      {phase:'approach',duration:8},
      {phase:'loom',duration:7},
      {phase:'glide',duration:8},
      {phase:'clear',duration:5}
    ])
  },
  {
    id:'icebreaker-quay',
    name:'Harbour icebreaker channel',
    location:'Kauppatori / Katajanokka',
    x:780,y:0,z:420,yaw:-0.55,radius:160,water:true,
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
    x:-440,y:10.4,z:-360,yaw:-0.28,radius:96,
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
    x:-232,y:5.2,z:-98,yaw:1.52,radius:96,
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
    location:'Kauppatori / Esplanadi',
    x:290,y:2.4,z:195,yaw:-1.42,radius:96,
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
    location:'Siltavuorenranta',
    x:580,y:1.6,z:-640,yaw:0.22,radius:96,
    gate:{seasons:['summer'],fromHour:8,toHour:20},
    timeline:createTimeline([
      {phase:'scrub',duration:4},
      {phase:'wring',duration:3},
      {phase:'hang',duration:4},
      {phase:'breeze',duration:4}
    ])
  },
  {
    id:'sofa-measure',
    name:'Student doorway sofa measure',
    location:'Kallio / Karhupuisto',
    x:420,y:14.2,z:-1360,yaw:-0.75,radius:96,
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
    x:145,y:3.2,z:225,yaw:0.08,radius:96,
    gate:{seasons:['spring'],fromHour:10,toHour:16},
    timeline:createTimeline([
      {phase:'arrive',duration:3},
      {phase:'tilt-up',duration:4},
      {phase:'bask',duration:5},
      {phase:'blink',duration:3}
    ])
  }
] as const

export type ClearanceCheck=(p:Pick<Anchor,'x'|'y'|'z'>,radius:number)=>boolean

const white=0xffffff,ink=0x202838,gold=0xffc45a,skinTone=0xe9ad85,paleSkin=0xf2efe9
const coatColors=[0x2c4e6e,0x8f3d48,0x3a6e5c,0xd6963a,0x493d6e]
const kayakColors=[0xe84235,0xf7c52b,0x1eb3a8,0xf27824]

export function createSetPieces(part:Part){
  // Shared articulated figure parts for multi-beat choreography
  const torso=part(48,({loft})=>{
    loft(white,[[0,.19,.15],[.25,.17,.14],[.48,.21,.15],[.58,.12,.1]])
  })
  const leg=part(96,({rod,ball})=>{
    rod(0x2d3a52,new V(0,0,0),new V(0,-.76,0),.08,.068)
    ball(ink,0,-.77,-.03,.085,.05,.13)
  })
  const arm=part(96,({rod,ball})=>{
    rod(white,new V(0,0,0),new V(0,-.52,0),.062,.05)
    ball(skinTone,0,-.54,0,.048,.055,.048)
  })
  const headMesh=part(48,({ball})=>{
    ball(white,0,.11,0,.105,.13,.108)
  })
  const phone=part(4,({box})=>{
    box(ink,0,0,0,.065,.12,.012)
    box(0x88e6ff,0,0,-.007,.055,.1,.004)
  })

  // Wedding props: bridal gown skirt, veil, bouquet, tripod camera, flash burst
  const gown=part(2,({loft})=>{
    loft(0xfaf7f2,[[0,.44,.42],[.35,.32,.3],[.72,.21,.17],[.84,.18,.15]])
  })
  const veil=part(2,({box})=>{
    box(0xfffdf8,0,-.14,.11,.24,.42,.06,.18)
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
  const hardhat=part(2,({ball,box})=>{
    ball(0xffd22b,0,.18,0,.135,.085,.145)
    box(0xffd22b,0,.15,-.11,.18,.02,.09)
  })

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
  const smokePuff=part(8,({ball})=>ball(0xe8eef5,0,0,0,.22,.22,.22))

  // Merihaansilta kayaks + paddles
  const kayakHull=part(4,({loft,box})=>{
    loft(white,[[0,.05,.05],[.55,.22,.16],[1.5,.34,.22],[2.45,.22,.16],[3.0,.05,.05]])
    box(ink,0,.25,1.5,.42,.08,.68)
  })
  const paddle=part(4,({rod,box})=>{
    rod(0x2e3540,new V(-.95,0,0),new V(.95,0,0),.022)
    box(0xffe14d,-.98,0,0,.34,.14,.02)
    box(0xffe14d,.98,0,0,.34,.14,.02)
  })

  // Lucia procession: white robe, red sash, candle, candle crown
  const robe=part(5,({loft,box})=>{
    loft(0xf7f5ef,[[0,.29,.27],[.65,.22,.2],[1.22,.2,.15]])
    box(0xc92a35,0,.78,-.19,.44,.08,.04)
  })
  const candle=part(6,({rod,ball})=>{
    rod(0xfaf6eb,new V(0,0,0),new V(0,.24,0),.016)
    ball(0xffd35c,0,.28,0,.042,.068,.042)
  },'lamp')
  const crown=part(1,({rod,ball})=>{
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5
      const cx=.11*Math.cos(a),cz=.11*Math.sin(a)
      rod(0x2e6e3e,new V(cx,.19,cz),new V(cx,.28,cz),.012)
      ball(0xffd86b,cx,.31,cz,.028,.048,.028)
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
  const ferryHull=part(1,({box})=>{
    box(0x1f4b82,0,2.2,0,10.5,4.4,34)
    box(0xf4f6f8,0,8.2,0,10.2,7.8,31)
    box(0x255a9c,0,6.1,0,10.35,.55,31.2)
    box(0xd93b2b,0,13.6,-5,3.2,3.4,5.4)
    box(0x1e2c3d,0,12.2,9.5,9.6,1.6,4.2)
  })
  const ferryWindow=part(10,({box})=>box(0xffe9a8,0,0,0,10.45,.42,2.2),'lamp')
  const radarMast=part(1,({box,rod})=>{
    rod(0xe5e9ed,new V(0,0,0),new V(0,2.6,0),.12)
    box(0xf4f6f8,0,2.6,0,2.4,.18,.22)
  })
  const icebreakerHull=part(1,({box,rod})=>{
    box(0x23282e,0,1.4,0,6.4,2.8,19.5)
    box(0xe8b41c,0,4.2,-1.5,5.4,3.0,9.5)
    box(0xf2f4f7,0,6.4,-2.2,4.4,1.6,5.2)
    rod(0x23282e,new V(0,7.2,-2.2),new V(0,9.4,-2.2),.14)
  })
  const iceChunk=part(8,({box})=>box(0xe6f0f5,0,0,0,1.25,.18,1.15))
  const bicycle=part(1,({box,rod,ball})=>{
    for(const sz of [-.55,.55])ball(ink,0,.34,sz,.06,.34,.34)
    rod(0x2e6496,new V(0,.34,-.55),new V(0,.78,.05),.025)
    rod(0x2e6496,new V(0,.34,.55),new V(0,.78,.05),.025)
    rod(0x2e6496,new V(0,.78,.05),new V(0,.92,-.38),.025)
    for(const sx of sides)box(0xf5c418,sx*.22,.52,.48,.16,.34,.36)
  })
  const dryingRack=part(2,({rod})=>{
    for(const sx of [-1.25,1.25])rod(0x8c6642,new V(sx,0,0),new V(sx,1.65,0),.045)
    rod(0x8c6642,new V(-1.35,1.62,0),new V(1.35,1.62,0),.04)
  })
  const ragRug=part(4,({box})=>{
    box(white,0,-.48,0,.64,.96,.04)
    box(0xd9483b,0,-.22,0,.65,.14,.05)
    box(0x2d6ea3,0,-.52,0,.65,.14,.05)
    box(0xf0c239,0,-.78,0,.65,.14,.05)
  })
  const orangeSofa=part(1,({box})=>{
    box(0xd96624,0,.38,0,2.35,.42,.92)
    box(0xc9581b,0,.78,.36,2.35,.58,.24)
    for(const sx of sides)box(0xc9581b,sx*1.08,.62,0,.22,.46,.92)
  })
  const tapeMeasure=part(1,({box})=>box(0xf5cb24,0,0,0,1.4,.04,.04))
  // Vappu student cap, picnic basket, helium balloons
  const vappuCap=part(10,({ball,box})=>{
    ball(0xffffff,0,.19,0,.125,.065,.125)
    box(ink,0,.155,-.1,.17,.022,.09)
  })
  const basket=part(1,({box,rod})=>{
    box(0xc9924b,0,-.18,0,.38,.26,.26)
    rod(0x8c5e2b,new V(-.16,-.05,0),new V(.16,-.05,0),.018)
  })
  const balloon=part(4,({rod,ball})=>{
    rod(0xd0d4dc,new V(0,0,0),new V(0,.95,0),.008)
    ball(white,0,1.16,0,.19,.24,.19)
  })

  function drawFigure(
    base:ReturnType<typeof transform>,
    opts:{
      x:number;y:number;z:number;yaw:number
      coat:number;skin?:number;kneel?:number
      gait?:number;headYaw?:number;leftArmX?:number;rightArmX?:number
      scale?:number
    }
  ){
    const s=opts.scale??1
    const kneel=opts.kneel??0
    const hipY=(.78-.34*kneel)*s
    const p=transform(base,opts.x,opts.y,opts.z,0,opts.yaw,0,s,s,s)
    const swing=Math.sin(opts.gait??0)*.42
    torso(p,opts.coat,0,hipY,0,kneel*.32)
    leg(p,0x2d3a52,-.11,hipY,0,swing-kneel*.95)
    leg(p,0x2d3a52,.11,hipY,0,-swing-kneel*.45)
    arm(p,opts.coat,-.24,hipY+.48,0,opts.leftArmX??-swing*.8)
    arm(p,opts.coat,.24,hipY+.48,0,opts.rightArmX??swing*.8)
    headMesh(p,opts.skin??skinTone,0,hipY+.58,0,0,opts.headYaw??0)
    return p
  }

  return function updateSetPieces(
    eye:Pick<Anchor,'x'|'y'|'z'>,
    ground:Pick<Ground,'surface'>,
    ctx:GateContext,
    clock:number,
    blocked:ClearanceCheck
  ):boolean{
    let anyVisible=false
    for(const site of setPieceSites){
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

      const beat=site.timeline.sample(clock)
      const base=transform(null,site.x,groundY,site.z,0,site.yaw)
      anyVisible=true

      switch(site.id){
        case 'wrong-queue':{
          // Leader kneels to tie shoelace; 3 passersby queue behind checking watches/phones;
          // leader stands & briskly walks away; queue looks around in synchronized confusion.
          const kneel=beat.phase==='kneel'?beat.eased:beat.phase==='queue'?1:beat.phase==='depart'?1-beat.eased:0
          const leaderZ=beat.phase==='depart'?lerp(0,-3.4,beat.eased):beat.phase==='confuse'?-3.4:0
          const leaderGait=beat.phase==='depart'?beat.elapsed*7.5:0
          if(beat.phase!=='confuse'||beat.progress<.35){
            drawFigure(base,{
              x:0,y:0,z:leaderZ,yaw:0,coat:coatColors[0],kneel,gait:leaderGait,
              leftArmX:kneel*1.1,rightArmX:kneel*1.1
            })
          }
          for(let i=0;i<3;i++){
            const slotZ=1.05+i*.95
            const qZ=beat.phase==='kneel'?lerp(slotZ+1.6,slotZ,Math.min(1,beat.eased*1.4-i*.18)):
              beat.phase==='confuse'?lerp(slotZ,slotZ+1.1,beat.eased):slotZ
            const qX=beat.phase==='confuse'?((i%2?1:-1)*lerp(0,.85,beat.eased)):0
            const checkWatch=beat.phase==='queue'?1.05+.12*Math.sin(clock*3+i):0
            const lookAround=beat.phase==='confuse'?Math.sin(beat.elapsed*5.2+i*.4)*.78:0
            const fig=drawFigure(base,{
              x:qX,y:0,z:qZ,yaw:beat.phase==='confuse'?(i%2?-.5:.5)*beat.eased:0,
              coat:coatColors[(i+1)%coatColors.length],
              gait:beat.phase==='kneel'||beat.phase==='confuse'?beat.elapsed*5.5+i:0,
              headYaw:lookAround,
              rightArmX:checkWatch
            })
            if(beat.phase==='queue')phone(fig,white,.24,1.18,-.36,.5)
          }
          break
        }
        case 'wedding-queue':{
          // Bridal couple posing + photographer on tripod with flash pulse + waiting couple with bouquet
          const swapShift=beat.phase==='swap'?beat.eased:beat.phase==='wait'?1:0
          // Active couple
          const brideP=drawFigure(base,{x:-.42+swapShift*1.9,y:0,z:-.8,yaw:Math.PI,coat:0xfaf7f2,leftArmX:.2})
          gown(brideP,0xfaf7f2,0,0,0)
          veil(brideP,0xfffdf8,0,1.42,.1)
          drawFigure(base,{x:.42+swapShift*1.9,y:0,z:-.8,yaw:Math.PI,coat:ink,rightArmX:.2})
          // Photographer + tripod
          tripod(base,white,0,0,1.55)
          drawFigure(base,{x:0,y:0,z:2.1,yaw:0,coat:0x364459,leftArmX:1.15,rightArmX:1.15})
          if(beat.phase==='flash'&&beat.progress<.45){
            const pulse=Math.sin(beat.progress/.45*Math.PI)
            flash(base,0xfffbe0,0,1.42,1.35,0,0,0,pulse,pulse,pulse)
          }
          // Waiting couple holding bouquet
          const waitX=lerp(-2.5,-.42,swapShift)
          const waitZ=lerp(.6,-.8,swapShift)
          const wBride=drawFigure(base,{x:waitX,y:0,z:waitZ,yaw:Math.PI,coat:0xf7eff2,rightArmX:.85})
          bouquet(wBride,white,.24,1.08,-.28)
          drawFigure(base,{x:waitX+.78,y:0,z:waitZ,yaw:Math.PI,coat:0x2b364a})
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
          // Two high-vis workers with hardhats
          for(const [i,wz] of [-.45,.45].entries()){
            const w=drawFigure(deck,{
              x:0,y:.06,z:wz,yaw:i?Math.PI*.5:-Math.PI*.5,
              coat:0xe2f530,
              headYaw:beat.phase==='work'?Math.sin(clock*2+i)*.4:0,
              rightArmX:beat.phase==='work'?1.2+.25*Math.sin(clock*4+i):.2
            })
            hardhat(w,0xffd22b,0,1.36,0)
          }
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
          // Swimmers bobbing alongside
          for(const [i,ox] of [-2.4,2.5].entries()){
            const sy=-.08+.09*Math.sin(clock*2.6+i*2.1)
            headMesh(raft,skinTone,ox,sy,1.4+i*.6,0,Math.sin(clock+i)*.5)
          }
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
            const kx=travel-i*3.8
            const kz=(i%2?1:-1)*(beat.phase==='thread'?.65:1.45)+Math.sin(clock*1.2+i)*.25
            const kBob=Math.sin(clock*2.2+i*.9)*.06
            const kBase=transform(base,kx,kBob,kz,0,Math.PI*.5)
            kayakHull(kBase,kayakColors[i],0,0,-1.5)
            torso(kBase,coatColors[i%coatColors.length],0,.26,0)
            headMesh(kBase,skinTone,0,.84,0)
            const dip=Math.sin(clock*strokeRate+i*.35)*.58
            paddle(kBase,white,0,.62,-.18,dip,dip*.35,dip*.75)
          }
          break
        }
        case 'lucia-procession':{
          // Candlelit winter procession walking in formation + spectators turning to watch
          const walkZ=beat.phase==='approach'?lerp(8,2,beat.eased):
            beat.phase==='process'?lerp(2,-4,beat.eased):
            beat.phase==='pause'?-4:
            lerp(-4,-10,beat.eased)
          const step=beat.phase==='pause'?0:clock*4.2
          for(let i=0;i<5;i++){
            const px=(i===0?0:(i%2?-.48:.48))
            const pz=walkZ+i*1.15
            const pBase=transform(base,px,Math.abs(Math.sin(step+i))*.04,pz,0,0)
            robe(pBase,0xf7f5ef,0,0,0)
            headMesh(pBase,skinTone,0,1.28,0)
            if(i===0)crown(pBase,0xffd86b,0,1.28,0)
            candle(pBase,0xffd35c,0,.95,-.32)
          }
          // Spectators along the kerb turning to watch the procession pass
          for(const [i,sx] of [-2.4,2.4].entries()){
            const look=Math.atan2(-sx,walkZ)
            drawFigure(base,{x:sx,y:0,z:-1,yaw:look,coat:coatColors[(i+2)%coatColors.length],headYaw:0})
          }
          break
        }
        case 'tuska-sunscreen':{
          // Two festival-goers in black attire & pale corpse paint taking turns with sunscreen
          const leftApply=beat.phase==='apply-left'
          const rightApply=beat.phase==='apply-right'
          const pat=Math.sin(clock*7.5)*.22
          const f1=drawFigure(base,{
            x:-.48,y:0,z:0,yaw:-Math.PI*.5,coat:ink,skin:paleSkin,
            rightArmX:leftApply?1.65+pat:beat.phase==='handover'?1.05:.2
          })
          const f2=drawFigure(base,{
            x:.48,y:0,z:0,yaw:Math.PI*.5,coat:ink,skin:paleSkin,
            leftArmX:rightApply?1.65+pat:beat.phase==='handover'?1.05:.2
          })
          if(leftApply||beat.phase==='handover')bottle(f1,white,.24,1.38,-.38,.4)
          else bottle(f2,white,-.24,1.38,-.38,.4)
          break
        }
        case 'harbour-umbrella':{
          // Commuter stepping into harbour wind; umbrella flips inside-out, struggles, recovers
          const lean=beat.phase==='gust'||beat.phase==='invert'?.26+.08*Math.sin(clock*9):0
          const fig=drawFigure(base,{
            x:0,y:0,z:0,yaw:0,coat:0x2b5a8a,
            gait:beat.phase==='stride'?beat.elapsed*5:0,
            rightArmX:1.25+lean,leftArmX:beat.phase==='invert'?1.1:0
          })
          const uBase=transform(fig,.24,1.18,-.28,-.35-lean,0,Math.sin(clock*8)*.12*(beat.phase==='invert'?1:.2))
          if(beat.phase==='invert')umbrellaInverted(uBase)
          else umbrellaNormal(uBase)
          break
        }
        case 'vappu-picnic':{
          // Festive spring group in white student caps with picnic basket and bobbing balloons
          const walkZ=beat.phase==='gather'?0:
            beat.phase==='parade'?lerp(0,-3.2,beat.eased):
            beat.phase==='toast'?-3.2:
            lerp(-3.2,-6,beat.eased)
          const cheer=beat.phase==='toast'?1.7+.18*Math.sin(clock*6):0
          const colors=[0xff8eb4,0x7ce0ff,0xffe066,0xa8f0a2]
          for(let i=0;i<3;i++){
            const fig=drawFigure(base,{
              x:(i-1)*.92,y:0,z:walkZ+(i===1?-.35:.15),yaw:0,
              coat:coatColors[(i+1)%coatColors.length],
              gait:beat.phase==='parade'||beat.phase==='stroll'?clock*5+i:0,
              rightArmX:cheer||(i===0?.75:0),
              leftArmX:i===1?.9:0
            })
            vappuCap(fig,white,0,1.36,0)
            if(i===0)basket(fig,white,.28,.82,-.12)
            if(i===1){
              for(let b=0;b<3;b++){
                const sway=Math.sin(clock*2.5+b*1.7)*.14
                balloon(fig,colors[b],-.22+(b-1)*.16,1.12,-.18,sway,0,sway)
              }
            }
          }
          break
        }
        case 'katajanokka-ferry':{
          const travel=beat.phase==='approach'?lerp(-18,-4,beat.eased):
            beat.phase==='loom'?lerp(-4,4,beat.eased):
            beat.phase==='glide'?lerp(4,18,beat.eased):
            lerp(18,28,beat.eased)
          const roll=Math.sin(clock*.6)*.015
          const fBase=transform(base,0,.15,travel,roll,0,0)
          ferryHull(fBase,white,0,0,0)
          for(let i=0;i<5;i++){
            ferryWindow(fBase,0xffe9a8,0,7.4,-11+i*5.5)
            ferryWindow(fBase,0xffe9a8,0,9.8,-11+i*5.5)
          }
          radarMast(fBase,white,0,13.0,8.5,0,clock*1.4,0)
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
          const pedalling=beat.phase==='sprint'||beat.phase==='launch'
          const bBase=transform(base,0,0,z,0,0,pedalling?Math.sin(clock*7)*.05:0)
          bicycle(bBase,white,0,0,0)
          drawFigure(bBase,{
            x:0,y:.22,z:.1,yaw:0,coat:0x2b5876,
            gait:pedalling?clock*9:0,rightArmX:.85,leftArmX:.85
          })
          break
        }
        case 'training-sprint':{
          const z=beat.phase==='dash'?lerp(5.5,.2,beat.eased):
            beat.phase==='miss'||beat.phase==='watch'?.2:
            lerp(.2,-5.5,beat.eased)
          const yaw=beat.phase==='jog'?Math.PI*.15:0
          const gait=beat.phase==='dash'?clock*11:beat.phase==='jog'?clock*6.5:0
          drawFigure(base,{
            x:0,y:0,z,yaw,coat:0x8f3d48,gait,
            rightArmX:beat.phase==='watch'?1.15:beat.phase==='miss'?.5:0,
            headYaw:beat.phase==='miss'?Math.sin(clock*3)*.65:0
          })
          break
        }
        case 'student-overalls':{
          const overallColors=[0xd93b3b,0x2e8b57,0xf2c929,0x2a6fb8,0x8b4da8,0xe87424]
          const z=beat.phase==='march'?lerp(4.5,0,beat.eased):
            beat.phase==='cheer'||beat.phase==='turn'?0:
            lerp(0,-4.5,beat.eased)
          const wave=beat.phase==='cheer'?1.75+.2*Math.sin(clock*6.5):0
          for(let i=0;i<6;i++){
            const col=i%3,row=Math.floor(i/3)
            const fig=drawFigure(base,{
              x:(col-1)*.78,y:0,z:z+row*.85,yaw:beat.phase==='turn'?Math.sin(beat.eased*Math.PI)*.45:0,
              coat:overallColors[i],
              gait:beat.phase==='march'||beat.phase==='stroll'?clock*5.2+i*.4:0,
              rightArmX:wave,leftArmX:wave*.7
            })
            vappuCap(fig,white,0,1.36,0)
          }
          break
        }
        case 'carpet-wash':{
          const rugTints=[0xf0e4ce,0xe4eef5,0xf7e3d4,0xe8f2e4]
          dryingRack(base,white,-1.6,0,-1.1)
          dryingRack(base,white,1.6,0,-1.1)
          for(let i=0;i<4;i++){
            const rx=i<2?-2.1+i*.95:1.1+(i-2)*.95
            const sway=Math.sin(clock*2.2+i*1.1)*(beat.phase==='breeze'?.22:.1)
            ragRug(base,rugTints[i],rx,1.58,-1.1,sway,0,0)
          }
          const scrub=beat.phase==='scrub'?Math.sin(clock*8)*.35:0
          const lift=beat.phase==='hang'?1.35:beat.phase==='wring'?.95:.65
          drawFigure(base,{x:-.65,y:0,z:.75,yaw:Math.PI,coat:0x3a6e5c,rightArmX:lift+scrub,leftArmX:lift-scrub})
          drawFigure(base,{x:.65,y:0,z:.75,yaw:Math.PI,coat:0xd6963a,rightArmX:lift-scrub,leftArmX:lift+scrub})
          break
        }
        case 'sofa-measure':{
          const tiltZ=beat.phase==='tilt'?Math.sin(beat.eased*Math.PI)*.34:0
          orangeSofa(base,white,0,tiltZ*.45,-1.1,0,0,tiltZ)
          const shrug=beat.phase==='shrug'?1.05:beat.phase==='measure'?.9:.35
          const lookBack=beat.phase==='compare'||beat.phase==='tilt'?Math.PI:0
          drawFigure(base,{x:-.85,y:0,z:.65,yaw:lookBack,coat:0x2c4e6e,rightArmX:shrug,leftArmX:shrug*.6})
          drawFigure(base,{x:.85,y:0,z:.65,yaw:lookBack,coat:0x493d6e,rightArmX:shrug*.6,leftArmX:shrug})
          if(beat.phase==='measure'||beat.phase==='compare'){
            tapeMeasure(base,0xf5cb24,0,1.05,.65)
          }
          break
        }
        case 'march-sun':{
          const tilt=beat.phase==='arrive'?0:
            beat.phase==='tilt-up'?lerp(0,-.42,beat.eased):
            beat.phase==='bask'?-.42:
            lerp(-.42,0,beat.eased)
          for(let i=0;i<4;i++){
            const fig=drawFigure(base,{
              x:(i-1.5)*.92,y:0,z:0,yaw:0,coat:coatColors[i%coatColors.length],
              gait:beat.phase==='arrive'?clock*4:0,
              headYaw:Math.sin(clock*.7+i)*.08
            })
            if(tilt<-.1)headMesh(fig,skinTone,0,1.32,-.04,tilt,0,0)
          }
          break
        }
      }
    }
    return anyVisible
  }
}

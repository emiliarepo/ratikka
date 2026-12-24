import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import type {MeshBasicMaterial,Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {fitPanel,type WestPanels} from '../west/panels.js'
import {signSymbol} from '../../parts/platforms/wayfinding.js'
import {floorView} from './harbour-ceramic.js'

const ink=0x20242a,steel=0xa9aba8,blue=0x0085c8
const columns=[-3.57,.04,3.65,7.26],columnLine=1.256
const readerX=-2.51,readerZ=.51
const machines=[-11.49,-9.13]
const lamps=[-14.8,-12.16,-9.51,-6.9,-4.27,-1.66,1.05,3.54,5.86]

type HallPlan={west:number;south:number;north:number;returnWall:number;doorRise:number;front:number;lifts:boolean;lanes:readonly number[]}

export function lightHall(floor:MeshBasicMaterial,axis:number[],plan:HallPlan,edge:(s:number,d:number)=>[number,number]){
  const gates=plan.lanes.flatMap(d=>edge(readerX,d+readerZ))
  floor.onBeforeCompile=shader=>{
    shader.uniforms.gates={value:gates}
    shader.uniforms.booths={value:machines}
    shader.uniforms.walls={value:[plan.west,plan.north,plan.south,plan.front]}
    shader.uniforms.turn={value:plan.returnWall}
    shader.uniforms.deckAxis={value:axis}
    shader.uniforms.strips={value:lamps}
    shader.uniforms.posts={value:columns}
    shader.uniforms.postLine={value:columnLine}
    shader.vertexShader=floorView(shader.vertexShader)
    shader.fragmentShader=`uniform float strips[${lamps.length}], posts[${columns.length}], postLine, turn;
    uniform vec2 booths, gates[${plan.lanes.length}]; uniform vec4 walls;
    varying vec3 eyeRay;
    `+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec2 floorPos = vMapUv*2.1;
      float grain = texture2D(map,vMapUv).g;
      vec2 hit = floorPos + eyeRay.xz*3.55/max(.1,-eyeRay.y);
      float pool = 0., reflected = 0.;
      for(int j=0;j<${lamps.length};j++){
        pool += 1.-smoothstep(.2,1.95,abs(strips[j]-floorPos.x));
        reflected += 1.-smoothstep(.05,.59,abs(strips[j]-hit.x+.67*(grain-.71)));
      }
      float edge = 1.-smoothstep(walls.y,walls.y+3.6,floorPos.y);
      float side = smoothstep(1.05,1.08,floorPos.y);
      float column = 10.;
      for(int j=0;j<${plan.lifts?columns.length:1};j++) column=min(column,abs(floorPos.x-posts[j]));
      float clearance = min(length(vec2(column,floorPos.y-postLine)),
        length(floorPos-vec2(-4.07,1.26)));
      float border = mix(walls.w,walls.z,step(floorPos.x,turn));
      float wall = min(min(floorPos.x-walls.x,floorPos.y-walls.y),border-floorPos.y);
      float flank = smoothstep(turn,turn+.04,floorPos.x)*side;
      float glaze = edge*.14*(1.-smoothstep(.1,2.4,abs(hit.y+4.83)));
      outgoingLight *= (.49+.19*pool+.16*edge+.62*flank)*mix(.28,1.,smoothstep(.14,.66,clearance));
      outgoingLight *= mix(.63,1.,smoothstep(0.,.78,wall));
      float kiosk=min(abs(floorPos.x-booths.x),abs(floorPos.x-booths.y));
      outgoingLight *= mix(.42,1.,smoothstep(.28,.92,length(vec2(kiosk,floorPos.y-walls.z+.25))));
      float reader=10.;
      for(int j=0;j<${plan.lanes.length};j++) reader=min(reader,length(floorPos-gates[j]));
      outgoingLight *= mix(.24,1.,smoothstep(.06,.5,reader));
      vec2 bin = abs(floorPos-vec2(-2.78,1.26))-vec2(.52,.23);
      outgoingLight *= mix(.5,1.,smoothstep(0.,.35,length(max(bin,vec2(0.)))));
      float lamps = (1.-smoothstep(2.,4.,abs(hit.y)))*reflected;
      outgoingLight += vec3(.93,.97,1.)*grain*(lamps*.096+glaze);
      outgoingLight += vec3(.05,.074,.095)*edge*(1.-smoothstep(.3,1.35,abs(hit.y+4.83)));
      #include <opaque_fragment>
      `)
  }
}

function labels(){
  return batchArtwork(768,512,c=>{
    c.fillStyle='#007bb7';c.fillRect(0,0,768,512)
    c.fillStyle='#fff';c.textBaseline='middle'
    c.font='bold 34px Arial';c.fillText('Matkalippualue',23,30)
    c.font='28px Arial';c.fillText('Biljettområde    Ticket area',23,72)
    c.fillRect(0,96,768,24)
    c.fillStyle='#041634';c.fillRect(0,128,160,119)
    c.fillStyle='#8fd7fa';c.font='bold 14px Arial'
    c.fillText('HSL   HRT',12,143)
    c.fillStyle='#00dbfc'
    for(let i=0;i<4;i++)for(let j=0;j<=i;j++)c.fillRect(45+19*j,157+19*i,16,16)
    c.fillStyle='#127bcc';c.fillRect(0,248,160,133)
    c.fillStyle='#c8e8fd'
    for(let j=0;j<3;j++){
      c.beginPath();c.arc(80,301,7+8*j,-Math.PI*.42,Math.PI*.42)
      c.lineWidth=3;c.strokeStyle='#c8e8fd';c.stroke()
    }
    c.fillRect(66,329,26,4)
    c.fillStyle='#ffae12';c.fillRect(160,128,384,112)
    c.fillStyle='#fff';c.font='bold 90px Arial';c.fillText('Otto',243,190)
    c.fillStyle='#ce251d';c.fillText('.',437,190)
    c.fillStyle='#007abd';c.fillRect(544,128,224,112)
    c.fillStyle='#fff';c.font='bold 63px Arial';c.fillText('WC',598,190)
    for(const [i,s] of (['access','lift','M','→'] as const).entries())signSymbol(c,s,160+i*96,240,96)
    signSymbol(c,'access',544,240,84)
    c.fillStyle='#fff';c.font='bold 34px Arial'
    c.fillText('Näin ostat lipun',181,368)
    c.font='29px Arial';c.fillText('Så här köper du biljetter',181,408)
    c.font='italic 29px Arial';c.fillText('How to buy a ticket',181,447)
    c.fillStyle='#fff';c.font='bold 26px Arial';c.fillText('HSL   HRT',19,436)
    c.fillStyle='#e7e5df';c.fillRect(630,243,133,98)
    c.fillStyle='#262e36'
    c.fillRect(661,290,9,47);c.fillRect(678,290,9,47);c.fillRect(661,280,26,34)
    c.fillRect(708,290,9,47);c.fillRect(725,290,9,47)
    c.beginPath();c.moveTo(721,278);c.lineTo(742,321);c.lineTo(700,321);c.fill()
    for(const x of [674,721]){c.beginPath();c.arc(x,266,10,0,2*Math.PI);c.fill()}
  })
}

type Panel=(a:Point,b:Point,h:number,y:number,height:number,x?:number,width?:number)=>void

function column(b:Batch,x:number,z:number,r:number,y:number,h:number,tint:number){
  const count=r>.13?24:12
  const p=(j:number,t:number):Point=>[x+r*Math.cos(j*2*Math.PI/count),t,z+r*Math.sin(j*2*Math.PI/count)]
  const glint=(j:number,t:number)=>{
    const a=j*2*Math.PI/count
    const base=.16+.55*Math.cos(a)**6+.83*Math.sin(a*3+1)**12
    return base+Math.sin(4*a+t*1.9)**12*(t>1.82?.74:.22)
  }
  for(let j=0;j<count;j++){
    const steps=Math.ceil(h/.39)
    for(let i=0;i<steps;i++){
      const lo=y+h*i/steps,top=y+h*(i+1)/steps
      b.quad(p(j,lo),p(j+1,lo),p(j+1,top),p(j,top),tint,
        [glint(j,lo),glint(j+1,lo),glint(j+1,top),glint(j,top)])
    }
    b.quad(p(j,y+h),p(j+1,y+h),[x,y+h,z],[x,y+h,z],tint)
  }
}

function portico(b:Batch,{west,south}:HallPlan,skin:WestPanels|undefined){
  const box=b.box.bind(b),outer=west-1.6,north=-5.66,corner=south+.68
  const sill=3.63,top=13.157,join=-12.61
  box((outer+join)/2,sill,(north+corner)/2,join-outer,.21,corner-north,0x444749)
  box((join+6.84)/2,sill,(north-2.67)/2,6.84-join,.21,-2.67-north,0x414347)
  for(let i=0;i<16;i++)box(outer+.06+i*.098,sill-.022,(north+corner)/2,.014,.025,corner-north,0x292a2d)
  column(b,west-1.08,-4.73,.143,-.23,3.86,0x454954)
  box(west-.45,3.05,2.104,.954,.57,1.83,0x333739)
  for(let i=0;i<13;i++)box(west-.938,3.057+i*.043,2.104,.048,.018,1.83,steel)
  for(let i=0;i<24;i++)box(west-.45,3.037,1.234+i*.076,.884,.022,.017,0x92908b)
  for(const z of [1.207,3.001])box(west-.45,3.044,z,.973,.60,.036,steel)
  for(const z of [-4.7,4.59]){
    column(b,west-.47,z,.235,-.11,1.08,0x193b33)
    column(b,west-.47,z,.239,.93,.051,0x46534c)
    column(b,west-.47,z,.21,.981,.009,ink)
  }
  box(west-.067,-.24,-4.73,.185,3.87,1.094,0x505054)
  box(west-.067,-.24,(2.81+south)/2,.185,3.87,south-2.81,0x565861)
  box((west-15.35)/2,-.18,south+.078,-15.35-west,3.81,.16,0x53565a)
  box(west-.028,-.22,south+.051,.266,3.85,.236,0x48494c)
  for(let j=0;j<7;j++){
    box(west-.163,.13+j*.497,(2.81+south)/2,.016,.013,south-2.81,0x262b30)
    box((west-15.35)/2,.13+j*.497,south+.162,-15.35-west,.013,.016,0x262b30)
  }
  box(west-.202,1.01,4.77,.093,1.092,1.48,ink)
  skin?.panel('map',[west-.254,1.055,4.061],[west-.254,1.055,5.479],[west-.254,2.053,5.479],[west-.254,2.053,4.061])
  box(-12.79,-.08,south+.06,.381,3.699,.196,0x54565e)
  box(-14.18,3.244,south+.041,2.62,.386,.239,0x333333)
  for(let i=0;i<5;i++)box(-14.18,3.273+i*.063,south+.175,2.56,.023,.04,steel)
  for(const x of [-15.435,-12.89]){
    box(x,-.072,south+.03,.139,3.38,.214,0x56575a)
    box(x,.09,south+.138,.144,.45,.024,steel)
  }
  const span=(x:number,z:number,dx:number,dz:number)=>{
    const count=Math.ceil(Math.hypot(dx,dz)/1.69)
    const p=(j:number,y:number):Point=>[x+j*dx/count,y,z+j*dz/count]
    for(let i=0;i<count;i++){
      const strip=(a:number,h:number,tint:number,light=[1,1,1,1])=>b.quad(p(i,a),p(i+1,a),p(i+1,a+h),p(i,a+h),tint,light)
      strip(sill,.18,0x303436)
      strip(sill+.18,.25,0xb32c3c)
      const pane=(top-sill-.43)/8
      for(let j=0;j<8;j++){
        const y=sill+.43+j*pane,l=.58+.25*Math.sin(i*3.7+j*.07)
        strip(y,.046,ink)
        strip(y+.046,pane-.046,j%3===0?0x89969f:0x7094a8,[l,.82,1.03,l+.27])
      }
      const [a,,d]=p(i,sill)
      box(a,sill,d,.049,top-sill,.049,0x273337)
    }
  }
  span(outer,north,0,corner-north)
  span(outer,corner,join-outer,0)
  span(outer,north,6.84-outer,0)
  span(6.84,north,0,-2.67-north)
  box((outer+join)/2,top-.12,(north+corner)/2,join-outer,.118,corner-north,0x767979)
  box((join+6.84)/2,top-.12,(north-2.67)/2,6.84-join,.118,-2.67-north,0x767979)
}

function doorFrames(b:Batch,glass:Batch,{west,south,doorRise}:HallPlan){
  const box=b.box.bind(b),z=-.7,x=-14.168
  box(west,2.211,z,.231,.56,7.03,ink)
  for(const side of [-1,1]){
    for(const h of [2.187,2.752])box(west+side*.122,h,z,.033,.031,7.015,steel)
    for(const d of [z+side*1.45,z+side*3.47]){
      box(west-.145,2.19,d,.036,.59,.041,ink)
      box(west-.156,2.185,d,.022,.595,.014,steel)
      box(west-.083,3.205,d,.126,.42,.045,steel)
    }
  }
  box(west,3.221,z,.19,.407,7.03,ink)
  glass.quad([west,2.77,z-3.47],[west,2.77,z+3.47],[west,3.222,z+3.47],[west,3.222,z-3.47],0x76909f)
  for(const k of [-1,1]){
    const u=z+k*2.85
    box(west,.004,u,.12,.512,1.23,steel)
    for(const h of [.031,.466,2.103])box(west-.072,h,u,.028,.027,1.211,0xe2ddd0)
    for(const d of [u-.552,u+.552]){
      box(west-.073,.047,d,.018,2.12,.021,0xd4cdc1)
      box(west-.069,.518,d,.018,1.563,.017,0x302c28)
    }
    box(west,2.12,u,.12,.113,1.23,steel)
    for(const d of [z+k*2.24,z+k*3.47])box(west,0,d,.12,2.22,.059,steel)
    glass.quad([west,.51,u-.61],[west,.51,u+.61],[west,2.12,u+.61],[west,2.12,u-.61],0x798e9f)
    for(const side of [-1,1]){
      const x=west+.126*side,d=u-.476*k
      box(x,.87,d,.028,.41,.031,ink)
      box(x+.015*side,.882,d,.009,.383,.024,0xf2eee6)
      for(const y of [.878,1.242])box(west+side*.089,y,d,.096,.03,.032,steel)
    }
    for(const dir of [-1,1]){
      const a=west+dir*.12
      box(a,2.25,z+k*2.45,.006,.241,1.995,bandWhite,true)
      box(a,2.491,z+k*2.45,.006,.241,1.995,bandRed,true)
    }
    box(west-.057,2.75,z+k*1.446,.122,.873,.054,ink)
    box(west,2.972,u,.11,.235,.41,steel)
    box(west-.082,3.17,u,.106,.043,.413,0xfffcf4)
    for(const d of [z+k*2.17,z+k*2.235]){
      box(west+.50,0,d,1.046,.512,.041,steel)
      box(west+.50,2.12,d,1.046,.095,.041,steel)
      box(west+1.018,0,d,.054,2.12,.041,steel)
      box(west+.5,.477,d,.955,.022,.055,0xdfd7ca)
      box(west+.721,.856,d-.052*k,.031,.41,.064,0x484441)
      glass.quad([west,.51,d],[west+1,.51,d],[west+1,2.12,d],[west,2.12,d],0x8597a1)
    }
    const a=x+k*1.173
    box(a,doorRise,south,.091,2.28,.139,steel)
    box(a-.042*k,doorRise+.043,south+.062,.024,2.117,.042,0xe3e1da)
    box(a-.052*k,doorRise+.83,south-.77,.058,.413,.041,0x353639)
    box(a,doorRise-.05,south-.501,.091,.53,1.07,steel)
    box(a,doorRise+2.10,south-.501,.091,.102,1.07,steel)
    box(a,doorRise-.05,south-1.024,.091,2.23,.067,steel)
    glass.quad([a,doorRise+.47,south],[a,doorRise+.47,south-1.03],[a,doorRise+2.11,south-1.03],[a,doorRise+2.11,south],0x8795a1)
  }
  for(let i=0;i<6;i++)box(west-.114,3.235+i*.063,z,.039,.024,6.91,0x535454)
  box(x,doorRise+2.197,south+.027,2.409,.53,.308,ink)
  glass.quad([x-1.18,doorRise+2.72,south],[x+1.18,doorRise+2.72,south],
    [x+1.18,doorRise+3.14,south],[x-1.18,doorRise+3.14,south],0x8795a1)
  for(let i=0;i<11;i++)box(x,doorRise+.006,south+.04+i*.076,2.36,.002,.023,0x898c8b)
  for(let i=0;i<14;i++)box(west-.923+i*.068,.006,z,.021,.002,4.427,0x767976)
  for(let i=0;i<28;i++)box(x+(i-13.5)*.084,doorRise+.005,south+.43,.043,.003,.84,0x555758)
  for(let i=0;i<49;i++)box(west-.48,.005,z+(i-24)*.091,.926,.004,.046,0x56595b)
}

export function ticketHall(group:Group,world:(p:Point)=>Point,inHall:(p:[number,number])=>boolean,bank:(p:Point)=>Point,
  plan:HallPlan,skin:WestPanels|undefined,halo?:Batch){
  const fittings=new Batch(world),box=fittings.box.bind(fittings)
  const sheet=typeof document==='undefined'?undefined:labels()
  const uv=new WeakMap<Point,[number,number]>()
  const prints=new Batch(world,sheet,undefined,p=>uv.get(p)!)
  const page=(a:Point,b:Point,h:number,y:number,height:number,x=0,width=768)=>{
    if(!sheet)return
    const topAt=([x,t,z]:Point):Point=>[x,t+h,z]
    const [l,r,tr,tl]=fitPanel([a,b,topAt(b),topAt(a)],(width-2)/(height-2))
    const u=(x+1)/768,v=(x+width-1)/768,top=1-(y+1)/512,bottom=1-(y+height-1)/512
    uv.set(l,[u,bottom]).set(r,[v,bottom]).set(tr,[v,top]).set(tl,[u,top])
    prints.quad(l,r,tr,tl,0xffffff)
  }
  const {lanes,lifts}=plan
  const glass=new Batch(world)
  doorFrames(fittings,glass,plan)
  portico(fittings,plan,skin)
  for(const s of lamps)for(const d of [-4.26,-2.89,-1.52,-.15,2.36,4.35,5.72]){
    if(!inHall([s,d-.64])||!inHall([s,d+.64]))continue
    const glow=(x:number,z:number):Point=>[s+x,3.53,d+z]
    halo?.quad(glow(-.53,-1.32),glow(.53,-1.32),glow(.53,1.32),glow(-.53,1.32),0xb3c5cf)
    box(s,3.563,d,.289,.057,1.365,ink)
    for(const end of [-1,1])box(s,3.546,d+end*.659,.284,.061,.041,steel)
    for(const side of [-1,1]){
      const x=s+side*.058,y=3.556
      fittings.quad([x-.051,y,d-.644],[x+.051,y,d-.644],[x+.051,y,d+.644],[x-.051,y,d+.644],0xfffcf6)
      box(s+side*.138,3.536,d,.017,.041,1.352,0x868681)
    }
  }
  const beamEnd=lifts?8.05:-.78
  box((beamEnd-6.66)/2,3.22,1.415,beamEnd+6.66,.407,.295,0x66696b)
  for(const s of columns){
    if(s>beamEnd)break
    for(const [y,h,r,tint] of [[0,.81,.188,0xaaa79f],[.81,.05,.192,0xb6b6b2],[.86,1.38,.188,0x727274],[2.24,.05,.192,0x999996],[2.29,1.34,.188,0x7d7d80]])
      column(fittings,s,columnLine,r,y,h,tint)
  }
  column(fittings,-4.07,1.26,.217,0,.922,0x244137)
  column(fittings,-4.07,1.26,.219,0,.053,steel)
  column(fittings,-4.07,1.26,.199,.922,.008,ink)
  for(const x of [-3.16,-2.79,-2.42]){
    box(x,.004,1.26,.353,.84,.442,0x626363)
    box(x,.844,1.26,.344,.008,.439,ink)
    for(const k of [-1,1])box(x+k*.167,.33,1.24,.037,.655,.48,0xb38761)
  }
  const readers=new Batch(p=>world(bank(p)))
  const label=(a:Point,b:Point,h:number,y:number,height:number,x=0,width=768)=>page(bank(a),bank(b),h,y,height,x,width)
  gateLine(readers,lanes,label)
  machineWall(fittings,plan,page)
  liftWall(fittings,plan,page,skin)
  const free=fittings.finish(group),gates=readers.finish(group),release=prints.finish(group),clear=glass.finish(group,.29)
  return ()=>{free();gates();release();clear();sheet?.dispose()}
}

function gateLine(readers:Batch,lanes:readonly number[],label:Panel){
  for(const center of lanes){
    const d=center+readerZ,x=readerX
    column(readers,x,d,.044,0,.92,steel)
    column(readers,x,d,.079,0,.025,steel)
    column(readers,x,d,.055,.69,.14,0x636568)
    readers.box(x,.842,d,.137,.239,.193,0x0877d3)
    readers.box(x,.861,d,.141,.196,.221,0x1265b8)
    readers.box(x-.034,.824,d,.102,.069,.17,0x0086ce)
    readers.box(x-.078,.933,d,.022,.121,.169,ink)
    label([x-.094,.938,d-.076],[x-.094,.938,d+.076],.108,128,119,0,158)
    label([x-.091,.845,d-.076],[x-.091,.845,d+.076],.079,248,125,0,158)
    readers.box(x-.073,.918,d,.023,.013,.124,0x2d99ca)
    for(const v of [-1,1])readers.box(x-.042,1.069,d+v*.061,.014,.013,.018,0x91aecb)
  }
  for(const d of [-3.57,-1.81,-.02,1.78]){
    readers.box(-1.37,.92,d,2.34,.043,.049,steel)
    readers.box(-1.37,.958,d,2.34,.015,.049,0xebece9)
    for(const a of [-2.51,-.33])column(readers,a,d,.034,0,.934,steel)
    if(d<1.78){
      column(readers,-.33,d,.071,.89,.596,steel)
      readers.box(-.33,1.36,d,.157,.125,.153,0x973835)
      readers.box(-.392,.919,d,.021,.235,.085,0x0b539e)
      for(let k=0;k<3;k++)readers.box(-.405,.939+.069*k,d,.009,.033,.036,0xe0e5e3)
      const glow=d<-.5?0xff4431:0x49ffb4
      for(let j=0;j<12;j++){
        const lens=(a:number):Point=>[-.406,1.225+.042*Math.cos(a*Math.PI/6),d+.042*Math.sin(a*Math.PI/6)]
        readers.quad(lens(j),lens(j+1),[-.406,1.225,d],[-.406,1.225,d],glow,[1,1,7,7])
      }
    }
    if(d===-1.81||d===-.02){
      readers.box(-1.37,.575,d,1.86,.309,.021,blue)
      label([-.45,.59,d-.013],[-2.29,.59,d-.013],.282,0,119)
      label([-2.29,.59,d+.013],[-.45,.59,d+.013],.282,0,119)
    }
  }
}

function band(fittings:Batch,l:number,r:number,y:number,z:number){
  for(const [h,c] of [[y,bandWhite],[y+.225,bandRed]])
    fittings.quad([l,h,z],[r,h,z],[r,h+.225,z],[l,h+.225,z],c)
}

function machineWall(fittings:Batch,{doorRise:rise,south}:HallPlan,page:Panel){
  const box=fittings.box.bind(fittings)
  band(fittings,-12.95,-8.32,rise+2.24,south-.08)
  const atm=-10.26
  box(atm,rise+3.012,south-.074,.761,.272,.128,0xc6841b)
  box(atm,rise+.515,south-.084,1.21,1.44,.165,steel)
  box(atm,rise+.53,south-.176,1.04,.321,.042,0xd28614)
  box(atm,rise+.87,south-.182,.552,1.02,.16,0x93938c)
  box(atm,rise+.93,south-.276,.438,.69,.038,ink)
  box(atm,rise+1.186,south-.301,.362,.312,.021,0x475548)
  box(atm,rise+1.062,south-.36,.368,.033,.24,steel)
  box(atm,rise+1.112,south-.312,.357,.039,.037,0x45494b)
  box(atm,rise+1.567,south-.312,.289,.026,.037,0xb0cc65)
  box(atm,rise+1.663,south-.274,.495,.184,.023,0xffce81)
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    box(atm+.037*(i-2),rise+1.101,south-.418+j*.033,.028,.013,.024,i===4?0x9abd75:0xcbc8c0)
  for(const k of [-1,1]){
    box(atm+k*.45,rise+.88,south-.253,.237,.968,.35,0xdb8d19)
    box(atm+k*.561,rise+.88,south-.253,.021,.972,.369,steel)
  }
  for(const [y,z,w] of [[3.026,.144,.667],[1.698,.292,.47]])
    page([atm+w/2,rise+y,south-z],[atm-w/2,rise+y,south-z],w*.289,128,112,161,382)
  for(const x of machines){
    const z=south-.56
    box(x,rise-.025,z+.286,.876,1.803,.56,0x0062aa)
    for(let j=0;j<15;j++){
      const p=(j:number,y:number):Point=>[x+.419-j*.056,rise+y,z-.034*Math.sin(j*1.85)**4]
      const a=.83+.27*Math.cos(2*j)
      fittings.quad(p(j,0),p(j+1,0),p(j+1,1.756),p(j,1.756),0x0071c6,[a,a*.79,1,1.19])
    }
    page([x+.326,rise+1.432,z-.042],[x-.326,rise+1.432,z-.042],.234,347,118,173,356)
    for(let j=0;j<4;j++){
      const y=rise+1.119-j*.247
      box(x-.214,y+.057,z-.044,.034,.053,.008,0xe3f6ff)
      for(const [dy,w] of [[0,.339],[.041,.41],[.082,.418]])box(x+.049,y+dy,z-.044,w,.009,.009,0xc2dcf5)
    }
    page([x+.124,rise+.136,z-.042],[x-.124,rise+.136,z-.042],.094,402,62,2,156)
    for(const k of [-1,1]){
      const sx=x+.44*k
      fittings.quad([sx,rise,z-.02],[sx,rise,z+.567],[sx,rise+1.797,z+.567],[sx,rise+1.797,z-.02],0x0071c6,[.49,.18,.43,.89])
      box(x+k*.411,rise+.032,z-.034,.014,1.735,.017,0x2989de)
    }
  }
  box(-12.22,rise+1.738,south-.085,.953,.039,.137,0xdedbd2)
  box(-7.68,rise-.025,south-.042,1.162,2.92,.082,steel)
  box(-7.68,rise+.749,south-.095,.826,1.395,.044,0x292a2b)
  for(let j=0;j<20;j++)box(-7.68,rise+.76+j*.071,south-.121,.821,.014,.014,0x353639)
  box(-7.68,rise+2.927,south-.016,1.112,.537,.027,0x555c60)
  box(-7.19,rise+.96,south-.14,.03,.309,.053,steel)
  box(-7.47,rise+2.01,south-.15,.283,.06,.021,0xb11313)
  box(-7.47,rise+2.025,south-.161,.211,.024,.01,0xeaeae6)
}

function liftWall(fittings:Batch,{front,lifts}:HallPlan,page:Panel,skin:WestPanels|undefined){
  const box=fittings.box.bind(fittings)
  for(let i=0;i<2;i++){
    const y=i*1.814
    skin?.panel('tile',[-4.37,y,front-.016],[-6.66,y,front-.016],[-6.66,y+1.814,front-.016],[-4.37,y+1.814,front-.016],
      0x74757a,[.42,.59,.79,.53],[0,.675,0,.93])
  }
  box(-5.24,0,front-.053,.953,2.21,.075,ink)
  box(-5.24,.017,front-.097,.891,2.16,.031,0xcacccd)
  box(-4.869,.978,front-.134,.131,.039,.08,steel)
  for(const [r,tint,z] of [[.135,steel,.121],[.108,ink,.126],[.092,0x677075,.131]]){
    const p=(j:number):Point=>[-5.24+r*Math.sin(j*Math.PI/12),1.69+r*Math.cos(j*Math.PI/12),front-z]
    for(let i=0;i<24;i++)fittings.quad(p(i),p(i+1),[-5.24,1.69,front-z],[-5.24,1.69,front-z],tint)
  }
  box(-4.474,1.15,front-.124,.259,.474,.186,0xc13929)
  box(-4.474,1.344,front-.227,.169,.042,.022,0xdedacc)
  const end=lifts?8.05:-1.1
  band(fittings,-4.37,end,2.34,front-.115)
  for(const x of [-3.38,-2.16,-.48]){
    if(x>end-.51)continue
    box(x,0,front-.028,1.048,2.244,.063,ink)
    skin?.panel('steel',[x+.49,0,front-.062],[x-.49,0,front-.062],[x-.49,2.19,front-.062],[x+.49,2.19,front-.062])
    if(x===-.48)page([x+.457,2.341,front-.122],[x+.238,2.341,front-.122],.219,240,84,544,84)
    page([x+.224,2.341,front-.122],[x-.224,2.341,front-.122],.219,128,112,544,224)
    page([x+.134,1.63,front-.069],[x-.134,1.63,front-.069],.213,244,96,633,125)
    box(x+.389,.92,front-.095,.037,.39,.066,steel)
    box(x+.374,2.07,front-.076,.056,.055,.021,0x60de94)
    box(x+.383,1.41,front-.092,.103,.25,.054,0x465754)
    box(x+.383,1.558,front-.121,.069,.061,.012,0x74d6cb)
    box(x+.383,1.468,front-.121,.053,.019,.012,0x0e2328)
  }
  if(lifts){
    box(7.983,.007,2.369,.119,2.19,1.39,ink)
    for(const z of [2.043,2.698]){
      skin?.panel('steel',[7.92,.025,z-.321],[7.92,.025,z+.321],[7.92,2.147,z+.321],[7.92,2.147,z-.321])
      box(7.902,1.56,z,.045,.099,.311,0x786959)
    }
    box(7.866,1.05,2.491,.076,.32,.052,steel)
    box(2.85,2.344,3.138,.065,.445,.945,ink)
    box(2.85,2.789,3.138,.036,.84,.042,steel)
    box(2.811,2.565,3.138,.008,.214,.914,0xdf211b)
    page([2.805,2.352,2.69],[2.805,2.352,3.586],.209,240,96,160,384)
  }
}

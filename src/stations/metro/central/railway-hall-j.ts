import {Group} from 'three'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {signSymbol} from '../../parts/platforms/symbols.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {hallMirror,hallShade} from './asematunneli-mirror.js'
import {railFrontage} from '../../../town/landmarks/asema/hall-frontage.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {shopRooms,type ShopRoom} from '../../parts/passage/shops.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

type Quality='light'|'high'
export type RailHallSocket={point:Point; east:readonly [number,number]}
export const railwayWell:Readonly<Record<'halfWidth'|'foot'|'rim'|'head',number>>={halfWidth:3.6,foot:10.77,rim:14,head:19.75}
/** The doors and lobbies between Asematunneli and the stairs, in metres north of the doors. City plan ak13011, p. 97, shows
 * the doors, the slanting walls and the slim columns up to `wide`. The bright room beyond, where shops stand beside the
 * stairs, is known only from photographs and films, so `wide`, `shops` and `bay` are estimates. */
export const railwayLobby={mouth:11.7,slant:2.2,narrow:2.85,neck:5.4,wide:8,bay:8.2,shops:13.6} as const
// The stairs start on the floor of the railway station's own hall, which src/stations/rail/central-hall.ts draws.
const {halfWidth:safeWidth,foot,rim,head}=railwayWell,run=head-foot,floorLevel=.25,rise=railFrontage.floor-floorLevel
/** How far the landing reaches past the stair head. Street and Metro hand walkers over on it. */
const landing=1.1,sill=.32
/** Photographs show the stairs in the middle and one escalator on each side: down in the west, up in the east. */
const BELT={at:2.76,width:1.62,half:.67},STAIR=1.93
// A source-fit *internal* door profile: HSL J is the railway building's
// main hall, not an exterior Metro opening. The station's accessibility
// page reserves step-free Metro access for the separate Asema-aukio lift.
export function railwayHallFrame(socket:RailHallSocket){
  const {point:[x,y,z],east:[u,v]}=socket
  const world=([s,h,d]:Point):Point=>[x+u*d+v*s,y+h,z+v*d-u*s]
  const local=([p,h,q]:Point):Point=>[(p-x)*v-(q-z)*u,h-y,(p-x)*u+(q-z)*v]
  return {world,local}
}
export const railwayHallJWalk=[
  [head+.7,rise,0],[head,rise,0],[foot-.42,0,0],[8.1,0,.26],[.50,0,.26],
] as const
/** The ways down from the hall: the western escalator, and the stairs with the eastern one. Each carries the name of
 * the main street door behind it. */
export function railwayStairDoors(socket:RailHallSocket){
  const {world}=railwayHallFrame(socket),[u,v]=socket.east
  return railFrontage.leaves.map(({id,side})=>{
    const [d,halfWidth]=side==='west'?[-BELT.at,.94]:[.94,BELT.at]
    return {id,side,threshold:{point:world([head+sill,rise,d]),outward:[v,-u] as const,halfWidth},start:world([head+3.4,rise,d])}
  })
}

/** Half the width of the lobbies at a distance from the doors. */
function lobbyHalf(s:number){
  const {mouth,slant,narrow,neck,wide,bay,shops}=railwayLobby,corner=9.75
  if(s<0||s>shops)return 0
  if(s<slant)return mouth-(mouth-corner)*s/slant
  if(s<narrow)return corner-(corner-neck)*(s-slant)/(narrow-slant)
  return s<wide?neck:bay
}
/** Long lamps under the ceiling of the lobbies: the middle of each, and whether it lies across the way. */
export const railwayLamps:readonly {s:number;d:number;length:number;across:boolean}[]=[
  ...[-8,-4.2,-.3,3.8,7.8].map(d=>({s:1.5,d,length:2.4,across:true})),
  ...[-2,2.5].flatMap(d=>[4.4,6.2].map(s=>({s,d,length:1.6,across:true}))),
  // One bright line across the lobby, and rows from there to the stairs and along the shops.
  ...[-6,-3,0,3,6].map(d=>({s:8.45,d,length:2.9,across:true})),
  ...[-5.9,-2,2,5.9].map(d=>({s:9.75,d,length:1.7,across:false})),
  ...[-1,1].flatMap(k=>[5,7].map(d=>({s:12.1,d:k*d,length:2.1,across:false}))),
]
const lobbyShops=([
  ['Suutari Sulo','cobbler',0x3a281b,-1,true],['Korvapuustikone','bakery',0x33231a,-1,false],
  ['Vain Yksi Lapanen','clothes',0x3a281b,1,true],['Myöhästynyt Posti','kiosk',0x33231a,1,false],
] as const)

/** Polished brass round the ends of the escalators, and the green light along their tops. */
function escalatorTrim(brass:Batch,g:Batch,lit:Batch){
  const polished=0xc09455,green=0x2fc75c,n=20,r=.46
  for(const lane of [-BELT.at,BELT.at])for(const k of [-1,1]){
    const edge=lane+k*BELT.width/2,d=(w:number)=>edge+k*w
    for(const end of [0,1]){
      const base=end?rise:0,way=end?-1:1,s0=end?head:foot
      // From the floor round the front and back over the top.
      const at=(j:number,q:number,w:number):Point=>{
        const a=-Math.PI/2-Math.PI*j/n
        return [s0+way*(.2+q*Math.cos(a)),base+.485+q*Math.sin(a),d(w)]
      }
      for(let j=0;j<n;j++){
        brass.quad(at(j,r,.14),at(j+1,r,.14),at(j+1,r,.29),at(j,r,.29),polished)
        for(const w of [.14,.29])brass.quad(at(j,0,w),at(j,0,w),at(j,r,w),at(j+1,r,w),0xa37c48)
        g.quad(at(j,r+.02,.035),at(j+1,r+.02,.035),at(j+1,r+.02,.137),at(j,r+.02,.137),0x17191b)
        for(const w of [.035,.137])g.quad(at(j,r-.05,w),at(j+1,r-.05,w),at(j+1,r+.02,w),at(j,r+.02,w),0x101113)
      }
    }
    // Two green lines along the top of each side, with their light on the outer sheet below.
    const m=24,s=(i:number)=>foot+.25+(run-.5)*i/m,h=(i:number)=>escalatorHeight(s(i)-foot,run,rise)
    for(let i=0;i<m;i++){
      const strip=(w:number,v:number,y:number,z:number,colour:number,on:Batch,light?:number[])=>
        on.quad([s(i),h(i)+y,d(w)],[s(i+1),h(i+1)+y,d(w)],[s(i+1),h(i+1)+z,d(v)],[s(i),h(i)+z,d(v)],colour,light)
      strip(.158,.182,.922,.922,green,lit)
      strip(.236,.27,.922,.922,green,lit)
      strip(.27,.27,.922,.88,green,lit)
      strip(.27,.27,.88,.30,green,lit,[.4,.4,.05,.05])
      strip(.27,.27,.30,-.02,0x3a2615,brass)
    }
  }
}

export function createRailwayHallJ(socket:RailHallSocket,quality:Quality,mirror=hallMirror({lamps:[],windows:[]})){
  const group=new Group(),{world,local}=railwayHallFrame(socket),g=new Batch(world)
  group.name='Rautatientori · J Railway Station internal hall and bronze stair well'
  const stone=0x8e8e88,plaster=0xd2c1a6,granite=0xa28c80,dark=0x3e3934
  const steel=new Batch(world),brass=new Batch(world),lit=new Batch(world)
  const belts=([-1,1] as const).map(side=>{
    const belt=createEscalator({run,rise,width:BELT.width,lanes:1,singleDirection:side,quality,skirt:'bronze'})
    belt.group.position.set(...world([foot,0,side*BELT.at]))
    belt.group.rotation.y=Math.atan2(socket.east[0],socket.east[1])
    group.add(belt.group)
    return belt
  })
  const floor=(a:number,b:number,h:number,l=-safeWidth,r=safeWidth,c=stone)=>
    g.quad([a,h,l],[b,h,l],[b,h,r],[a,h,r],c)
  const {mouth,slant,narrow,neck,wide,bay,shops}=railwayLobby,ceiling=2.75,pale=typeof document==='undefined'?0xb9b2a6:0xffffff
  // Pale stone with a diamond of orange here and there.
  const stoneFloor=typeof document==='undefined'?undefined:batchArtwork(512,512,c=>{
    c.fillStyle='#d9d4ca'
    c.fillRect(0,0,512,512)
    let n=11
    for(let i=0;i<5200;i++){
      n=n*48271%2147483647
      c.fillStyle=['#f1ece2','#b7b0a4','#c9c1b3','#a59d91'][(n>>21)%4]
      c.fillRect(n%512,(n>>9)%512,1+(n>>18)%3,1+(n>>23)%3)
    }
    c.fillStyle='#a8a195'
    for(let i=0;i<512;i+=128){c.fillRect(i,0,1.5,512);c.fillRect(0,i,512,1.5)}
    c.fillStyle='#cf8a5c'
    for(const [x,y] of [[128,128],[384,384]]){c.beginPath();c.moveTo(x-24,y);c.lineTo(x,y-24);c.lineTo(x+24,y);c.lineTo(x,y+24);c.fill()}
  })
  const ground=new Batch(world,stoneFloor,undefined,([s,,d])=>[d/3.2,s/3.2])
  const plate=(a:number,b:number,l:number,r:number)=>{
    // Two trapezoids, or one plain field: the walls run straight from `a` to `b`.
    const l0=a===narrow?.36:.68
    ground.quad([a,0,-l],[b,0,-r],[b,0,r],[a,0,l],pale,[l0,l0,l0,l0])
    g.quad([a,ceiling,-l],[b,ceiling,-r],[b,ceiling,r],[a,ceiling,l],0xd8d3c8,[.72,.9,.9,.72])
  }
  plate(0,slant,mouth,9.75)
  plate(slant,narrow,9.75,neck)
  plate(narrow,wide,neck,neck)
  plate(wide,foot+.008,bay,bay)
  for(const k of [-1,1]){
    const side=(a:number,b:number,l:number,r:number,colour:number,value=[.62,.66,1,.94])=>{
      g.quad([a,0,k*l],[b,0,k*r],[b,ceiling,k*r],[a,ceiling,k*l],colour,value)
      g.quad([a,.001,k*(l-.02)],[b,.001,k*(r-.02)],[b,.12,k*(r-.02)],[a,.12,k*(l-.02)],0x3c3733)
    }
    side(0,slant,mouth,9.75,0x9a8f84)
    side(slant,narrow,9.75,neck,0x9a8f84)
    // Steel plates between the outer and the inner doors.
    for(let i=0;i<4;i++){
      const at=(t:number)=>narrow+(wide-narrow)*t/4
      steel.quad([at(i),0,k*neck],[at(i+.988),0,k*neck],[at(i+.988),ceiling,k*neck],[at(i),ceiling,k*neck],0xb4aea6)
      side(at(i+.988),at(i+1),neck,neck,0x2a2724)
    }
    g.quad([wide,0,k*neck],[wide,0,k*bay],[wide,ceiling,k*bay],[wide,ceiling,k*neck],0xc9c2b6,[.7,.7,1,1])
    // Beside the stairs.
    for(const [on,h,colour,l,r] of [[ground,0,pale,.68,.68],[g,ceiling,0xd8d3c8,.95,.85]] as const)
      on.quad([foot,h,k*safeWidth],[shops,h,k*safeWidth],[shops,h,k*bay],[foot,h,k*bay],colour,[l,r,r,l])
  }
  // Ten dark posts stand in the row of glass doors. The outer panes are fixed.
  const doors=new Batch(world),post=(i:number)=>-9.93+i*2.237
  const pane=(a:readonly [number,number],b:readonly [number,number])=>{
    const at=([s,d]:readonly [number,number],h:number):Point=>[s,h,d]
    doors.quad(at(a,.05),at(b,.05),at(b,2.2),at(a,2.2),0x9fb4ae,[.7,.8,1.1,1])
    for(const [low,high] of [[.86,.96],[1.42,1.56]])doors.quad(at(a,low),at(b,low),at(b,high),at(a,high),0x1f9a4b,[2,2,2,2])
  }
  for(let i=0;i<10;i++){
    brass.box(.18,0,post(i),.3,ceiling,.18,0x5a4636,true)
    g.box(.18,2.2,post(i),.34,.08,.22,0x211d1a)
  }
  for(const [a,b] of [[-mouth,post(0)],[post(0),post(1)],[post(8),post(9)],[post(9),mouth]]){
    pane([.18,a+.09],[.18,b-.09])
    g.box(.18,0,(a+b)/2,.08,.07,b-a-.2,0x37312c)
  }
  for(let i=1;i<=8;i++)for(const k of [-1,1]){
    if(i===1&&k<0||i===8&&k>0)continue
    // The leaves stand open.
    pane([.34,post(i)+k*.13],[1.3,post(i)+k*.13])
    g.box(1.3,0,post(i)+k*.13,.045,2.2,.045,0x37312c)
  }
  g.box(.18,2.2,0,.2,.1,2*mouth-.02,0x37312c)
  for(const s of [3.5,5.3,6.85])for(const d of [-3.07,-.86,1.39,3.6])
    steel.box(s,0,d,s===3.5?.5:s===5.3?.2:.35,ceiling,.13,0xc9c6c1,true)
  // Steel leaves of the inner doors, folded back.
  for(const d of [-3.07,-.86,1.39,3.6]){
    steel.box(4.35,.02,d,1.05,2.12,.05,0x6d6258,true)
    for(const k of [-1,1]){
      g.box(4.72,.92,d+k*.07,.035,.36,.03,0xa9a49c)
      for(const h of [.92,1.25])g.box(4.72,h,d+k*.045,.035,.03,.05,0xa9a49c)
    }
  }
  // Just under the stone of the hall, so that only its tread nosing shows. It starts below the last tread, without a slit.
  floor(head-.02,head+landing,rise-.004,-safeWidth-.1,safeWidth+.1)
  const gilding=typeof document==='undefined'?undefined:paint(512,256,c=>{
    const sheen=c.createLinearGradient(0,0,512,24)
    for(const [t,col] of [[0,'#805435'],[.11,'#aa7852'],[.21,'#946747'],[.39,'#dac097'],[.51,'#926641'],
      [.73,'#62432f'],[.88,'#b5865c'],[1,'#805435']] as const)sheen.addColorStop(t,col)
    c.fillStyle=sheen
    c.fillRect(0,0,512,256)
    for(let i=0;i<6200;i++){
      c.fillStyle=i%2?'#ffffff0d':'#3e2d2424'
      c.fillRect(512*(Math.sin(i*17.53)*.5+.5),i*37%256,1+i%48,1+i%3)
    }
  })
  const panels=new Batch(world,gilding)
  const steps=Math.ceil(rise/.172),tread=run/steps
  for(let i=0;i<steps;i++){
    const a=foot+i*tread,b=a+tread,y=(i+1)*rise/steps,old=y-rise/steps
    for(let j=0;j<4;j++){
      const d=-STAIR+STAIR*j/2,r=d+STAIR/2
      const light=.5+.51*i/steps
      g.quad([a,y,d],[a,y,r],[b,y,r],[b,y,d],0x76828c,[light,light*1.04,light*.67,light*.76])
      floor(a,b,y+.0005,d,d+.005,0x3f474e)
    }
    g.quad([a,old,-STAIR],[a,old,STAIR],[a,y,STAIR],[a,y,-STAIR],0x4b555e)
    floor(a,a+.024,y+.0008,-STAIR,STAIR,dark)
  }
  function parapet(a:number,b:number,length:number,cross=false){
    const p=(s:number,h:number,d:number):Point=>cross?[a+d,rise+h,b+s]:[a+s,rise+h,b+d]
    const strip=(s:number,h:number,w:number,y:number,d:number,tint:number)=>
      g.box(...p(s,h,0),cross?d:w,y,cross?w:d,tint)
    strip(length/2,0,length,.793,.211,0x352820)
    for(let i=0;i<5;i++){
      const y=i*.158
      strip(length/2,y+.15,length,.009,.221,0xb28e6b)
      for(const d of [-.109,.109])panels.quad(p(0,y,d),p(length,y,d),p(length,y+.15,d),p(0,y+.15,d),
        0xffffff,[.46,.63,1.14,1.29],2,.20,i*.20)
    }
    strip(length/2,.79,length,.025,.225,0xb49b77)
    const n=Math.ceil(length/.79)
    for(let i=0;i<=n;i++)strip(i*length/n,.81,.029,.127,.048,0xc0a37c)
    strip(length/2,.935,length+.053,.049,.128,0xb3874d)
    strip(length/2,.984,length+.053,.011,.133,0xf5c78c)
  }
  for(const k of [-1,1]){
    parapet(rim,k*safeWidth,head-rim)
  }
  parapet(rim,-safeWidth,2*safeWidth,true)
  const direction=typeof document==='undefined'?undefined:paint(1024,64,c=>{
    c.fillStyle='#15314e'
    c.fillRect(0,0,1024,64)
    signSymbol(c,'↓',282,0,64)
    signSymbol(c,'M',348,0,64)
    c.fillStyle='#f9f8ef'
    c.font='600 35px Manrope,Arial,sans-serif'
    c.fillText('Metro',432,45)
    c.font='400 31px Manrope,Arial,sans-serif'
    c.fillText('Asematunneli',560,43)
  })
  const strip=new Batch(world,direction)
  g.box(rim,rise-.243,0,.24,.247,2*safeWidth,0x15314e)
  strip.quad([rim+.123,rise-.237,1.84],[rim+.123,rise-.237,-1.84],
    [rim+.123,rise-.006,-1.84],[rim+.123,rise-.006,1.84],0xffffff)
  g.box(rim,rise-.31,0,.22,.322,2*safeWidth,stone)
  // Under the flights, so that nobody sees out between them.
  floor(foot-.02,head,-.34,-safeWidth,safeWidth,0x685d50)
  const slope=(s:number)=>ceiling+(rise-.23-ceiling)*(s-foot+.3)/(rim-foot+.3)
  for(const k of [-1,1]){
    const d=k*safeWidth,belt=(s:number)=>rise*(s-foot)/run
    // Bronze beside the belt, open to the lobby above it.
    brass.quad([foot,-.36,d],[shops,-.36,d],[shops,belt(shops)+.5,d],[foot,.5,d],0x8a5f33)
    g.quad([foot-.3,ceiling,d],[shops,ceiling,d],[shops,slope(shops),d],[foot-.3,ceiling,d],plaster,[.8,.8,.7,.7])
    g.quad([shops,-.36,d],[rim,-.36,d],[rim,rise+.006,d],[shops,slope(shops),d],granite,[.46,.57,.82,.72])
    g.quad([rim,-.36,d],[head,-.36,d],[head,rise+.006,d],[rim,rise+.006,d],granite,[.52,.57,.76,.83])
  }
  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  for(let i=0;i<14;i++){
    const at=(t:number,d:number):Point=>{const s=foot-.3+(rim-foot+.3)*t;return [s,slope(s)-.009,d]},a=i/14,b=(i+.64)/14
    g.quad(at(a,-safeWidth),at(b,-safeWidth),at(b,safeWidth),at(a,safeWidth),0x897c71,[.7,.95,.95,.7])
  }
  g.quad([foot-.3,ceiling,-safeWidth],[rim,rise-.23,-safeWidth],[rim,rise-.23,safeWidth],[foot-.3,ceiling,safeWidth],plaster)
  // Long lamps on the pale ceiling of the lobbies.
  for(const {s,d,length,across} of railwayLamps){
    const w=(across?.17:length)/2,h=(across?length:.17)/2,y=ceiling-.075
    lit.quad([s-w,y,d-h],[s+w,y,d-h],[s+w,y,d+h],[s-w,y,d+h],0xffffff)
    g.box(s,ceiling-.07,d,2*w+.03,.07,2*h+.03,0xcfc9be)
  }
  // A steel column stands on each side of the stairs.
  for(const k of [-1,1])for(let i=0;i<64;i++){
    const at=(j:number,h:number):Point=>[9.6+.27*Math.cos(j*Math.PI/32),h,k*4.9+.27*Math.sin(j*Math.PI/32)]
    steel.quad(at(i,0),at(i+1,0),at(i+1,ceiling),at(i,ceiling),0xcac7c2)
  }
  const title=typeof document==='undefined'?undefined:paint(1024,72,c=>{
    c.fillStyle='#1c4fa8'
    c.fillRect(0,0,1024,72)
    c.fillStyle='#fff'
    c.font='600 38px Manrope,Arial,sans-serif'
    c.textAlign='center'
    c.fillText('Rautatieasema  |  Järnvägsstation  |  Railway station',512,49)
  })
  const board=new Batch(world,title)
  g.box(foot-.5,ceiling-.5,0,.1,.42,6,0x143a7d)
  board.quad([foot-.56,ceiling-.49,-2.95],[foot-.56,ceiling-.49,2.95],[foot-.56,ceiling-.09,2.95],[foot-.56,ceiling-.09,-2.95],0xffffff)
  const rooms=shopRooms(socket.point[1],ceiling,quality==='high',2.2,0x4a3220)
  const place=(s:number,d:number)=>{const [x,,z]=world([s,0,d]);return [x,z] as const}
  for(const [name,trade,tone,k,flank] of lobbyShops){
    const ring=flank?[[wide,bay],[shops,bay],[shops,bay+2.4],[wide,bay+2.4]]:[[shops,bay],[shops,safeWidth+.12],[shops+2.2,safeWidth+.12],[shops+2.2,bay]]
    const [a,b,c,d]=ring.map(([s,d])=>place(s,k*d))
    rooms.add({name,trade,tone,front:[a,b],back:[c,d]} satisfies ShopRoom)
  }
  escalatorTrim(brass,g,lit)
  const releasePanes=rooms.solid(g,group),releaseDoors=doors.finish(group,.34),releaseGround=mirror.floor(ground,group)
  const finishes=[mirror.steel(steel,group),mirror.bronze(brass,group),lit.finish(group)]
  const dispose=g.finish(group)
  hallShade(group)
  const releasePanels=panels.finish(group)
  hallShade(group)
  const releaseStrip=strip.finish(group)
  const releaseSigns=signs.finish(group),releaseBoard=board.finish(group),probe=eastMeshProbe(group)
  const releaseRooms=rooms.finish(group)
  const onBelt=(p:Point)=>{
    const [s,h,d]=local(p)
    return s>=foot&&s<=head&&Math.abs(Math.abs(d)-BELT.at)<BELT.half&&Math.abs(h-escalatorHeight(s-foot,run,rise))<.34
  }
  const contact:StationContact={
    floor(p,x,z){
      const pos:Point=[x,p[1],z]
      if(onBelt(pos)){
        const [s]=local(pos),h=socket.point[1]+escalatorHeight(s-foot,run,rise)
        if(Math.abs(h-p[1])<=.198)return h
      }
      return probe.contact(p,x,z,(p,x,z)=>{
        const [s,h,d]=local([x,p[1],z])
        if(s>=-.24&&s<=0&&Math.abs(h)<.17&&Math.abs(d)<mouth)return socket.point[1]
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      if(!onBelt(p))return
      const [s,,d]=local(p)
      if(s<foot+.4||s>head-.4)return
      const drift=escalatorSpeed(run,rise)*(d<0?-1:1)
      return {x:socket.east[1]*drift,z:-socket.east[0]*drift}
    },
  }
  function contains(p:Point){
    const [s,y,d]=local(p)
    // The belts start and end flat, so they leave the straight slope of the stairs by more than a step.
    return onBelt(p)||Math.abs(d)<lobbyHalf(s)&&(s<foot||Math.abs(d)>safeWidth)&&Math.abs(y)<.31||s>=foot&&s<=head+landing&&Math.abs(d)<=safeWidth&&Math.abs(y-rise*Math.max(0,Math.min(1,(s-foot)/run)))<.31
  }
  return {group,contact,contains,renderedFloor:probe.renderedFloor,
    update(clock:number){for(const belt of belts)belt.update(clock);group.updateMatrixWorld(true)},
    dispose(){
      dispose();releasePanels();finishes.forEach(f=>f());releasePanes();releaseDoors();releaseRooms();releaseBoard();releaseGround();stoneFloor?.dispose();title?.dispose();releaseStrip();releaseSigns();for(const belt of belts)belt.dispose()
      gilding?.dispose();direction?.dispose();group.removeFromParent();group.clear()
    }}
}

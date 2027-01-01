import {BufferAttribute,CanvasTexture,Color,DoubleSide,MeshBasicMaterial,SRGBColorSpace,type Group,type Mesh,type Material,type MeshBasicMaterial as Lit} from 'three'
import type {Lamp} from '../../render/optics/lamps.js'
import {Batch,group,paint,type Ink,type Point} from '../../render/mesh.js'
import {doorRow} from '../../town/landmarks/asema/door-leaf.js'
import {doorBays,openBays,railFrontage} from '../../town/landmarks/asema/hall-frontage.js'
import type {Deck} from '../../town/ground/spatial.js'
import {diningTop,furnished,departureBoard as board,dining,doors,floorHeight,hallFloor as F,hallFloorAt,hallLocal,hallShops,hallWorld,lobbies,lobby,outdoors,rooms,screens,sheltered,stalls,well,westWay,westWays,
  type Area,type Stall} from '../../town/landmarks/asema/hall-plan.js'
import {inWing,overUnderpass} from '../../town/landmarks/asema/wing-plan.js'
import {shopRooms,type Trade} from '../parts/passage/shops.js'
import {Batch as Panels} from '../parts/platforms/frame.js'
import type {Steps} from '../../core/works.js'
import {terminalPlatforms} from './berths.js'
import {HALL_HIGH,HALL_WIDE as WIDE,ROW,drawDial,drawHallBoard,type Departures} from './departures.js'
import {initialLevel} from '../../render/levels.js'
import {surfaceWater} from '../../render/materials.js'
import {roomLight} from '../../render/room-light.js'
import {polished,shopGlass,stoneGloss,vaultedLight,type HallGloss} from './hall-light.js'
import {wideShow} from '../../town/adverts/wide-show.js'
import {stationPrint} from './slabs.js'
import * as has from './hall-furniture.js'
import {clock as clockOnPost,furnishFloor,washed} from './hall-floor.js'
import {diningRooms} from './hall-dining.js'
import {mural,poster,timetable} from './hall-art.js'
import {Printed,at,fit,hallStone,sheetOf,shopsByDay,yard,type Box,type Facing} from './hall-kit.js'
import {centralRooms,traceIn} from './hall-rooms.js'
import {washedStrip,wetWays} from './hall-wet.js'
import {westWing} from './west-wing.js'
import {StationBatch,glowing} from './station-batch.js'

const plaster=0xe7dabe,moulding=0xefe0b8,rib=0xcdb886,tile=0x2d342d,brick=0x58402f,beam=0xd9caa2,wood=0x4a2f1f,oak=0x7a4f2e
const brass=0xb08a4c,bronze=0x3f352b,steel=0x2b3033,granite=0x7c4338,mat=0x2f3131,blue=0x14305c
const amber=0xf0c877,warm=0xf5dcae
/** Metres between the walls and under the roofs of the halls. */
const SPRING=12.6,RISE=10,LONG=14.2,WEST=17.5,EAST=9.2,ARCH=9,LOBBY=7.6,TILE=9.6

// Trades are ours. The real shops change, and their names are trademarks.
const counters=[['LOUNASBAARI · LUNCHBAR','#f0cf8c',0x7b4a2c],['KIOSKI · KIOSK','#f6d85c',0x4d6f55]] as const
const NORTH:readonly (readonly [string,Trade,number])[]=[['Kukka ennen lähtöä','flowers',0x4d7a52],['Lehti ja evästauko','kiosk',0xb8382f],['Kahvila Lähtölaituri','cafe',0x5a3b2a],
  ['Pullapysäkki','bakery',0xa8662f],['Matkalukemista','grocer',0x35577d],['Eväskori','juice',0x3f7a48]]
const SOUTH:Record<number,readonly [string,Trade,number]>={0:['Mehuasema','juice',0xc97a26],1:['Karkkivaunu','sweets',0x8a3560],2:['Lämmin sämpylä','bakery',0x7a4a2c],
  3:['Nuudeliraide','sushi',0x8c3a2c],4:['Hajuvesi ja huivi','beauty',0x5c4a63],5:['Kahvi mukaan','bakery',0x3d5a4c]}
const signs=['←  WC · Lokerot · Lockers      ↑  Trains  1–19','↑  Raiteet · Spår  10–19','↑  Raiteet · Spår  5–9','↑  Raiteet · Spår  1–4',
  '←  Asema-aukio · Stationsplatsen','Rautatientori · Järnvägstorget  →','↑  Kaivokatu · Brunnsgatan   Metro  ↓','Kauppakuja · Butiksgränden',
  'Ravintola Hidas Juna','Ravintola Vaaran Laella'] as const
const SIGN=48,NAMES=HALL_HIGH+ROW,SIGNS=NAMES+SIGN,HEIGHT=SIGNS+SIGN*5
const signCell=(i:number):Box=>[i%2*WIDE/2,SIGNS+Math.floor(i/2)*SIGN,WIDE/2,SIGN]
const shopCell=(i:number):Box=>[i%2*WIDE/2,NAMES+Math.floor(i/2)*SIGN,WIDE/2,SIGN]

/** Departure board, clock, signs and shop names share one picture. */
function writing(){
  const canvas=document.createElement('canvas')
  canvas.width=WIDE;canvas.height=HEIGHT
  const c=canvas.getContext('2d')
  if(!c)throw Error('The hall of Helsinki Central requires a 2D canvas context')
  const line=(text:string,[x,y,w,h]:Box,back:string,ink:string,size=32)=>{
    c.fillStyle=back;c.fillRect(x,y,w,h)
    c.fillStyle=ink;c.font='600 '+size+'px Arial';c.textAlign='center'
    c.fillText(text,x+w/2,y+h/2+size*.36,w-20)
  }
  counters.forEach(([name,ink],i)=>line(name,shopCell(i),'#1b1512',ink))
  signs.forEach((text,i)=>line(text,signCell(i),'#14305c','#ffffff'))
  const map=stationPrint(canvas)
  return {map,draw(trains:Parameters<typeof drawHallBoard>[1],clock:number){
    drawHallBoard(c,trains)
    drawDial(c,0,HALL_HIGH,clock)
    map.needsUpdate=true
  }}
}

/** Plaster with the fine raised ribs of the vault. */
function ribbed(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')
  if(!c)throw Error('The vault of Helsinki Central requires a 2D canvas context')
  c.fillStyle='#f3f1ea';c.fillRect(0,0,256,256)
  for(let i=0;i<4;i++){
    c.fillStyle='#cfcabb';c.fillRect(i*64+4,0,3,256)
    c.fillStyle='#ffffff';c.fillRect(i*64,0,4,256)
  }
  for(let i=0;i<2;i++){
    c.fillStyle='#d6d1c3';c.fillRect(0,i*128+6,256,3)
    c.fillStyle='#ffffff';c.fillRect(0,i*128,256,6)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  return map
}

/** Halls of this many metres round the eye are drawn, and built a little earlier. */
const SEEN=120,EARLY=240,AT_ONCE=25
const STEP=1.2
/** The rooms are lit evenly already, so the lamps only add a little warmth below them. */
const SOFT=.15

/** How bright the sky in the tall windows is drawn by day where the light is traced. */
const WINDOW=.45
/** The entrance hall and the long hall of Helsinki Central with their kiosks, signs and lobbies. */
export function centralHall(parent:Group,lit:Lit,lamps:Lamp[],routes:unknown){
  const root=group('Helsingin päärautatieaseman hallit'),wing=westWing(parent,lit,lamps),m=new StationBatch(),tables=new StationBatch(),slippery=new StationBatch(),wet=wetWays(),disposables:{dispose():void}[]=[]
  let job:Steps|undefined,ready=false,minute=-1,source:Departures|undefined,text:ReturnType<typeof writing>|undefined,show:ReturnType<typeof wideShow>|undefined
  let shopLight:ReturnType<typeof shopsByDay>|undefined
  const pane=new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),outside=new Color(),day=new Color(0xe9f0f2),dusk=new Color(0x1a2633)
  let reflected:Group['children']=[],dined:Group['children']=[],restaurants:Group|undefined,boards:Mesh|undefined
  /** What stops people in these halls now. */
  const standing=()=>boards?.visible?[m,tables,slippery]:[m,tables]
  disposables.push(pane)
  const platforms=terminalPlatforms(routes as Parameters<typeof terminalPlatforms>[0])

  function* build():Steps{
    const glass=new Batch(),print=new Printed(),adverts=new Printed(),floor=new Printed(),red=new Batch(),vault=new Printed(),light=new Batch(),shine=new Batch()
    text=writing()
    show=wideShow()
    const height=HEIGHT
    const box=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink,target:Pick<Batch,'axis'>=m)=>
      target.axis(yard,u,h,-v,w,t,d,colour)
    const hard=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>box(u,v,h,w,d,t,colour,m.solid)
    /** An upright sheet from one place to another. */
    const sheet=(target:Batch,u0:number,v0:number,u1:number,v1:number,low:number,high:number,colour:Ink)=>
      target.quad(at(u0,v0,low),at(u1,v1,low),at(u1,v1,high),at(u0,v0,high),colour)
    const flat=(target:Batch,{u0,u1,v0,v1}:Area,h:number,colour:Ink)=>
      target.quad(at(u0,v1,h),at(u1,v1,h),at(u1,v0,h),at(u0,v0,h),colour)
    /** A picture on a wall, as somebody sees it who looks at the wall. `facing` is where its front points. */
    function picture(u:number,v:number,h:number,w:number,t:number,facing:Facing,[x,y,width,tall]:Box){
      const across=facing==='south'?1:facing==='north'?-1:0,along=facing==='west'?1:facing==='east'?-1:0
      const p=(s:number,k:number)=>at(u+across*s*w/2,v+along*s*w/2,h+k*t/2)
      const l=x/WIDE,r=(x+width)/WIDE,top=1-y/height,low=1-(y+tall)/height
      print.sheet([p(-1,-1),p(1,-1),p(1,1),p(-1,1)],[l,low,r,low,r,top,l,top])
    }
    /** A blue sign with a dark back. */
    function sign(i:number,u:number,v:number,h:number,w:number,facing:Facing){
      const t=w*SIGN*2/WIDE,off=facing==='south'||facing==='east'?.07:-.07,side=facing==='north'||facing==='south'
      box(u,v,h,side?w+.1:.12,side?.12:w+.1,t+.1,blue)
      picture(u+(side?0:off),v+(side?off:0),h,w,t,facing,signCell(i))
    }
    /** Stone floor that follows the slopes at the ends of the building. */
    function pave(target:Printed|Batch,{u0,u1,v0,v1}:Area,colour:Ink=0xffffff,lift=0){
      const cuts=[u0,...[-103,-94,-11,3.5].filter(u=>u>u0&&u<u1),u1]
      for(let i=1;i<cuts.length;i++){
        const [a,b]=[cuts[i-1],cuts[i]],ha=floorHeight(a+1e-6)+lift,hb=floorHeight(b-1e-6)+lift
        const corners=[at(a,v1,ha),at(b,v1,hb),at(b,v0,hb),at(a,v0,ha)] as const
        if(target instanceof Printed)target.sheet(corners,[a,v1,b,v1,b,v0,a,v0].map(n=>n/TILE),colour)
        else target.quad(...corners,colour)
      }
    }
    interface Hole {from:number;to:number;low:number;high:number|((x:number)=>number);lit?:Batch;/** Places where its curve bends. */cuts?:readonly number[];colour?:Ink}
    /** A wall between two places with openings and windows in it. `x` runs from the first place to the second. */
    function wall(u0:number,v0:number,u1:number,v1:number,low:number,high:number|((x:number)=>number),colour:Ink,holes:readonly Hole[]=[],step=Infinity,batch:Batch=m){
      const length=Math.hypot(u1-u0,v1-v0),p=(x:number,h:number)=>at(u0+(u1-u0)*x/length,v0+(v1-v0)*x/length,h)
      const top=(h:number|((x:number)=>number),x:number)=>typeof h==='number'?h:h(x)
      const edges=[...new Set([0,length,...holes.flatMap(h=>[h.from,h.to,...h.cuts??[]]),
        ...Number.isFinite(step)?Array.from({length:Math.floor(length/step)},(_,i)=>i*step):[]])].filter(x=>x>=0&&x<=length).sort((a,b)=>a-b)
      for(let i=1;i<edges.length;i++){
        const a=edges[i-1],b=edges[i],mid=(a+b)/2
        if(b-a<1e-4)continue
        let la=low,lb=low
        const strip=(ha:number,hb:number,into:Batch=batch,ink:Ink=colour)=>{
          if(ha-la>.001||hb-lb>.001)into.quad(p(a,la),p(b,lb),p(b,hb),p(a,ha),ink)
          la=ha;lb=hb
        }
        for(const h of holes.filter(h=>h.from<mid&&h.to>mid).sort((x,y)=>x.low-y.low)){
          strip(h.low,h.low)
          if(h.lit)strip(top(h.high,a),top(h.high,b),h.lit,h.colour??0xffffff)
          else{la=top(h.high,a);lb=top(h.high,b)}
        }
        strip(top(high,a),top(high,b))
      }
    }
    const lamp=(u:number,v:number,h:number,reach:number,power:number)=>m.lamp(at(u,v,h),reach,power*SOFT)

    // ---- Floors
    const hall=rooms.entrance
    pave(floor,{...hall,v0:well.v1,v1:-1.4})
    pave(floor,{...hall,u1:well.u0,v0:well.v0,v1:well.v1})
    pave(floor,{...hall,u0:well.u1,v0:well.v0,v1:well.v1})
    pave(floor,{...hall,v1:well.v0})
    pave(floor,rooms.arch)
    pave(floor,rooms.long)
    pave(floor,{...rooms.east,u1:6.15})
    pave(floor,{...rooms.west,u0:-103.96},0xff9c91)
    for(const u of lobbies)pave(red,{u0:u-lobby.half,u1:u+lobby.half,v0:lobby.front-.2,v1:lobby.back},mat)
    // Lines of red granite divide the grey stone. Grey bands cross the red terrazzo of the west end.
    // A grid of red-brown terrazzo lies between the slabs of the long hall.
    const long=rooms.long
    for(let u=long.u0+.05;u<long.u1;u+=2.4)pave(red,{u0:u-.06,u1:u+.06,v0:long.v0,v1:long.v1},0x6a4236,.006)
    for(let v=long.v0+1.4;v<long.v1;v+=2.4)pave(red,{u0:long.u0,u1:long.u1,v0:v-.06,v1:v+.06},0x6a4236,.007)
    for(const v of [-15.6,-34.6])pave(red,{u0:hall.u0+1,u1:hall.u1-1,v0:v-.11,v1:v+.11},granite,.008)
    for(const u of [-52.6,-42.4])pave(red,{u0:u-.11,u1:u+.11,v0:-34.49,v1:-15.71},granite,.008)
    for(let i=0;i<6;i++){
      const u=-101+i*3.2,a=at(u,-51.6,floorHeight(u)+.008),b=at(u+.5,-51.6,floorHeight(u+.5)+.008)
      const w=u+13.4>-82?-82:u+13.4,q=-51.6+(w-u),n=Math.min(-38.2,q)
      red.quad(a,b,at(Math.min(-82,u+n+52.1),n,floorHeight(Math.min(-82,u+n+52.1))+.008),at(u+n+51.6,n,floorHeight(u+n+51.6)+.008),0x9a958c)
    }
    yield

    // ---- The entrance hall under its vault
    const middle=(hall.u0+hall.u1)/2,wide=(hall.u1-hall.u0)/2
    // The end walls reach a little into the vault, so that no slit is left between them.
    const curve=(x:number)=>SPRING+RISE*1.02*Math.sqrt(Math.max(0,1-((x-wide)/wide/1.02)**2))
    const n=28,arc=Array.from({length:n+1},(_,i)=>{const a=Math.PI*i/n;return [middle-wide*Math.cos(a),SPRING+RISE*Math.sin(a)] as const})
    let run=0
    for(let i=1;i<=n;i++){
      const [a,ha]=arc[i-1],[b,hb]=arc[i],next=run+Math.hypot(b-a,hb-ha)
      vault.sheet([at(a,hall.v1,ha),at(b,hall.v1,hb),at(b,hall.v0,hb),at(a,hall.v0,ha)],
        [run/2.8,hall.v1/2.8,next/2.8,hall.v1/2.8,next/2.8,hall.v0/2.8,run/2.8,hall.v0/2.8],plaster)
      run=next
    }
    // Broader bands cross the vault over the pilasters.
    for(const v of [-7,-15.6,-24.2,-32.8])for(let i=1;i<=n;i++){
      const [a,ha]=arc[i-1],[b,hb]=arc[i]
      m.beam(at(a,v,ha-.06),at(b,v,hb-.06),.5,.16,moulding)
    }
    yield
    const frame=(u:number,v:number,h:number,w:number,d:number,t:number)=>box(u,v,h,w,d,t,bronze)
    // The arched window over the main doors, with small panes and a ring of round lamps.
    const bow=6.1,sky=(x:number)=>12.7+Math.sqrt(Math.max(0,bow**2-(x-wide)**2))
    const main=doors.filter(d=>d.along==='v'),{leafHalf,bay,head}=railFrontage
    wall(hall.u0,hall.v1,hall.u1,hall.v1,F,curve,plaster,[
      ...doorBays.map(u=>({from:u-leafHalf-hall.u0,to:u+leafHalf-hall.u0,low:F,high:head})),
      {from:wide-bow,to:wide+bow,low:8.1,high:sky,lit:light}],.75)
    for(let i=0;i<=16;i++){
      const x=-bow+i*bow/8,top=sky(wide+x)
      frame(middle+x,hall.v1-.06,(8.1+top)/2,i%4?.06:.16,.1,top-8.1)
    }
    for(let h=9;h<18.5;h+=.95){
      const half=h<12.7?bow:Math.sqrt(bow**2-(h-12.7)**2)
      frame(middle,hall.v1-.06,h,half*2,.09,.07)
    }
    for(let i=0;i<=22;i++){
      const a=Math.PI*i/22,r=bow+.42,u=middle-r*Math.cos(a),h=12.7+r*Math.sin(a)
      box(u,hall.v1-.1,h,.26,.12,.26,brass)
      box(u,hall.v1-.19,h,.17,.1,.17,glowing,m.glow)
      if(i<22){
        const b=Math.PI*(i+1)/22
        m.beam(at(u,hall.v1-.08,h),at(middle-r*Math.cos(b),hall.v1-.08,12.7+r*Math.sin(b)),.12,.62,moulding)
      }
    }
    // The square clock hangs low in the middle of the window.
    box(middle,hall.v1-.2,10.4,1.6,.14,1.6,bronze)
    picture(middle,hall.v1-.28,10.4,1.4,1.4,'north',[0,HALL_HIGH,ROW,ROW])
    // One row of five equal double doors under it, the same as outside. The second and the fourth pair stand open.
    doorRow((colour,...corners)=>{
      const [p,q,r,s]=corners.map(([x,h,z])=>at(x,z,h))
      m.quad(p,q,r,s,colour)
    },{middle,pitch:bay,half:leafHalf,low:F,high:head},openBays,hall.v1-.03,-1,false)
    for(let i=0;i<=5;i++){
      const u=middle+(i-2.5)*bay,w=bay-2*leafHalf
      box(u,hall.v1-.06,(F+head)/2,w,.12,head-F,wood)
      for(let h=F+.2;h<head-.1;h+=.24)m.post(at(u,hall.v1-.12,h-.1),.075,.2,oak,.075,6)
    }
    box(middle,hall.v1-.08,head+.09,5*bay+.32,.18,.2,wood)
    for(const {at:u} of main)sign(6,u,hall.v1-.12,head+.55,3,'north')
    yield
    // Side walls: tiles below, pilasters above, a glazed arch to the restaurant and one to the ticket hall.
    for(const side of [-1,1]){
      const u=side<0?hall.u0:hall.u1,inner=(d:number)=>u-side*d,facing:Facing=side<0?'east':'west'
      const {at:way,arch:round,half:door}=dining,room=side<0?rooms.westDining.u1:rooms.eastDining.u0,crown=(x:number)=>F+2.7+4.4*Math.sqrt(Math.max(0,1-(x/round)**2))
      const from=side<0?hall.v0:hall.v1,to=side<0?hall.v1:hall.v0
      // Equal angles, so that the steep feet of the arch are as round as its crown. The walls break at the same places as the lining.
      const pieces=initialLevel.compact?16:48,bends=Array.from({length:pieces+1},(_,i)=>-round*Math.cos(Math.PI*i/pieces))
      wall(u,hall.v1,u,hall.v0,F,SPRING+.02,plaster,[{from:hall.v1-way-round,to:hall.v1-way+round,low:F,high:x=>crown(x-hall.v1+way),cuts:bends.map(x=>hall.v1-way+x)}],.5)
      // The other side faces the restaurant, and has its paint and its light.
      wall(room,from,room,to,F,SPRING+.02,side<0?0xcdc2a4:0xd2bf9c,[{from:Math.abs(from-way)-round,to:Math.abs(from-way)+round,low:F,high:x=>crown(x-Math.abs(from-way)),cuts:bends.map(x=>Math.abs(from-way)+x)}],.5,tables)
      for(const [a,b] of [[hall.v1,way+round],[way-round,hall.v0]]){
        box(inner(.04),(a+b)/2,F+.95,.08,a-b,1.9,tile)
        box(inner(.06),(a+b)/2,F+1.94,.13,a-b,.1,moulding)
      }
      // The lining of the niche, and a screen of oak and glass in it with an open doorway.
      const screen=(u+room)/2
      for(let i=0;i<pieces;i++){
        const a=bends[i],b=bends[i+1]
        m.quad(at(u,way+a,crown(a)),at(u,way+b,crown(b)),at(room,way+b,crown(b)),at(room,way+a,crown(a)),moulding)
        // The arch is higher than the ceiling behind it. Without a board one looked over the restaurant at the bricks and roofs of the yard.
        if(Math.max(crown(a),crown(b))>diningTop)for(const [s,t] of [[a,b],[b,a]] as const)
          m.quad(at(room,way+s,Math.min(diningTop,crown(s))-.02),at(room,way+t,Math.min(diningTop,crown(t))-.02),at(room,way+t,crown(t)),at(room,way+s,crown(s)),moulding)
        // Each piece runs a little into the next, or the outer edge would show a notch at every bend.
        const on=(from:number,to:number,rise:number,x:number)=>at(x,way+from+(from-to)*.06,crown(from)+(crown(from)-crown(to))*.06+rise)
        m.beam(on(a,b,.1,inner(.05)),on(b,a,.1,inner(.05)),.12,.26,oak)
        m.beam(on(a,b,-.08,screen),on(b,a,-.08,screen),.16,.16,wood)
      }
      for(const s of [-1,1]){
        m.quad(at(u,way+s*round,F),at(room,way+s*round,F),at(room,way+s*round,F+2.7),at(u,way+s*round,F+2.7),moulding)
        hard(screen,way+s*(door+.08),F+1.4,.2,.16,2.8,wood)
        for(let k=1;k<=3;k++){const x=door+.08+k*(round-door-.1)/3;box(screen,way+s*x,(F+crown(x))/2,.1,.09,crown(x)-F-.05,wood)}
        hard(screen,way+s*(door+round)/2,F+.42,.14,round-door,.84,oak)
        for(let k=0;k<5;k++)box(screen,way+s*(door+.35+k*.62),F+.44,.17,.44,.56,wood)
        for(const h of [F+.88,F+2.02])box(screen,way+s*(door+round)/2,h,.16,round-door,.09,wood)
      }
      box(screen,way,F+2.84,.2,round*2,.16,wood)
      for(const x of [-1.6,0,1.6])box(screen,way+x,(F+2.84+crown(x))/2,.08,.07,crown(x)-F-2.9,wood)
      for(const h of [F+4.2,F+5.6]){const w=round*Math.sqrt(Math.max(0,1-((h-F-2.7)/4.4)**2));box(screen,way,h,.08,w*2,.07,wood)}
      sheet(glass,screen,way-round,screen,way-door,F+.9,F+2.8,0xc9dde0);sheet(glass,screen,way+door,screen,way+round,F+.9,F+2.8,0xc9dde0)
      pave(red,{u0:Math.min(u,room),u1:Math.max(u,room),v0:way-round,v1:way+round},0x6a5a4b,.004)
      sign(side<0?8:9,inner(.12),way,F+3.25,3.1,facing)
      box(inner(.16),(hall.v0+hall.v1)/2,SPRING-.2,.34,hall.v1-hall.v0,.42,moulding)
      box(inner(.1),(hall.v0+hall.v1)/2,SPRING-.62,.2,hall.v1-hall.v0,.12,rib)
      for(const v of [-2.5,-7,-11.2,-14.7,-25.3,-30.4]){
        box(inner(.1),v,(F+1.99+SPRING-.7)/2,.2,.9,SPRING-.7-F-1.99,moulding)
        for(const d of [-.2,.2])box(inner(.215),v+d,(F+2.4+SPRING-1)/2,.03,.12,SPRING-1.4-F-2.4,rib)
        box(inner(.17),v,SPRING-.95,.32,1.08,.26,moulding)
      }
      // Square lamps of grey glass on the pilasters, radiators and plants below them.
      for(const v of [-7,-14.7,-25.3]){
        box(inner(.3),v,F+3.6,.2,.34,.62,steel)
        box(inner(.32),v,F+3.6,.18,.28,.52,glowing,m.glow)
      }
      for(const v of [-4.8,-9.1])has.radiator(fit(m,inner(.16),v,F,facing),1.7)
      for(const v of [-12.9,-24.9+-.35])has.plant(fit(m,inner(.62),v,F),2.1,Math.round(-v*3+side))
      has.bin(fit(m,inner(.45),-30.4,F,facing),'sorted')
    }
    yield
    // North wall: five tall windows over the open way to the trains.
    const arch=rooms.arch
    wall(hall.u0,hall.v0,hall.u1,hall.v0,F,curve,plaster,[
      {from:arch.u0-hall.u0,to:arch.u1-hall.u0,low:F,high:ARCH},
      ...[-2,-1,0,1,2].map(i=>({from:wide+i*2.7-.85,to:wide+i*2.7+.85,low:11.2,high:18.4-Math.abs(i)*1.15,lit:light}))],.75)
    for(let i=-2;i<=2;i++){
      const u=middle+i*2.7,top=18.4-Math.abs(i)*1.15
      for(const d of [-.85,0,.85])frame(u+d,hall.v0+.06,(11.2+top)/2,d?.14:.07,.12,top-11.2)
      for(let h=11.2;h<top+.1;h+=(top-11.2)/7)frame(u,hall.v0+.06,h,1.7,.1,.07)
    }
    for(const [a,b] of [[hall.u0,arch.u0],[arch.u1,hall.u1]])box((a+b)/2,hall.v0+.04,F+.95,b-a,.08,1.9,tile)
    box(middle,hall.v0+.1,ARCH+.95,wide*2,.2,.5,moulding)
    for(const u of [arch.u0,arch.u1])box(u,(arch.v0+arch.v1)/2,(F+ARCH)/2,.02,arch.v1-arch.v0,ARCH-F,moulding)
    flat(m,arch,ARCH,plaster)
    // The signs over the arch lie on the walls, so that nobody sees their backs.
    sign(0,middle,hall.v0+.07,ARCH+.36,6.4,'south')
    // Three brass rings carry pairs of white shades.
    const rings=[-10.6,-20,-29.4]
    for(const v of rings){
      const h=11.4,r=1.75
      box(middle,v,(h+SPRING+RISE)/2,.05,.05,SPRING+RISE-h,brass)
      for(let i=0;i<16;i++){
        const a=Math.PI*i/8,b=Math.PI*(i+1)/8,p=(t:number,y:number):Point=>at(middle+r*Math.cos(t),v+r*Math.sin(t),y)
        m.beam(p(a,h),p(b,h),.09,.16,brass)
        if(i%2)continue
        const [x,,z]=p(a,h)
        m.glow.post([x,h+.12,z],.09,.42,glowing,.2,8)
        m.glow.post([x,h-.5,z],.2,.4,glowing,.09,8)
        if(i%4===0)m.beam(p(a,h),at(middle,v,h+2.2),.03,.03,brass)
      }
      lamp(middle,v,h-.6,17,120)
    }
    yield

    // ---- The long hall across the building
    const northPiers=[-81.4,-77,-72.4,-68.1,-63.8,-59.5,-55.6,-51.7,-47.8,-43.9,-40,-35.9,-31.6,-27.3,-22.8,-18.2,-13.6]
    const southPiers=[-81.4,-76.8,-72.2,-67.6,-63,-57.7,-52.4,-42.6,-37.3,-32,-27.4,-22.8,-18.2,-13.6]
    const between=(piers:readonly number[])=>piers.slice(1).map((b,i)=>[piers[i]+.5,b-.5] as const)
    const low=between(northPiers),fascia=F+3.45
    /** Tall windows to the entrance hall, over the arch. */
    const tall=[-2,-1,0,1,2].map(i=>[middle+i*1.72-.62,middle+i*1.72+.62] as const)
    wall(long.u0,long.v1,long.u1,long.v1,F,LONG,plaster,[{from:arch.u0-long.u0,to:arch.u1-long.u0,low:F,high:ARCH},
      ...tall.map(([a,b])=>({from:a-long.u0,to:b-long.u0,low:10,high:13.2,lit:light}))])
    wall(long.u0,long.v0,long.u1,long.v0,F,LONG,plaster,[...lobbies.map(u=>({from:u-lobby.half-long.u0,to:u+lobby.half-long.u0,low:F,high:LOBBY})),
      ...hallShops.map(({u0,u1})=>({from:u0-long.u0,to:u1-long.u0,low:F,high:fascia})),
      ...low.map(([a,b])=>({from:a-long.u0,to:b-long.u0,low:10.94,high:13.3,lit:light}))])
    for(const [windows,v,base,top] of [[tall,long.v1-.05,10,13.2],[low,long.v0+.05,10.94,13.3]] as const)for(const [a,b] of windows){
      const count=Math.max(2,Math.round((b-a)/.9))
      for(let i=0;i<=count;i++)frame(a+(b-a)*i/count,v,(base+top)/2,.07,.1,top-base)
      for(let h=base;h<=top+.01;h+=(top-base)/3)frame((a+b)/2,v,h,b-a,.1,.07)
    }
    // Fluted pilasters stand between the tall windows, and flat panels lie in the rest of the south wall.
    for(let i=0;i<=5;i++)for(const d of [-.13,0,.13])box(middle+(i-2.5)*1.72,long.v1-.08,11.6,.09,.14,3.4,d?rib:moulding),box(middle+(i-2.5)*1.72+d,long.v1-.05,11.6,.09,.1,3.4,moulding)
    for(const [a,b] of between(southPiers))if(b-a<8){
      box((a+b)/2,long.v1-.04,11,b-a,.08,3.9,rib)
      box((a+b)/2,long.v1-.06,11,b-a-.36,.1,3.54,plaster)
    }
    // Dark bronze runs over the shops, and over it the dark band with the board and the screens.
    box((long.u0+long.u1)/2,long.v0+.1,7.84,long.u1-long.u0,.24,.44,bronze)
    box((long.u0+long.u1)/2,long.v0+.13,9.34,long.u1-long.u0,.26,2.56,0x1d1f21)
    for(let u=long.u0+1.2;u<long.u1;u+=2.4)box(u,long.v0+.265,9.34,.02,.012,2.5,0x34373a)
    box((long.u0+long.u1)/2,long.v0+.16,10.7,long.u1-long.u0,.32,.14,bronze)
    for(const {u0,u1} of hallShops)for(const u of [u0,u1])box(u,long.v0+.14,(F+fascia)/2,.34,.28,fascia-F,bronze)
    yield
    for(const [piers,v,s] of [[northPiers,long.v0,1],[southPiers,long.v1,-1]] as const)for(const u of piers){
      const foot=s>0?10.77:F
      box(u,v+s*.13,(foot+LONG-.9)/2,.86,.26,LONG-.9-foot,s>0?moulding:brick)
      box(u,v+s*.17,LONG-1,1.02,.36,.24,moulding)
      if(s<0)box(u,v+s*.17,F+.25,.96,.34,.5,tile)
    }
    // Dark brick covers the lower south wall between the openings.
    for(const [a,b] of [[long.u0,arch.u0],[arch.u1,long.u1]])box((a+b)/2,long.v1-.05,(F+7.9)/2,b-a,.1,7.9-F,0x6b4d38)
    if(initialLevel.stations==='high'){
      // Return the granite lining around the opening without reducing
      // the clear width of the passage or obscuring the wayfinding panel.
      for(const side of [-1,1]){
        const edge=side<0?arch.u0:arch.u1
        box(edge+side*.13,long.v1-.065,(F+ARCH)/2,.26,.13,ARCH-F,moulding)
        box(edge+side*.24,long.v1-.087,(F+ARCH)/2,.04,.18,ARCH-F,bronze)
        box(edge+side*.13,long.v1-.11,F+.27,.26,.22,.54,tile)
      }
      box(middle,long.v1-.09,ARCH+.026,arch.u1-arch.u0+.52,.18,.052,bronze)
      for(const [a,b] of [[long.u0,arch.u0],[arch.u1,long.u1]]){
        box((a+b)/2,long.v1-.11,7.93,b-a,.22,.12,bronze)
        box((a+b)/2,long.v1-.1,F+.21,b-a,.21,.42,tile)
      }
    }
    flat(m,long,LONG,0xcfc09a)
    // Close concrete beams, and a row of round lamps under them.
    for(let u=long.u0+1.15;u<long.u1;u+=2.3)box(u,(long.v0+long.v1)/2,LONG-.4,.55,long.v1-long.v0,.8,beam)
    yield
    for(let i=0;i<15;i++){
      const u=long.u0+2.3+i*4.6,v=(long.v0+long.v1)/2
      box(u,v,(LONG+11.2)/2,.04,.04,LONG-11.2,steel)
      m.glow.post(at(u,v,10.62),.1,.13,glowing,.2,10)
      m.glow.post(at(u,v,10.75),.2,.13,glowing,.1,10)
      m.post(at(u,v,10.88),.12,.1,steel,.05,8)
      if(i%2)lamp(u,v,10.6,15,80)
    }
    // Way in from the entrance hall, seen from here.
    sign(6,middle,long.v1-.07,ARCH+.36,6.4,'north')
    // The departure board and its clock over the middle doors, and two screens on each side.
    const boardHigh=board.width*HALL_HIGH/WIDE
    box(board.u,board.v-.24,board.y,board.width+.2,.44,boardHigh+.2,steel)
    picture(board.u,board.v,board.y,board.width,boardHigh,'south',[0,0,WIDE,HALL_HIGH])
    box(-53.17,board.v-.24,board.y,1.56,.44,1.56,steel)
    picture(-53.17,board.v,board.y,1.4,1.4,'south',[0,HALL_HIGH,ROW,ROW])
    for(const s of screens){
      box(s.u,s.v-.24,s.y,s.width+.14,.44,s.height+.14,steel)
      const p=(x:number,y:number)=>at(s.u+x*s.width/2,s.v,s.y+y*s.height/2)
      adverts.sheet([p(-1,-1),p(1,-1),p(1,1),p(-1,1)],[0,0,1,0,1,1,0,1])
    }
    lobbies.forEach((u,i)=>sign(i+1,u,long.v0+.22,LOBBY+.02,5.4,'south'))
    yield

    // ---- The lobbies: glass doors slide apart on both sides of a fixed pane
    for(const u of lobbies){
      const {half,front,back}=lobby
      for(const s of [-1,1]){
        sheet(m,u+s*half,front,u+s*half,back,F,LOBBY,0x4b4f50)
        for(let v=front+.7;v<back;v+=1.4){
          box(u+s*(half-.04),v,(F+LOBBY)/2,.09,.09,LOBBY-F,steel)
          sheet(shine,u+s*(half-.02),v+.1,u+s*(half-.02),v+1.3,F+.5,F+2.7,v<-55?0xb7c3c3:0xcfc6b0)
        }
      }
      flat(m,{u0:u-half,u1:u+half,v0:front-.1,v1:back},LOBBY-.03,0xb7b2a4)
      for(const v of [front+.35,back-.3]){
        for(const s of [-1,1]){
          hard(u+s*.62,v,(F+LOBBY)/2,.1,.12,LOBBY-F,steel)
          box(u+s*(half-.06),v,(F+LOBBY)/2,.12,.12,LOBBY-F,steel)
          // Leaves that have slid open.
          hard(u+s*1.02,v+.09,F+1.25,.72,.05,.08,brass)
          box(u+s*1.02,v+.09,F+2.62,.72,.05,.08,steel)
          sheet(glass,u+s*.66,v+.09,u+s*1.38,v+.09,F+.04,F+2.6,0xc9dde0)
        }
        hard(u,v,F+1.05,1.24,.08,.08,brass)
        hard(u,v,F+.14,1.24,.08,.36,steel)
        box(u,v,F+2.72,half*2,.16,.14,steel)
        sheet(glass,u-.6,v,u+.6,v,F+.1,F+2.7,0xc9dde0)
        sheet(glass,u-half,v,u+half,v,F+2.8,LOBBY-.05,0xc9dde0)
      }
      box(u,(front+back)/2,LOBBY-.09,5.4,.16,.07,glowing)
    }
    yield

    // ---- The west end with its arched window, and the way into the shopping hallway
    const west=rooms.west,passage=rooms.post,centre=-44.84
    const westDoors=doors.filter(d=>d.id.startsWith('west-')),eastDoors=doors.filter(d=>d.id.startsWith('east-'))
    const westSky=(x:number)=>10.72+Math.sqrt(Math.max(0,5.4**2-(x-(centre-west.v0))**2))
    wall(west.u0,west.v0,west.u0,west.v1,3.8,WEST,plaster,[
      ...westDoors.map(d=>({from:d.at-d.half-west.v0,to:d.at+d.half-west.v0,low:3.8,high:6.9})),
      {from:centre-5.4-west.v0,to:centre+5.4-west.v0,low:7.8,high:westSky,lit:light}],.6)
    for(let i=0;i<=12;i++){
      const x=-5.4+i*.9,top=westSky(centre+x-west.v0)
      box(west.u0+.06,centre+x,(7.8+top)/2,.1,i%3?.06:.14,top-7.8,bronze)
    }
    for(let h=8.8;h<15.8;h+=1){
      const half=h<10.72?5.4:Math.sqrt(5.4**2-(h-10.72)**2)
      box(west.u0+.06,centre,h,.09,half*2,.07,bronze)
    }
    for(const {at:v,half} of westDoors){
      for(const s of [-1,1])box(west.u0+.05,v+s*(half+.12),5.4,.16,.2,3.1,wood)
      box(west.u0+.05,v,7.02,.16,half*2+.45,.26,wood)
    }
    for(const v of [-50,-44.84,-39.7]){
      box(west.u0+.05,v,5.4,.1,1.9,3.1,wood)
      for(const s of [-1,1])for(let k=0;k<3;k++)box(west.u0+.11,v+s*.45,5+k*.75,.03,.6,.5,amber,shine)
    }
    sign(4,west.u0+.2,centre,7.45,5,'east')
    wall(west.u0,west.v0,west.u1,west.v0,3.8,WEST,plaster,[{from:passage.u0-west.u0,to:passage.u1-west.u0,low:3.8,high:8.35}])
    // A frame of oak round the way into the hallway.
    pave(red,{u0:passage.u0,u1:passage.u1,v0:west.v0-.12,v1:west.v0+.12},0x5a4a3a,.005)
    box((passage.u0+passage.u1)/2,west.v0,8.36,passage.u1-passage.u0+.3,.34,.16,wood)
    for(const u of [passage.u0-.06,passage.u1+.06])box(u,west.v0,(F+8.3)/2,.12,.34,8.3-F,wood)
    wall(west.u0,west.v1,west.u1,west.v1,3.8,WEST,plaster)
    for(const [a,b,v,s] of [[west.u0,passage.u0,west.v0,1],[passage.u1,west.u1,west.v0,1],[west.u0,west.u1,west.v1,-1]] as const)
      box((a+b)/2,v+s*.04,4.95,b-a,.08,2,tile)
    for(const [v,s] of [[west.v0,1],[west.v1,-1]] as const){
      for(const u of [-103.1,-97.2,-92.4,-86.1,-82.8])if(u> -100||s<0||u< -103){
        const foot=s>0&&u>passage.u0-.5&&u<passage.u1+.5?9.5:6
        box(u,v+s*.12,(foot+WEST-1.6)/2,.8,.24,WEST-1.6-foot,moulding)
      }
      box((west.u0+west.u1)/2,v+s*.18,WEST-1.45,west.u1-west.u0,.36,.4,moulding)
      box((west.u0+west.u1)/2,v+s*.1,9.4,west.u1-west.u0,.2,.24,moulding)
      // Blind windows between the pilasters, as the hall is lit from its ends.
      for(const u of [-100.2,-94.8,-89.2,-84.5]){
        const w=u> -86?2:3.2
        box(u,v+s*.05,12.5,w,.1,5,rib)
        box(u,v+s*.08,12.5,w-.4,.12,4.6,plaster)
      }
    }
    // The lintels and side pieces where the halls of different heights and widths meet.
    // Three doorways under three tall windows lead to the long hall.
    const through=(v0:number,v1:number,low:number,high:number)=>(low<F+3?hard:box)(west.u1,(v0+v1)/2,(low+high)/2,.4,v1-v0,high-low,plaster)
    for(const [half,low,high] of [[westWay,F-.1,F+3.35],[1.15,8.7,12.9]] as const){
      const edges=[long.v0,...westWays.flatMap(v=>[v-half,v+half]),west.v1]
      for(let i=0;i<edges.length;i+=2)through(edges[i],edges[i+1],low,high)
    }
    through(long.v0,west.v1,F+3.35,8.7);through(long.v0,west.v1,12.9,WEST)
    for(const v of westWays){
      for(const s of [-1,1])box(west.u1,v+s*(westWay-.03),F+1.65,.5,.1,3.3,wood)
      box(west.u1,v,F+3.36,.52,westWay*2+.3,.2,wood)
      for(const h of [8.7,10.1,11.5,12.9])box(west.u1,v,h,.12,2.3,.08,bronze)
      for(const d of [-1.15,-.38,.38,1.15])box(west.u1,v+d,10.8,.12,.07,4.2,bronze)
      for(const s of [-1,1])box(west.u1+s*.22,v,8.6,.12,2.7,.12,moulding)
    }
    flat(m,west,WEST,0xcfc09a)
    for(let v=west.v0+1.5;v<west.v1;v+=2.6)box((west.u0+west.u1)/2,v,WEST-.35,west.u1-west.u0,.5,.7,beam)
    for(const u of [-98,-88]){
      box(u,centre,(WEST+12)/2,.05,.05,WEST-12,steel)
      m.glow.post(at(u,centre,11.5),.2,.5,glowing,.5,12)
      lamp(u,centre,11.3,17,100)
    }
    // The west end is a room to wait in: benches, heaters, timetables, plants, and pictures between the pilasters.
    const pictures=sheetOf([mural(5),mural(6),timetable('Lähtevät · Avgående · Departures','#14305c',8),poster(['Lounas on katettu','juna ei odota'],'#5a2f22','#f3d9a0',6),
      poster(['Pohjoiseen yöllä','aamiainen on jo pohjoisessa'],'#1f3550','#e9d9a6',7)],2,initialLevel.compact?1024:2048,initialLevel.compact?192:384)
    const wallArt=new Printed(),art=(i:number,u:number,v:number,h:number,w:number,t:number,facing:Facing)=>{
      const s=facing==='south'?1:-1
      box(u,v+s*.09,h,w+.16,.1,t+.16,wood);pictures.hang(wallArt,i,u,v+s*.15,h,w,t,facing)
    }
    art(0,-100.1,west.v0,7.55,4.4,2.3,'south');art(1,-89.4,west.v1,7.55,4.4,2.3,'north');art(2,-87.6,west.v0,5.85,2.6,1.5,'south');art(3,-102,west.v1,6.9,1.5,1.05,'north')
    has.hallBench(fit(m,-100.1,west.v0+.6,floorHeight(-100.1),'south'),3.6,41);has.hallBench(fit(m,-89.4,west.v1-.6,F,'north'),3.6,42)
    if(furnished){
      furnishFloor(m)
      const meet=stalls.find(({kind})=>kind==='clock')
      if(meet){
        const u=(meet.u0+meet.u1)/2,v=(meet.v0+meet.v1)/2,{half,high,wide:face}=clockOnPost
        for(const [facing,du,dv] of [['south',0,1],['north',0,-1],['east',1,0],['west',-1,0]] as const)picture(u+du*half,v+dv*half,floorHeight(u)+high,face,face,facing,[0,HALL_HIGH,ROW,ROW])
      }
    }
    has.radiator(fit(m,-96.7,west.v0+.16,floorHeight(-96.7),'south'),1.4);has.radiator(fit(m,-86.1,west.v1-.16,F,'north'),1.4)
    has.plant(fit(m,-102.8,west.v0+.7,floorHeight(-102.8)),2.2,43);has.plant(fit(m,-83.3,west.v1-.7,F),2.3,44);has.bin(fit(m,-85.2,west.v0+.36,F,'south'),'sorted')
    // Somebody has been waiting here for a while, and somebody else has washed the floor.
    has.wheeledCase(fit(m,-87.2,west.v1-.5,F,'north'),0,0,0x7c2f35);has.wheeledCase(fit(m,-87.2,west.v1-.46,F,'north'),-.52,0,0x2f4a63,.5)
    has.floorWasher(fit(m,-93.6,west.v1-.48,F,Math.PI*1.47))
    for(const [v,s] of [[west.v0,1],[west.v1,-1]] as const)for(const u of s>0?[-97.2]:[-86.1]){box(u,v+s*.34,7.1,.34,.2,.62,steel);box(u,v+s*.36,7.1,.28,.18,.52,glowing,m.glow)}
    sign(7,(passage.u0+passage.u1)/2,west.v0+.12,8.75,4,'south')
    yield

    // ---- The east end towards Rautatientori
    const east=rooms.east
    wall(east.u1,east.v0,east.u1,east.v1,3.6,EAST,brick,eastDoors.map(d=>({from:d.at-d.half-east.v0,to:d.at+d.half-east.v0,low:3.6,high:6.4})))
    for(const v of [east.v0,east.v1]){
      const s=v===east.v0?1:-1
      wall(east.u0,v,east.u1,v,3.6,EAST,plaster)
      for(let u=-11.6;u<5;u+=3.9){
        box(u,v+s*.13,(3.6+EAST)/2,.9,.26,EAST-3.6,brick)
        if(u<1&&s>0){
          sheet(shine,u+.7,v+.06,u+3.2,v+.06,5.1,7.6,warm)
          for(const d of [.7,1.95,3.2])box(u+d,v+.1,6.35,.08,.1,2.6,wood)
        }
      }
    }
    wall(east.u0,long.v0,east.u0,long.v1,F,LONG,plaster,[{from:east.v0-long.v0,to:east.v1-long.v0,low:F,high:EAST}])
    flat(m,east,EAST,0xcfc09a)
    for(let u=-11.6;u<5;u+=2.6)box(u,(east.v0+east.v1)/2,EAST-.25,.5,east.v1-east.v0,.5,beam)
    for(const u of [-9,-1]){
      m.glow.post(at(u,-45,7.6),.16,.4,glowing,.36,12)
      box(u,-45,8.4,.05,.05,.9,steel)
    }
    lamp(-5,-45,7.4,14,80)
    for(const {at:v,half} of eastDoors){
      for(const s of [-1,1]){
        box(5.4,v+s*(half+.07),5.05,.5,.16,2.7,wood)
        // Wooden leaves stand open against the frame.
        box(4.75,v+s*(half+.02),4.95,.9,.06,2.4,oak)
        box(4.75,v+s*(half-.02),5.5,.6,.03,1,amber,shine)
      }
      box(5.4,v,6.48,.5,half*2+.3,.18,wood)
    }
    sign(5,east.u1-.15,-45,7.2,5.2,'west')
    // Along its walls: a bench under the windows, heaters, timetables, free papers and the last ticket machine before the square.
    has.hallBench(fit(m,-9.65,east.v0+.6,floorHeight(-9.65),'south'),2.7,45);has.wheeledCase(fit(m,-7.9,east.v0+.5,floorHeight(-7.9),'south'),0,0,0x3f4a3a,.56)
    has.radiator(fit(m,-5.75,east.v0+.16,floorHeight(-5.75),'south'),1.5);has.rack(fit(m,-3.05,east.v0+.4,floorHeight(-3.05),'south'),[0xe9e4d6,0xd8d2c2,0xc9b34e,0xa8bcc4],46)
    has.radiator(fit(m,-1.85,east.v0+.16,floorHeight(-1.85),'south'),.9)
    has.machine(fit(m,1.85,east.v0+.36,floorHeight(1.85),'south'),0x2f7d56,'tickets',47);has.plant(fit(m,4.3,east.v0+.7,floorHeight(4.3)),2.1,48)
    has.bin(fit(m,-11.05,east.v1-.36,floorHeight(-11.05),'north'),'sorted');has.hallBench(fit(m,1.9,east.v1-.6,floorHeight(1.9),'north'),2.7,49);has.plant(fit(m,4.4,east.v1-.65,floorHeight(4.4)),1.9,50)
    art(2,1.95,east.v1,6.1,2.5,1.45,'north');art(4,-9.65,east.v1,7.4,2.4,1.5,'north')
    yield

    // ---- What the weather leaves inside the doors
    for(const {x} of railFrontage.leaves)wet.add(x,-2.1,0,-1,5,3.6,floorHeight)
    for(const d of westDoors)wet.add(d.from,d.at,1,0,5,3,floorHeight)
    for(const d of eastDoors)wet.add(d.from,d.at,-1,0,5,3.4,floorHeight)
    // Cut flowers stand in buckets before their shop.
    has.flowerBuckets(fit(m,-80.7,long.v0+.42,F,'south'),1.5,61);has.flowerBuckets(fit(m,-76.2,long.v0+.42,F,'south'),1.2,62)
    // ---- Kiosks, counters, benches and ticket machines
    // Boards on the stone inside the doors. They come out when it rains.
    for(const [u,v,yaw] of [[-50.25,-6.6,.12],[-44.85,-6.9,-.2],[-101.5,-44.85,1.4],[2.9,-45,1.75]] as const)has.wetFloor(fit(slippery,u,v,floorHeight(u),yaw))
    const shopWindow=shopGlass(F)
    disposables.push(shopWindow)
    const kiosks=shopRooms(F,3.45,!initialLevel.compact,2.55,0x4a3a28,shopWindow),frames=new Panels(q=>q)
    const place=(u:number,v:number)=>{const {x,z}=hallWorld(u,v);return [x,z] as const}
    function draw({kind,u0,u1,v0,v1,name=0}:Stall,seed:number){
      const u=(u0+u1)/2,v=(v0+v1)/2,w=u1-u0,d=v1-v0,h=floorHeight(u),colour=(counters[name-6]??counters[0])[2]
      if(kind==='corner'||kind==='glass'){
        const [title,trade,tone]=SOUTH[name],corner=kind==='corner',west=u<middle
        const ring=corner?west?[[u1,v0],[u1,v1],[u0,v1],[u0,v0]]:[[u1,v1],[u0,v1],[u0,v0],[u1,v0]]:[[u0,v1-.02],[u0,v0],[u1,v0],[u1,v1-.02]]
        const plan=ring.map(([a,b])=>place(a,b))
        if(corner){
          const front=west?[plan[0],plan[1],plan[2]]:[plan[0],plan[1],plan[2]]
          kiosks.add({name:title,trade,tone,front,back:[plan[3]]})
        }else kiosks.add({name:title,trade,tone,front:plan,back:[]})
        // A base in fluted wood under the glass, and a flat roof.
        const edge=(a:readonly number[],b:readonly number[])=>{
          const across=Math.abs(a[0]-b[0])>.1,n=Math.hypot(a[0]-b[0],a[1]-b[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,out=.06
          const du=across?0:Math.sign(x-u)*out,dv=across?Math.sign(y-v)*out:0,low=corner?.86:.46
          hard(x+du,y+dv,h+low/2,across?n+.1:.07,across?.07:n+.1,low,corner?oak:bronze)
          if(corner&&!initialLevel.compact)for(let k=.06;k<n;k+=.12){const t=k/n;m.post(at(a[0]+(b[0]-a[0])*t+du*1.6,a[1]+(b[1]-a[1])*t+dv*1.6,h+.08),.036,low-.14,oak,.036,6)}
          box(x+du,y+dv,h+low,across?n+.16:.14,across?.14:n+.16,.05,brass)
          box(x+du,y+dv,h+3.5,across?n+.3:.3,across?.3:n+.3,.16,corner?wood:bronze)
        }
        for(let i=0;i<(corner?2:3);i++)edge(ring[i],ring[i+1])
        box(u,v,h+3.5,w,d,.1,corner?wood:steel)
      }else if(kind==='counter'){
        const f=fit(m,u,v-.35,h,'north'),back=fit(m,u,v1+(u<middle?.05:.55),h,'north')
        has.counter(f,w,{ink:colour});has.foodCase(f,-w/4,1.02,w*.38,seed);has.espresso(back,w/2-.8,1,.36)
        back.hard.box(0,0,.3,w,1,.5,colour);has.shelves(back,w-.1,[1.05,1.5,1.95],[colour,0xe9e2d2,0xb98a56,0xc25b45,0x5d8d9c,0xd9b04c],seed,wood)
        for(let k=0;k<Math.floor(w/1.4);k++)has.pendant(f,-w/2+.9+k*1.4,0,3.6,2.25,0x2a2521)
        for(let k=0;k<3;k++)has.stool(f,-w/2+.5+k*.8,.8,colour)
        box(u,v1-.1,h+2.9,w,.16,.7,steel)
        picture(u,v1-.2,h+2.9,5,.47,'north',shopCell(name-6))
        for(const x of [-w/2+.2,w/2-.2])box(u+x,v1-.1,h+1.7,.1,.16,3.4,steel)
      }else if(kind==='bench'){
        if(!inWing(u,v))has.hallBench(fit(m,u,v,h,u<middle?'east':'west'),d,seed)
      }
    }
    for(const [i,s] of stalls.entries())draw(s,i)
    // Six shops between the lobbies, with a window to the hall and one to the platforms.
    let shop=0
    for(const {u0,u1,v0} of hallShops){
      const n=u1-u0>10?2:1
      for(let i=0;i<n;i++){
        const a=u0+(u1-u0)*i/n,b=u0+(u1-u0)*(i+1)/n,[title,trade,tone]=NORTH[shop++%NORTH.length],inside=long.v0-4.1
        kiosks.add({name:title,trade,tone,front:[place(a,long.v0-.02),place(b,long.v0-.02)],back:[place(b,inside),place(a,inside)]})
        kiosks.add({name:title,trade:trade==='cafe'||trade==='bakery'?'sweets':trade,tone,front:[place(a,v0-.2),place(b,v0-.2)],back:[place(b,inside-.05),place(a,inside-.05)],simple:true})
      }
    }
    yield
    const closed=[kiosks.solid(frames,root),frames.finish(root)]
    const first=root.children.length
    closed.push(yield* kiosks.finishing(root))
    shopLight=shopsByDay(root,first)
    disposables.push(...closed.map(dispose=>({dispose})))
    yield

    restaurants=yield* diningRooms(tables,light,lit,disposables)
    root.add(restaurants)
    yield

    // ---- One mesh of each kind
    const stone=hallStone(),ribs=ribbed()
    ribs.wrapS=ribs.wrapT=stone.wrapS
    const [ox,,oz]=at(0,0,0),[ex,,ez]=at(1,0,0)
    const plan:HallGloss={axis:[ex-ox,ez-oz],stone,tile:TILE,passage:ARCH,floor:F,middle,half:wide,from:hall.v0,to:hall.v1,
      clerestory:initialLevel.stations==='high'?low:[],window:{half:bow,low:8.1,arch:12.7,light:outside},rings:{first:rings[2],step:rings[1]-rings[2],height:11.4}}
    const lighting=initialLevel.stations==='high'?vaultedLight(plan,[ox,oz]):undefined,gloss=stoneGloss(plan)
    const paved=polished(roomLight(paint({map:stone}),40,.5,3,.2,light=>{lighting?.(light);gloss(light)},'traced'),stone)
    const plain=roomLight(paint(),40,.56,3,.2,lighting,'traced'),dressed=roomLight(paint({map:ribs}),40,.6,3,.2,lighting,'traced')
    const ink=new MeshBasicMaterial({map:text.map}),hung=new MeshBasicMaterial({map:pictures.map,color:0xd9d2c6}),lamplit=new MeshBasicMaterial({vertexColors:true,side:DoubleSide})
    const clear=paint({transparent:true,opacity:.16,depthWrite:false})
    disposables.push(stone,ribs,plain,paved,dressed,ink,hung,lamplit,clear,text.map,pictures.map,show)
    const mesh=yield* m.meshing(plain,'Asemahallit')
    if(mesh)root.add(mesh)
    red.add(root,plain,'Asemahallien graniitti')
    boards=slippery.add(root,plain,'Märän lattian kyltit')??undefined
    const pavement=floor.hang(root,paved,'Asemahallien lattia')
    const trodden=wet.hang(root,'Asemahallien märkä lattia',disposables)
    const mopped=!furnished?undefined:washedStrip(root,'Asemahallien pesty lattia',washed,disposables)
    const ceiling=vault.hang(root,dressed,'Asemahallin holvi')
    // The paint runs along an ellipse. Neighbouring strips share the
    // normal of the curve even though each has its own texture corners.
    if(ceiling){
      const {normal,position}=ceiling.geometry.attributes
      for(let i=0;i<position.count;i++){
        const {u}=hallLocal(position.getX(i),position.getZ(i))
        const x=(u-middle)/(wide*wide),y=(position.getY(i)-SPRING)/(RISE*RISE),length=Math.hypot(x,y)
        normal.setXYZ(i,plan.axis[0]*x/length,y/length,plan.axis[1]*x/length)
      }
    }
    light.add(root,pane,'Asemahallien ikkunat')
    shine.add(root,lamplit,'Asemahallien valaistut lasit')
    print.hang(root,ink,'Asemahallien kyltit')
    wallArt.hang(root,hung,'Asemahallien kuvat')
    adverts.hang(root,show.material,'Asemahallin mainosnäytöt')
    glass.add(root,clear,'Tuulikaappien lasit')
    m.glow.add(root,lit,'Asemahallien valaisimet')
    // A floor that shows the mirror must never be in it, or the card refuses the whole pass.
    reflected=root.children.filter(child=>child!==pavement&&child!==trodden&&child!==mopped&&child!==restaurants)
    dined=[...reflected,...restaurants?.children.filter(child=>child.name!=='Ravintoloiden lattia')??[]]
    traceIn(root,centralRooms({rings,spring:SPRING}),disposables)
    lamps.push(...m.lamps)
    m.clear();m.glow.clear()
    root.updateMatrixWorld(true)
    ready=true
  }
  function advance(until:number){
    if(ready)return
    job??=build()
    do if(job.next().done){job=undefined;parent.add(root);return}
    while(performance.now()<until)
  }
  function complete(){
    if(ready)return
    job??=build()
    while(!ready)job.next()
    job=undefined
    parent.add(root)
  }
  /** Metres from the halls, seen from above. */
  function away(x:number,z:number){
    const {u,v}=hallLocal(x,z)
    return Math.hypot(Math.max(rooms.west.u0-u,0,u-rooms.east.u1),Math.max(lobby.front-v,0,v))
  }
  return {
    polishedHall(eye:{x:number;y?:number;z:number}){
      if(eye.y===undefined||eye.y<F||eye.y>F+7)return null
      const {u,v}=hallLocal(eye.x,eye.z)
      if(inWing(u,v))return sheltered(eye.x,eye.z,eye.y)&&!outdoors(u,v)&&v> -163.3?wing.floor:null
      if(!ready||!root.visible)return null
      return u<rooms.long.u1&&sheltered(eye.x,eye.z,eye.y)&&!outdoors(u,v)?{floor:floorHeight(u),objects:restaurants?.visible?dined:reflected}:null
    },
    contact(from:Point,x:number,z:number){
      const to=hallLocal(x,z)
      if(to.u<-109||to.u>8||to.v<-183||to.v< -60&&to.u> -81||to.v>1||Math.abs(from[1]-F)>1)return
      // The underpass takes people over at the head of its stairs.
      if(overUnderpass(to.u,to.v))return
      const inside=inWing(to.u,to.v)
      const h=hallFloorAt(to.u,to.v)
      if(h!==undefined&&Math.abs(h-from[1])<.41){
        ;(inside?wing:{complete}).complete()
        return (inside?[wing]:standing()).some(({solid})=>solid.stops(from,x,z))?false:h
      }
      const was=hallLocal(from[0],from[2]),stood=hallFloorAt(was.u,was.v)
      if(stood!==undefined&&Math.abs(stood-from[1])<.1&&!outdoors(was.u,was.v))return false
    },
    surface(x:number,z:number,y:number):Deck|null{
      if(!Number.isFinite(y))return null
      const {u,v}=hallLocal(x,z),h=hallFloorAt(u,v)
      if(h===undefined||Math.abs(h-y)>.6)return null
      const inside=inWing(u,v)
      ;(inside?wing:{complete}).complete()
      return {x,y:h,z,blocked:(inside?[wing]:standing()).some(({solid})=>solid.meets(x,z,h)),kind:'passage',id:'n256259546',object:yard}
    },
    update(eye:{x:number;z:number},clock:number|undefined,night:number,departures?:Departures){
      const d=away(eye.x,eye.z),{u,v}=hallLocal(eye.x,eye.z),until=performance.now()+STEP
      wing.update(u,v,night,until,clock??43200)
      if(!ready&&d<EARLY){
        if(d<AT_ONCE)complete()
        else advance(until)
      }
      root.visible=d<SEEN
      if(restaurants)restaurants.visible=u> -92&&u< -5&&v> -56&&v<14
      if(!ready||!root.visible)return
      outside.lerpColors(day,dusk,Math.min(1,night*1.3)).multiplyScalar(1+(initialLevel.stations==='high'?1.3:1.4)*(1-night))
      // With traced light the eye is open for the hall, and the panes would be blank paper. The floor keeps their full light.
      pane.color.copy(outside).multiplyScalar(initialLevel.passes===3?1-(1-WINDOW)*(1-night):1)
      shopLight?.(night)
      show?.update(clock??43200,night)
      wet.update()
      if(boards)boards.visible=surfaceWater.value>.15
      const now=clock===undefined?720:Math.floor(clock/60)
      if(!text||now===minute&&departures===source)return
      minute=now;source=departures
      const time=clock??43200
      text.draw(platforms.flatMap(p=>departures?.(p,time,2)??[]).sort((a,b)=>a.scheduled-b.scheduled),time)
    },
    dispose(){
      wing.dispose()
      root.removeFromParent()
      root.userData.dispose()
      for(const item of disposables)item.dispose()
    }
  }
}

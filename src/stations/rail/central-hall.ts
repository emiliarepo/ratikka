import {BufferAttribute,CanvasTexture,Color,DoubleSide,MeshBasicMaterial,SRGBColorSpace,type Group,type Material,type MeshBasicMaterial as Lit} from 'three'
import type {Lamp} from '../../render/optics/lamps.js'
import {Batch,group,paint,xyz,type Ink,type Point} from '../../render/mesh.js'
import {doorRow} from '../../town/landmarks/asema/door-leaf.js'
import {doorBays,openBays,railFrontage} from '../../town/landmarks/asema/hall-frontage.js'
import type {Deck} from '../../town/ground/spatial.js'
import {departureBoard as board,doors,floorHeight,hallFloor as F,hallFloorAt,hallLocal,lobbies,lobby,outdoors,rooms,screens,sheltered,stalls,well,
  type Area,type Stall} from '../../town/landmarks/asema/hall-plan.js'
import {terminalPlatforms} from './berths.js'
import {HALL_HIGH,HALL_WIDE as WIDE,ROW,drawDial,drawHallBoard,type Departures} from './departures.js'
import type {Work} from './ground-cuts.js'
import {finish} from './ground-cuts.js'
import {initialLevel} from '../../render/levels.js'
import {roomLight} from '../../render/room-light.js'
import {stoneGloss,vaultedLight,type HallGloss} from './hall-light.js'
import {wideShow} from '../../town/adverts/wide-show.js'
import {slabs,stationPrint} from './slabs.js'
import {StationBatch,glowing} from './station-batch.js'

const yard={x:-200,y:0,z:-100,tx:-Math.sin(.052),tz:-Math.cos(.052)}
const at=(u:number,v:number,h:number):Point=>xyz(yard,u,h,-v)

const plaster=0xe7dabe,moulding=0xefe0b8,rib=0xcdb886,tile=0x2d342d,brick=0x58402f,beam=0xd9caa2,wood=0x4a2f1f,oak=0x7a4f2e
const brass=0xb08a4c,bronze=0x3f352b,steel=0x2b3033,granite=0x7c4338,mat=0x2f3131,blue=0x14305c
const amber=0xf0c877,warm=0xf5dcae
/** Metres between the walls and under the roofs of the halls. */
const SPRING=12.6,RISE=10,LONG=14.2,WEST=17.5,EAST=9.2,ARCH=9,PASSAGE=7.2,LOBBY=7.6,TILE=9.6

type Box=readonly [x:number,y:number,width:number,height:number]
type Facing='north'|'south'|'east'|'west'
// Trades are ours. The real shops change, and their names are trademarks.
const shops:readonly (readonly [name:string,ink:string,goods:number])[]=[
  ['KUKAT · BLOMMOR','#b9e0a5',0x6b9c5c],['LEHDET · TIDNINGAR','#f6d85c',0xc9a83e],['KAHVILA · KAFÉ','#f0cf8c',0x8c5b36],
  ['LEIPOMO · BAGERI','#f6e4bd',0xbb7d4c],['KIRJAT · BÖCKER','#a9cfee',0x3f688c],['EVÄÄT · MATSÄCK','#ffb387',0xb35a38],
  ['LOUNASBAARI · LUNCHBAR','#f0cf8c',0x7b4a2c],['KIOSKI · KIOSK','#f6d85c',0x4d6f55]
]
const signs=['↑  Junat · Tåg · Trains  1–19','↑  Raiteet · Spår  10–19','↑  Raiteet · Spår  5–9','↑  Raiteet · Spår  1–4',
  '←  Asema-aukio · Stationsplatsen','Rautatientori · Järnvägstorget  →','↑  Kaivokatu · Brunnsgatan   Metro  ↓','Kauppakuja · Butiksgränden',
  'Ravintola · Restaurang','Lipunmyynti · Biljetter'] as const
const SIGN=48,NAMES=HALL_HIGH+ROW,SIGNS=NAMES+SIGN*4,HEIGHT=SIGNS+SIGN*5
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
  shops.forEach(([name,ink],i)=>line(name,shopCell(i),'#1b1512',ink))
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

/** A batch whose corners carry places in a picture. */
class Printed extends Batch {
  readonly uv:number[]=[]
  sheet(corners:readonly [Point,Point,Point,Point],uv:readonly number[],ink:Ink=0xffffff){
    this.quad(...corners,ink)
    this.uv.push(...uv)
  }
  hang(root:Group,material:Material,name:string){
    const mesh=this.add(root,material,name)
    mesh?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(this.uv),2))
    return mesh
  }
}

/** Halls of this many metres round the eye are drawn, and built a little earlier. */
const SEEN=120,EARLY=240,AT_ONCE=25
const STEP=1.2
/** The rooms are lit evenly already, so the lamps only add a little warmth below them. */
const SOFT=.15

/** The entrance hall and the long hall of Helsinki Central with their kiosks, signs and lobbies. */
export function centralHall(parent:Group,lit:Lit,lamps:Lamp[],routes:unknown){
  const root=group('Helsingin päärautatieaseman hallit'),m=new StationBatch(),disposables:{dispose():void}[]=[]
  let job:Work<void>|undefined,ready=false,minute=-1,source:Departures|undefined,text:ReturnType<typeof writing>|undefined,show:ReturnType<typeof wideShow>|undefined
  const pane=new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),day=new Color(0xe9f0f2),dusk=new Color(0x1a2633)
  let reflected:Group['children']=[]
  disposables.push(pane)
  const platforms=terminalPlatforms(routes as Parameters<typeof terminalPlatforms>[0])

  function* build():Work<void>{
    const print=new Printed(),adverts=new Printed(),floor=new Printed(),red=new Batch(),vault=new Printed(),light=new Batch(),shine=new Batch()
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
    interface Hole {from:number;to:number;low:number;high:number|((x:number)=>number);lit?:Batch;colour?:Ink}
    /** A wall between two places with openings and windows in it. `x` runs from the first place to the second. */
    function wall(u0:number,v0:number,u1:number,v1:number,low:number,high:number|((x:number)=>number),colour:Ink,holes:readonly Hole[]=[],step=Infinity){
      const length=Math.hypot(u1-u0,v1-v0),p=(x:number,h:number)=>at(u0+(u1-u0)*x/length,v0+(v1-v0)*x/length,h)
      const top=(h:number|((x:number)=>number),x:number)=>typeof h==='number'?h:h(x)
      const edges=[...new Set([0,length,...holes.flatMap(h=>[h.from,h.to]),
        ...Number.isFinite(step)?Array.from({length:Math.floor(length/step)},(_,i)=>i*step):[]])].filter(x=>x>=0&&x<=length).sort((a,b)=>a-b)
      for(let i=1;i<edges.length;i++){
        const a=edges[i-1],b=edges[i],mid=(a+b)/2
        if(b-a<1e-4)continue
        let la=low,lb=low
        const strip=(ha:number,hb:number,into:Batch=m,ink:Ink=colour)=>{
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
    pave(floor,rooms.passage,0x8b8782)
    pave(floor,rooms.corner,0x8b8782)
    pave(red,{...rooms.west,u0:-103.96},0x84483d)
    for(const u of lobbies)pave(red,{u0:u-lobby.half,u1:u+lobby.half,v0:lobby.front-.2,v1:lobby.back},mat)
    // Lines of red granite divide the grey stone. Grey bands cross the red terrazzo of the west end.
    for(const v of [-42.9,-49.3])pave(red,{u0:-82,u1:-13,v0:v-.11,v1:v+.11},granite,.008)
    for(let u=-79;u<-13;u+=6)pave(red,{u0:u-.11,u1:u+.11,v0:-49.19,v1:-43.01},granite,.008)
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
      wall(u,hall.v1,u,hall.v0,F,SPRING+.02,plaster)
      box(inner(.04),(hall.v0+hall.v1)/2,F+.95,.08,hall.v1-hall.v0,1.9,tile)
      box(inner(.06),(hall.v0+hall.v1)/2,F+1.94,.13,hall.v1-hall.v0,.1,moulding)
      box(inner(.16),(hall.v0+hall.v1)/2,SPRING-.2,.34,hall.v1-hall.v0,.42,moulding)
      box(inner(.1),(hall.v0+hall.v1)/2,SPRING-.62,.2,hall.v1-hall.v0,.12,rib)
      for(const v of [-2.5,-7,-15.6-6.2,-24.2,-32.8,-36.8]){
        box(inner(.1),v,(F+1.99+SPRING-.7)/2,.2,.9,SPRING-.7-F-1.99,moulding)
        for(const d of [-.2,.2])box(inner(.215),v+d,(F+2.4+SPRING-1)/2,.03,.12,SPRING-1.4-F-2.4,rib)
        box(inner(.17),v,SPRING-.95,.32,1.08,.26,moulding)
      }
      const arched=(v:number,half:number,low:number,rise:number,glass:Ink,panes:number)=>{
        const top=(x:number)=>low+rise*Math.sqrt(1-(x/half)**2*.86)
        for(let i=0;i<12;i++){
          const a=-half+i*half/6,b=a+half/6
          shine.quad(at(inner(.11),v+a,F+.03),at(inner(.11),v+b,F+.03),at(inner(.11),v+b,top(b)),at(inner(.11),v+a,top(a)),glass)
          m.beam(at(inner(.14),v+a,top(a)+.14),at(inner(.14),v+b,top(b)+.14),.22,.32,wood)
        }
        for(const s of [-1,1])box(inner(.15),v+s*half,(F+top(half)+.3)/2,.24,.34,top(half)+.3-F,wood)
        for(let i=1;i<panes;i++){const x=-half+2*half*i/panes;box(inner(.15),v+x,(F+top(x))/2,.1,i%2?.07:.16,top(x)-F,wood)}
        for(const h of [F+.5,F+2.5,low+.1])box(inner(.15),v,h,.1,half*2,h<F+1?.9:.12,wood)
      }
      arched(-14.4,4.1,F+3.6,2.9,side<0?0xc99a55:0xb99a68,8)
      sign(side<0?8:9,inner(.25),-14.4,F+2.85,3.4,facing)
      // Ticket windows glow yellow under small arches, as they did when all tickets were sold here.
      for(const v of [-28.4])arched(v,2.1,F+2.6,1.4,amber,4)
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
    const long=rooms.long,length=long.u1-long.u0
    const northPiers=[-81.4,-77,-72.4,-68.1,-59.5,-52.1,-43.5,-35.9,-27.3,-22.8,-18.2,-13.6]
    const southPiers=[-81.4,-76.8,-72.2,-67.6,-63,-57.7,-52.4,-42.6,-37.3,-32,-27.4,-22.8,-18.2,-13.6]
    const between=(piers:readonly number[],skip:(u:number)=>boolean)=>piers.slice(1).flatMap((b,i)=>{
      const a=piers[i]
      return b-a<8&&!skip((a+b)/2)?[[a+.55,b-.55] as const]:[]
    })
    const high=between(southPiers,()=>false)
    const low=northPiers.slice(1).flatMap((b,i)=>Math.abs((northPiers[i]+b)/2-board.u)<1?[]:[[northPiers[i]+.55,b-.55] as const])
    wall(long.u0,long.v1,long.u1,long.v1,F,LONG,plaster,[{from:arch.u0-long.u0,to:arch.u1-long.u0,low:F,high:ARCH},
      ...high.map(([a,b])=>({from:a-long.u0,to:b-long.u0,low:9.2,high:12.9,lit:light}))])
    wall(long.u0,long.v0,long.u1,long.v0,F,LONG,plaster,[...lobbies.map(u=>({from:u-lobby.half-long.u0,to:u+lobby.half-long.u0,low:F,high:LOBBY})),
      ...low.map(([a,b])=>({from:a-long.u0,to:b-long.u0,low:11.45,high:13.1,lit:light}))])
    for(const [windows,v,base,top] of [[high,long.v1-.05,9.2,12.9],[low,long.v0+.05,11.45,13.1]] as const)for(const [a,b] of windows){
      const count=Math.round((b-a)/.9)
      for(let i=0;i<=count;i++)frame(a+(b-a)*i/count,v,(base+top)/2,.07,.1,top-base)
      for(let h=base;h<=top+.01;h+=(top-base)/(top-base>2?4:2))frame((a+b)/2,v,h,b-a,.1,.07)
    }
    yield
    for(const [piers,v,s] of [[northPiers,long.v0,1],[southPiers,long.v1,-1]] as const)for(const u of piers){
      box(u,v+s*.13,(F+LONG-.9)/2,.86,.26,LONG-.9-F,brick)
      box(u,v+s*.17,LONG-1,1.02,.36,.24,moulding)
      box(u,v+s*.17,F+.25,.96,.34,.5,tile)
    }
    // Dark brick covers the lower walls between the openings.
    const lower=(v:number,s:number,holes:readonly (readonly [number,number])[])=>{
      let from=long.u0
      for(const [a,b] of [...holes,[long.u1,long.u1] as const]){
        if(a-from>.05)box((from+a)/2,v+s*.05,(F+7.9)/2,a-from,.1,7.9-F,0x6b4d38)
        from=b
      }
      for(const [a,b] of holes.length?[[long.u0,long.u1]]:[])if(s>0)box((a+b)/2,v+s*.1,8.02,b-a,.2,.24,moulding)
    }
    lower(long.v0,1,lobbies.map(u=>[u-lobby.half,u+lobby.half] as const))
    lower(long.v1,-1,[[arch.u0,arch.u1]])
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
      for(const [a,b] of high){
        box((a+b)/2,long.v1-.18,9.12,b-a+.18,.36,.15,moulding)
        box((a+b)/2,long.v1-.09,8.98,b-a,.18,.13,brick)
      }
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
      m.glow.post(at(u,v,10.75),.14,.24,glowing,.3,10)
      m.glow.post(at(u,v,10.99),.3,.22,glowing,.14,10)
      if(i%2)lamp(u,v,10.6,15,80)
    }
    // Way in from the entrance hall, seen from here.
    sign(6,middle,long.v1-.07,ARCH+.36,6.4,'north')
    // The departure board and its clock over the middle doors, and two screens on each side.
    const boardHigh=board.width*HALL_HIGH/WIDE
    box(board.u,board.v-.24,board.y,board.width+.2,.44,boardHigh+.2,steel)
    picture(board.u,board.v,board.y,board.width,boardHigh,'south',[0,0,WIDE,HALL_HIGH])
    box(board.u,board.v-.24,board.y+boardHigh/2+.86,1.56,.44,1.56,steel)
    picture(board.u,board.v,board.y+boardHigh/2+.86,1.4,1.4,'south',[0,HALL_HIGH,ROW,ROW])
    for(const s of screens){
      box(s.u,s.v-.24,s.y,s.width+.14,.44,s.height+.14,steel)
      const p=(x:number,y:number)=>at(s.u+x*s.width/2,s.v,s.y+y*s.height/2)
      adverts.sheet([p(-1,-1),p(1,-1),p(1,1),p(-1,1)],[0,0,1,0,1,1,0,1])
    }
    lobbies.forEach((u,i)=>sign(i+1,u,long.v0+.22,LOBBY+.02,5.4,'south'))
    yield

    // ---- The lobbies: glass doors slide apart on both sides of a fixed pane
    const glass=new Batch()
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

    // ---- The west end with its arched window, and the way into the shopping passage
    const west=rooms.west,passage=rooms.passage,corner=rooms.corner,centre=-44.84
    const westDoors=doors.filter(d=>d.id.startsWith('west')),eastDoors=doors.filter(d=>d.id.startsWith('east'))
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
    wall(west.u0,west.v0,west.u1,west.v0,3.8,WEST,plaster,[{from:passage.u0-west.u0,to:passage.u1-west.u0,low:3.8,high:PASSAGE}])
    wall(west.u0,west.v1,west.u1,west.v1,3.8,WEST,plaster)
    for(const [a,b,v,s] of [[west.u0,passage.u0,west.v0,1],[passage.u1,west.u1,west.v0,1],[west.u0,west.u1,west.v1,-1]] as const)
      box((a+b)/2,v+s*.04,4.95,b-a,.08,2,tile)
    for(const [v,s] of [[west.v0,1],[west.v1,-1]] as const){
      for(const u of [-103.1,-97.2,-92.4,-86.1,-82.8])if(u> -100||s<0||u< -103)
        box(u,v+s*.12,(6+WEST-1.6)/2,.8,.24,WEST-1.6-6,moulding)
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
    wall(west.u1,west.v0,west.u1,west.v1,F,WEST,plaster,[{from:0,to:long.v1-west.v0,low:F,high:12.2}])
    wall(long.u0,long.v0,long.u0,west.v0,F,LONG,plaster)
    flat(m,west,WEST,0xcfc09a)
    for(let v=west.v0+1.5;v<west.v1;v+=2.6)box((west.u0+west.u1)/2,v,WEST-.35,west.u1-west.u0,.5,.7,beam)
    for(const u of [-98,-88]){
      box(u,centre,(WEST+12)/2,.05,.05,WEST-12,steel)
      m.glow.post(at(u,centre,11.5),.2,.5,glowing,.5,12)
      lamp(u,centre,11.3,17,100)
    }
    sign(7,(passage.u0+passage.u1)/2,west.v0+.12,PASSAGE+.4,4,'south')
    for(const u of [passage.u0,passage.u1])wall(u,passage.v0,u,passage.v1,F,PASSAGE,0xe4e1d8)
    wall(corner.u0,corner.v0,corner.u1,corner.v0,F,PASSAGE,0xe4e1d8)
    wall(corner.u0,corner.v1,passage.u0,corner.v1,F,PASSAGE,0xe4e1d8)
    for(const u of [corner.u0,corner.u1])wall(u,corner.v0,u,corner.v1,F,PASSAGE,0xe4e1d8)
    flat(m,{...corner,v1:passage.v1},PASSAGE,0xe9e6dd)
    for(const v of [-52.6,-54.2,-55.8,-57.4])box(-89.8,v,PASSAGE-.2,5.6,.3,.3,0xf4f2ea)
    box(-89.2,-55,PASSAGE-.4,3.4,.14,.08,glowing)
    // A lit shop window closes the view at the end of the passage.
    sheet(shine,-93.6,corner.v0+.04,-87.6,corner.v0+.04,F+.5,F+2.7,warm)
    for(let u=-93.6;u<=-87.5;u+=1.5)box(u,corner.v0+.08,F+1.5,.08,.1,3,steel)
    picture(-90.2,corner.v0+.1,F+3.1,3.4,.32,'south',shopCell(4))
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
    yield

    // ---- Kiosks, counters, benches and ticket machines
    const goods=(u:number,v:number,h:number,w:number,colour:number,seed:number)=>{
      for(let k=0;k<Math.floor(w/.6);k++){
        const t=.16+.2*((k*7+seed*3)%5)/4
        box(u-w/2+.3+k*.6,v,h+t/2,.42,.24,t,[colour,0xe8dcc0,0xc25b45,0x5d8d9c,0xd9b04c][(k*3+seed)%5])
      }
    }
    function draw({kind,u0,u1,v0,v1,name=0}:Stall,seed:number){
      const u=(u0+u1)/2,v=(v0+v1)/2,w=u1-u0,d=v1-v0,h=floorHeight(u),[,,colour]=shops[name]
      if(kind==='kiosk'){
        const r=w/2
        m.solid.post(at(u,v,h),r,1.05,wood,r,8)
        m.post(at(u,v,h+1.05),r+.12,.07,oak,r+.12,8)
        m.post(at(u,v,h+1.13),.02,.01,oak,r+.1,8)
        shine.post(at(u,v,h+1.14),r*.7,1.5,warm,r*.7,8)
        for(let i=0;i<8;i++){
          const a=Math.PI*(i+.5)/4,p=(k:number):Point=>at(u+k*Math.cos(a),v+k*Math.sin(a),h+1.1)
          m.post(p(r-.08),.08,1.6,wood,.08,6)
          const g=Math.PI*i/4
          m.post(at(u+r*.84*Math.cos(g),v+r*.84*Math.sin(g),h+1.13),.2,.24+.12*(i%3),[colour,0xd9b04c,0xc25b45,0xe8dcc0][i%4],.24,7)
        }
        m.post(at(u,v,h+2.62),r+.25,.5,wood,r+.25,8)
        m.post(at(u,v,h+3.12),r+.32,.1,oak,r+.32,8)
        m.post(at(u,v,h+3.22),r+.3,.5,wood,.5,8)
        const flatSide=(r+.25)*Math.cos(Math.PI/8)+.03
        // The corners of an eight-sided post lie on its axes, so signs hang just in front of them.
        for(const [a,b,face] of [[0,1,'south'],[0,-1,'north'],[1,0,'east'],[-1,0,'west']] as const)
          picture(u+a*(flatSide+.2),v+b*(flatSide+.2),h+2.87,2,.3,face,shopCell(name))
      }else if(kind==='glass'){
        const front=v0
        hard(u,v,h+.22,w,d,.44,steel)
        box(u,v,h+3.2,w+.2,d+.2,.62,steel)
        sheet(shine,u0+.08,v1-.1,u1-.08,v1-.1,h+.44,h+2.9,warm)
        for(const k of [.9,1.5,2.1]){
          box(u,v1-.35,h+k,w-.4,.4,.05,oak)
          goods(u,v1-.35,h+k+.03,w-.5,colour,seed+k*10|0)
        }
        box(u,front+.55,h+.78,w-.3,.6,.7,oak)
        goods(u,front+.5,h+1.14,w-.6,colour,seed+5)
        for(let i=0;i<=Math.round(w/1.5);i++)box(u0+w*i/Math.round(w/1.5),front+.04,h+1.65,.07,.08,2.5,steel)
        for(const k of [u0+.04,u1-.04])for(const q of [v0+.04,v,v1-.04])box(k,q,h+1.65,.08,.08,2.5,steel)
        sheet(glass,u0,front+.04,u1,front+.04,h+.44,h+2.9,0xd4e4e6)
        for(const k of [u0+.02,u1-.02])sheet(glass,k,v0,k,v1,h+.44,h+2.9,0xd4e4e6)
        box(u,v,h+2.86,w-.5,.12,.05,glowing,m.glow)
        picture(u,front-.13,h+3.2,4.6,.43,'north',shopCell(name))
      }else if(kind==='counter'){
        hard(u,v,h+.53,w,d,1.06,oak)
        box(u,v,h+1.09,w+.12,d+.12,.07,0xd8d2c4)
        goods(u,v-.1,h+1.13,w-.6,colour,seed)
        box(u,v1-.1,h+2.9,w,.16,.7,steel)
        picture(u,v1-.2,h+2.9,5,.47,'north',shopCell(name))
        box(u,v1-.2,h+2.45,w-.6,.1,.05,glowing,m.glow)
      }else if(kind==='bench'){
        m.solid.whole(()=>{
          hard(u,v,h+.24,w-.3,d-.3,.42,oak)
          hard(u,v,h+.47,w,d,.08,wood)
        })
      }else for(let i=0;i<4;i++)m.solid.whole(()=>{
        const x=u0+w*(i+.5)/4
        hard(x,v,h+.95,.8,d-.1,1.9,0x2f7d56)
        box(x,v1,h+1.32,.56,.05,.44,0xbfe3ea,shine)
        box(x,v1-.01,h+.82,.5,.05,.16,0x15382a)
      })
    }
    for(const [i,s] of stalls.entries()){
      draw(s,i)
      yield
    }

    // ---- One mesh of each kind
    const stone=slabs('#756f64',(i,j)=>129+(i*5+j*3)%7*2,false,9),ribs=ribbed()
    ribs.wrapS=ribs.wrapT=stone.wrapS
    const [ox,,oz]=at(0,0,0),[ex,,ez]=at(1,0,0)
    const plan:HallGloss={axis:[ex-ox,ez-oz],stone,tile:TILE,passage:ARCH,floor:F,middle,half:wide,from:hall.v0,to:hall.v1,
      clerestory:initialLevel.stations==='high'?high:[],window:{half:bow,low:8.1,arch:12.7,light:pane.color},rings:{first:rings[2],step:rings[1]-rings[2],height:11.4}}
    const lighting=initialLevel.stations==='high'?vaultedLight(plan,[ox,oz]):undefined,gloss=stoneGloss(plan)
    const paved=roomLight(paint({map:stone}),40,.5,3,.2,light=>{lighting?.(light);gloss(light)})
    const plain=roomLight(paint(),40,.56,3,.2,lighting),dressed=roomLight(paint({map:ribs}),40,.6,3,.2,lighting)
    const ink=new MeshBasicMaterial({map:text.map}),lamplit=new MeshBasicMaterial({vertexColors:true,side:DoubleSide})
    const clear=paint({transparent:true,opacity:.16,depthWrite:false})
    disposables.push(stone,ribs,plain,paved,dressed,ink,lamplit,clear,text.map,show)
    const mesh=yield* m.meshing(plain,'Asemahallit')
    if(mesh)root.add(mesh)
    red.add(root,plain,'Asemahallien graniitti')
    const pavement=floor.hang(root,paved,'Asemahallien lattia')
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
    adverts.hang(root,show.material,'Asemahallin mainosnäytöt')
    glass.add(root,clear,'Tuulikaappien lasit')
    m.glow.add(root,lit,'Asemahallien valaisimet')
    reflected=root.children.filter(child=>child!==pavement)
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
    finish(job??=build())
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
      if(!ready||!root.visible||eye.y===undefined||eye.y<F||eye.y>F+7)return null
      const {u,v}=hallLocal(eye.x,eye.z)
      return floorHeight(u)===F&&sheltered(eye.x,eye.z,eye.y)&&!outdoors(u,v)?{floor:F,objects:reflected}:null
    },
    contact(from:Point,x:number,z:number){
      const to=hallLocal(x,z)
      if(to.u<-109||to.u>8||to.v<-60||to.v>1||Math.abs(from[1]-F)>1)return
      const h=hallFloorAt(to.u,to.v)
      if(h!==undefined&&Math.abs(h-from[1])<.41){
        complete()
        return m.solid.stops(from,x,z)?false:h
      }
      const was=hallLocal(from[0],from[2]),stood=hallFloorAt(was.u,was.v)
      if(stood!==undefined&&Math.abs(stood-from[1])<.1&&!outdoors(was.u,was.v))return false
    },
    surface(x:number,z:number,y:number):Deck|null{
      if(!Number.isFinite(y))return null
      const {u,v}=hallLocal(x,z),h=hallFloorAt(u,v)
      if(h===undefined||Math.abs(h-y)>.6)return null
      complete()
      return {x,y:h,z,blocked:m.solid.meets(x,z,h),kind:'passage',id:'n256259546',object:yard}
    },
    update(eye:{x:number;z:number},clock:number|undefined,night:number,departures?:Departures){
      const d=away(eye.x,eye.z)
      if(!ready&&d<EARLY){
        if(d<AT_ONCE)complete()
        else advance(performance.now()+STEP)
      }
      root.visible=d<SEEN
      if(!ready||!root.visible)return
      pane.color.lerpColors(day,dusk,Math.min(1,night*1.3)).multiplyScalar(1+(initialLevel.stations==='high'?2.7:1.4)*(1-night))
      show?.update(clock??43200,night)
      const now=clock===undefined?720:Math.floor(clock/60)
      if(!text||now===minute&&departures===source)return
      minute=now;source=departures
      const time=clock??43200
      text.draw(platforms.flatMap(p=>departures?.(p,time,2)??[]).sort((a,b)=>a.scheduled-b.scheduled),time)
    },
    dispose(){
      root.removeFromParent()
      root.userData.dispose()
      for(const item of disposables)item.dispose()
    }
  }
}

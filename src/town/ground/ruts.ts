import {initialLevel} from '../../render/levels.js'
import {MARK_CELL,MARK_SIDE,rutCentre,rutDepth as DEPTH,rutFresh,rutSide as SIDE,rutSpan,ruts,traceRow} from '../../render/ruts.js'
import {trampled} from '../../render/traces.js'
import {cleared} from '../../render/winter-day.js'
import {drift} from '../../core/random.js'
import {list} from '../../core/rc.js'
import {mix} from '../../core/route.js'
import {packedRail} from '../track/points/index.js'
import {lanes} from '../streets/roads/layout.js'
import type {FrontWalk} from '../buildings/shopfronts/pavement.js'
import {DECK,ground,streetsOf,type Street} from '../streets/roads/record.js'
import {deckTops,type DeckTop} from './deck-tops.js'
import {LID,drips,packMarks,slabs,type Mark} from './repairs.js'
import {shelters} from './shelter.js'
import {packWays,trackWays} from './ways.js'
import {SIZE,cellKey,offset,surfaceId,type Levels,type Platform,type Tile} from './spatial.js'

const SCALE=SIDE/rutSpan,RADIUS=rutSpan/2
const data=new Uint8Array(SIDE*traceRow*DEPTH)

/** Darkest at the tyre, fading into the ridge between the wheels. Overlapping paths share the deeper rut. */
function stamp(x:number,z:number,width:number,pressure:number,channel:0|1|2){
  const j0=Math.max(0,Math.ceil(z-width-.5)),j1=Math.min(SIDE-1,Math.floor(z+width-.5))
  const i0=Math.max(0,Math.ceil(x-width-.5)),i1=Math.min(SIDE-1,Math.floor(x+width-.5))
  if(j0>j1||i0>i1)return
  const inv=1/(width*width),peak=255*pressure
  for(let j=j0;j<=j1;j++){
    const dz=j+.5-z,dz2=dz*dz,row=j*SIDE
    for(let i=i0;i<=i1;i++){
      const dx=i+.5-x,depth=1-(dx*dx+dz2)*inv
      if(depth>0){
        const val=peak*depth*depth,k=(row+i)*DEPTH+channel
        if(val>data[k])data[k]=val
      }
    }
  }
}

// One map serves a deck and what runs below it, so it holds what the eye can see: a deck counts only for an eye above it. For every
// sample, the low byte names the highest such deck and the high byte the lowest one overhead.
let cells:Uint16Array|undefined,layers:Uint16Array|undefined,decks:{top:DeckTop;above:boolean}[]=[]
/** Metres between a deck and what counts as below it. */
const BELOW=1.5
const isAbove=(top:DeckTop,{x,y=Infinity,z}:Eye)=>y>top.level(x,z)+.3
function* layDecks(tops:readonly DeckTop[],eye:Eye,west:number,north:number){
  decks=tops.map(top=>({top,above:isAbove(top,eye)}))
  if(!tops.length){layers=undefined;return}
  cells??=new Uint16Array(SIDE*SIDE)
  const map=layers=cells.fill(0),height=({top}:typeof decks[number])=>top.level(eye.x,eye.z)
  const order=decks.map((deck,i)=>({deck,i,y:height(deck)})).filter(({i})=>i<255).sort((a,b)=>a.y-b.y)
  const fill=(i:number,shift:0|8)=>{
    const {outline}=decks[i].top,keep=shift?255:0xff00
    let low=Infinity,high=-Infinity
    for(const [,z] of outline){low=Math.min(low,z);high=Math.max(high,z)}
    const last=Math.min(SIDE-1,(high-north)*SCALE)
    for(let j=Math.max(0,Math.floor((low-north)*SCALE));j<=last;j++){
      const z=north+(j+.5)/SCALE,cuts:number[]=[]
      for(let a=outline.length-1,b=0;b<outline.length;a=b++){
        const [x0,z0]=outline[a],[x1,z1]=outline[b]
        if(z0>z!==z1>z)cuts.push((x0+(z-z0)/(z1-z0)*(x1-x0)-west)*SCALE-.5)
      }
      cuts.sort((a,b)=>a-b)
      for(let n=1;n<cuts.length;n+=2)for(let k=Math.max(0,Math.ceil(cuts[n-1]));k<=Math.min(SIDE-1,cuts[n]);k++)
        map[j*SIDE+k]=map[j*SIDE+k]&keep|i+1<<shift
    }
  }
  for(const {deck,i} of order)if(deck.above){fill(i,0);yield}
  for(const {deck,i} of order.reverse())if(!deck.above){fill(i,8);yield}
}
/** Whether the map holds what lies at this height. `x` and `z` count in metres from its corner. */
function shows(x:number,z:number,height:()=>number|undefined,west:number,north:number){
  const at=layers?.[Math.floor(z*SCALE)*SIDE+Math.floor(x*SCALE)]
  if(!at||x<0||x>=rutSpan)return true
  const y=height()
  if(y===undefined)return true
  const level=(i:number)=>decks[i-1].top.level(west+x,north+z)-BELOW
  return !(at&255&&y<level(at&255)||at>>8&&y>level(at>>8))
}

/** Cover the middles of all samples inside a triangle, whichever way round its corners go. */
function cover(x0:number,z0:number,x1:number,z1:number,x2:number,z2:number,mark:(sample:number)=>void){
  const area=(x1-x0)*(z2-z0)-(z1-z0)*(x2-x0)
  if(!area)return
  const j0=Math.max(0,Math.ceil(Math.min(z0,z1,z2)-.5)),j1=Math.min(SIDE-1,Math.floor(Math.max(z0,z1,z2)-.5))
  const i0=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5)),i1=Math.min(SIDE-1,Math.floor(Math.max(x0,x1,x2)-.5))
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const x=i+.5-x0,z=j+.5-z0,a=(x*(z2-z0)-z*(x2-x0))/area,b=((x1-x0)*z-(z1-z0)*x)/area
    if(a>=0&&b>=0&&a+b<=1)mark(j*SIDE+i)
  }
}

interface Road {street:Street;x:number;z:number;tile?:Tile;joints:Joint[]}
/** The middle of a lane in metres from the street's line, and its share of the traffic in snow. */
interface Lane {mid:number;follow:number}
/** The end of a street whose traffic goes straight on, with its lanes as they stand there. A lane that ends has no traffic left. */
interface Joint {s:number;end:-1|1;y?:number;lanes:readonly Lane[];over?:boolean}
interface Path {x:number;z:number;nx:number;nz:number;width:number}
const fade=(d:number)=>Math.min(1,Math.max(0,d))
/** Metres over which the lanes of a street move from where they meet others to their own places. */
const EASE=24
/** Samples from the middle of a trodden path to its edge. Where pavements are cleared a machine as wide as they are goes along them. */
const WALK=cleared?8:5.75
const smooth=(t:number)=>{const k=fade(t);return k*k*(3-2*k)}

/** How much of the traffic each lane gets in snow, from the right. Cars follow each other, so one lane each way is worn through. */
const FOLLOWED=[1,.55,.34,.22]
/** Every lane of a street at one place. Its rank counts from the right, on its own side of the street. */
const lanesOf=(street:Street,p:ReturnType<Street['at']>)=>{
  const {lines,centre=0}=lanes(street,p)
  return lines.slice(1).map((line,l)=>{
    const back=l<centre,rank=back?l:lines.length-2-l
    return {mid:(line+lines[l])/2,rank,follow:FOLLOWED[rank]??.2,towards:back?-1:1}
  })
}

/** Find where the traffic of one street goes straight on in another. */
function* joinStreets(roads:readonly Road[]){
  const ends=roads.flatMap(road=>([-1,1] as const).map(end=>{
    const s=end<0?0:road.street.length,p=road.street.at(s)
    return {road,end,s,x:road.x+p.x,z:road.z+p.z,p}
  }))
  type End=typeof ends[number]
  /** The busiest lane goes on in the busiest one of the same direction, wherever the kerbs lead them. `share` is how far it moves there. */
  const across=({street,x,z}:Road,p:ReturnType<Street['at']>,others:readonly End[],share:number)=>{
    const found=others.flatMap(b=>{
      const turned=Math.sign(p.nx*b.p.nx+p.nz*b.p.nz)
      return lanesOf(b.road.street,b.p).map(lane=>({...lane,towards:lane.towards*turned,
        mid:(b.x+b.p.nx*lane.mid-x-p.x)*p.nx+(b.z+b.p.nz*lane.mid-z-p.z)*p.nz}))
    })
    return lanesOf(street,p).map(own=>{
      const off=(lane:Lane)=>Math.abs(lane.mid-own.mid)
      const next=found.filter(lane=>lane.towards===own.towards&&lane.rank===own.rank).sort((a,b)=>off(a)-off(b))[0]
      return next?{mid:mix(own.mid,next.mid,share),follow:mix(own.follow,next.follow,share)}:{mid:own.mid,follow:0}
    })
  }
  for(const a of ends){
    yield
    const straight=ends.filter(b=>a.road!==b.road&&b.road.tile&&Math.abs(a.p.nx*b.p.nx+a.p.nz*b.p.nz)>=.93)
    if(a.road.tile){
      // The tiles cut a street where its deck begins, and at every change of its lanes.
      const met=straight.filter(b=>(b.x-a.x)**2+(b.z-a.z)**2<=.1)
      if(met.length)a.road.joints.push({s:a.s,end:a.end,y:a.p.y??met.find(b=>b.p.y!==undefined)?.p.y,lanes:across(a.road,a.p,met,.5)})
      continue
    }
    // The deck of a tram line has its own length. The street may stop short of it or reach onto it.
    const along=(b:End)=>(b.x-a.x)*a.p.nz-(b.z-a.z)*a.p.nx
    const b=straight.find(b=>Math.abs(along(b))<=15&&Math.abs((b.x-a.x)*a.p.nx+(b.z-a.z)*a.p.nz)<=(a.p.left+a.p.right)*.6)
    if(!b)continue
    const s=Math.max(0,Math.min(a.road.street.length,a.s+along(b))),own=a.road.street.at(s)
    a.road.joints.push({s,end:a.end,lanes:across(a.road,own,[b],1),over:true})
    b.road.joints.push({s:b.s,end:b.end,y:own.y,lanes:[]})
  }
}

/** How much of the traffic of the busiest street each rank has. */
const LOAD=[.25,.33,.47,.65,.88,1]
/** The same for bare asphalt, where only studs by the million wear a path that shows. */
const RUBBED=[.1,.12,.18,.25,.42,.58,.85,.95]
/** From 0 to 1: how much of the wear of a street shows at a place on bare ground. The fewer drive there, the more of it is broken. */
const unbroken=(x:number,z:number,load:number)=>mix(smooth((drift(x/19+3.7,z/19-8.3)*.65+drift(x/6.3-5.1,z/6.3+2.9)*.35-.3)*2.6),1,load*load)
/** Metres beside a junction where cars wait, brake and drip. */
const WAITING=22
/** The two paths of a lane in snow at one place, in metres from the street's line: how hard wheels press there, and how wide. The strip
 * between them is rubbed grey. All of it hangs on the place alone, so it runs on where a street is cut, and no two streets are alike. */
interface Worn {mid:number;gauge:number;left:number;right:number;bed:number;wide:number;broad:number
  /** A second pair of paths: how far beside the first, and how hard. Some keep closer to the kerb, and some change lanes. */
  aside:number;few:number}
function wornLane({mid:middle,rank:r,follow,towards}:ReturnType<typeof lanesOf>[number],rank:number,x:number,z:number):Worn{
  const wave=(k:number,metres:number)=>drift(x/metres+17.3*k,z/metres-9.1*k)
  // Where few drive, both directions share the middle of the street. On a cleared one the wheels keep to two bare tracks.
  let mid=middle*(rank<3?.7:1)+(cleared?.8:.9)*(wave(1+r,41)-.5)+(cleared?.34:.3)*(wave(5+r,11)-.5)
  // Now and then a lane closes up with the busier one beside it.
  if(r&&!cleared)mid+=towards*1.7*smooth((wave(9+r,33)-.45)*3)
  const flow=wave(13+r,29),fresh=smooth((wave(17+r,26)-.1)*2)
  const use=follow*mix(smooth((flow-.25)*3),.72+.4*flow,smooth((follow-.5)*2))*(.5+.5*fresh)
  const left=use*(.8+.35*wave(25+r,19)),right=use*(.8+.35*wave(29+r,19))
  if(cleared){
    // Wheels roll it bare, and between them only low slush is left, on a busy street hardly that. How wide changes every few metres, on each
    // side for itself, as no two cars take quite the same line.
    const busy=LOAD[rank]??1,loose=(k:number)=>.35+.08*busy+(.26+.28*busy)*wave(k+r,5),bare=smooth((wave(33+r,17)-.22)*1.8)
    mid+=.4*(wave(53+r,6)-.5)
    return {mid,gauge:.77+.16*(wave(21+r,8)-.5),left:Math.min(1.1,left*1.15),right:Math.min(1.1,right*1.15),bed:use*(.2+.02*busy+(.1+.1*busy)*bare),wide:loose(37),broad:loose(49),
      aside:5*(wave(41+r,31)-.5),few:use*(.2+.6*busy)*smooth((wave(45+r,21)-.3)*2.5)}
  }
  return {mid,gauge:.72+.14*wave(21+r,23),left,right,bed:use*(.4+.22*wave(33+r,13)),wide:.55+.35*wave(37+r,15),broad:.55+.35*wave(37+r,15),aside:0,few:0}
}
const between=(a:Worn,b:Worn,t:number):Worn=>({mid:mix(a.mid,b.mid,t),gauge:mix(a.gauge,b.gauge,t),left:mix(a.left,b.left,t),right:mix(a.right,b.right,t),
  bed:mix(a.bed,b.bed,t),wide:mix(a.wide,b.wide,t),broad:mix(a.broad,b.broad,t),aside:mix(a.aside,b.aside,t),few:mix(a.few,b.few,t)})

// Let a through street keep its wheel marks. Where other traffic crosses it,
// several turns share the snow and leave only a shallow trace.
function* draw(roads:Road[],winter:boolean,west:number,north:number,stops:Walks['stops']=[]){
  // Cars wait, turn out and pass where a tram stands, so their paths blur there.
  const halts=cleared&&winter?stops.flatMap(({d:{points}})=>[points[0],points[points.length>>1],points[points.length-1]]).filter(p=>p).map(p=>({x:p[0]-west,z:p[2]-north})).filter(({x,z})=>Math.min(x,z)>-16&&Math.max(x,z)<rutSpan+16):[]
  const busy=new Map<number,Path[]>()
  const cell=(x:number,z:number)=>Math.floor(x/16)+32*Math.floor(z/16)
  const priority=({street:s}:Road)=>100*s.rank+10*s.lanes+Math.min(s.length,100)/100
  roads.sort((a,b)=>priority(b)-priority(a))
  for(const {street,x,z,tile,joints} of roads){
    const paths:Path[]=[],load=(winter?LOAD:RUBBED)[street.rank]??1
    // Snow keeps the marks of a few cars as well.
    const weight=winter?(load+1)/2:load
    const atEdge=(s:number)=>{
      const p=street.at(s)
      return Math.min(p.x,p.z,SIZE-p.x,SIZE-p.z)<.02
    }
    const start=atEdge(0)||joints.some(({end})=>end<0),end=atEdge(street.length)||joints.some(({end})=>end>0)
    const shown=(s:number,p:ReturnType<Street['at']>)=>
      shows(x+p.x,z+p.z,()=>p.y??joints.find(joint=>Math.abs(joint.s-s)<16&&joint.y!==undefined)?.y??(tile&&ground(tile,p.x,p.z)),west,north)
    // Sample crossing traffic every metre and interpolate between those samples.
    const influence=(s:number)=>{
      const p=street.at(s),a=x+p.x,b=z+p.z
      const width=Math.min(9,(p.left+p.right)/2)
      if(a< -16||b< -16||a>rutSpan+16||b>rutSpan+16||!shown(s,p))return 1
      paths.push({x:a,z:b,nx:p.nx,nz:p.nz,width})
      let clear=1
      for(const h of halts)clear=Math.min(clear,.5+.5*fade((Math.hypot(a-h.x,b-h.z)-7)/8))
      const key=cell(a,b)
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const others=busy.get(key+i+32*j)
        if(!others)continue
        for(const q of others){
          if(Math.abs(p.nx*q.nx+p.nz*q.nz)>.86)continue
          const d=(a-q.x)**2+(b-q.z)**2
          if(d<(q.width+6)**2)clear=Math.min(clear,.16+.84*fade((Math.sqrt(d)-q.width)/6))
        }
      }
      return clear
    }
    // A short street has room for each of its ends only up to its middle, or its tracks would miss those of the next one.
    const ease=Math.min(EASE,street.length/2)
    const running=(s:number,p:ReturnType<Street['at']>)=>lanesOf(street,p).map((lane,l)=>{
      // Outside winter wheels keep to the painted lanes of a street.
      for(const joint of joints)if(winter||joint.over){
        const there=joint.lanes[l],near=smooth(1-Math.abs(s-joint.s)/ease)
        if(there&&near)lane={...lane,mid:mix(lane.mid,there.mid,near),follow:mix(lane.follow,there.follow,near)}
      }
      return lane
    })
    // Tyres rub in a bend as well.
    const waits=(s:number)=>{
      const a=street.at(s-5),nx=a.nx,nz=a.nz,b=street.at(s+5)
      return Math.max(0,(1-nx*b.nx-nz*b.nz)*9,...street.cuts.map(([a,b])=>1-Math.max(a-s,s-b,0)/WAITING))
    }
    let whole=1,drip=0
    let from=1,to=influence(0),behind:Worn[]=[],ahead:Worn[]=[],laid=-1
    for(let s=0;s<street.length;s+=.125){
      if(s%2===0)yield
      if(Number.isInteger(s)){from=to;to=influence(s+1)}
      const p=street.at(s),a=x+p.x,b=z+p.z
      if(a< -p.left-p.right||b< -p.left-p.right||a>rutSpan+p.left+p.right||b>rutSpan+p.left+p.right)continue
      // Where the street reaches onto the deck, it has drawn its lanes already.
      if(!shown(s,p)||joints.some(joint=>joint.over&&(s-joint.s)*joint.end>0))continue
      const ends=fade(Math.min(start?8:s,end?8:street.length-s)/8)
      // A soft tread follows each pavement. A separate channel keeps
      // walkers from cutting across the wheel marks at junctions.
      if(winter&&s%.5===0){
        for(const side of [-1,1]){
          const phase=(street.start+s)*.45+side*2
          const d=side*((side<0?p.left:p.right)+(p.walk??1.35)+.19*Math.sin(phase))
          stamp((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,WALK+.55*Math.sin(phase*.67),ends*.96,1)
          // Footfalls just outside the packed path. Stagger them and
          // let the softer margin swallow some of the impressions.
          const step=d+side*(.57+.12*Math.cos(phase*3)+(s%1===0?.12:-.12))
          stamp((a+p.nx*step)*SCALE,(b+p.nz*step)*SCALE,1.32,ends*(.62+.23*Math.sin(phase*1.7)),1)
        }
      }
      const clear=mix(from,to,s%1)
      if(winter){
        if(s%.25)continue
        // Turning cars wear a crossing too. They smear the paths there into one grey field.
        // On a cleared one they leave hardly anything there.
        const pressure=weight*ends*(cleared?.8+.2*clear:.3+.7*clear),smear=1.9-.9*clear,mixed=cleared?.4*(1-clear):0,last=s-s%2,t=(s-last)/2
        if(laid!==last){
          const wear=(at:number)=>{
            const p=street.at(at)
            return running(at,p).map(lane=>wornLane(lane,street.rank,west+x+p.x,north+z+p.z))
          }
          behind=laid===last-2?ahead:wear(last)
          ahead=wear(last+2)
          laid=last
        }
        for(const [i,wear] of behind.entries()){
          const {mid,gauge,left,right,bed,wide,broad,aside,few}=between(wear,ahead[i]??wear,t)
          const press=(d:number,radius:number,share:number)=>stamp((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,radius*SCALE,Math.min(1,pressure*share),0)
          if(s%.5===0)press(mid,1.65*Math.sqrt(smear),bed*smear+mixed)
          press(mid-gauge,wide*smear,left)
          press(mid+gauge,broad*smear,right)
          if(cleared&&few>.04){
            // Some drive over what lies between two lanes, so it is thinner there as well.
            if(s%.5===0)press(mid+aside,1.9,few*.45)
            for(const side of [-gauge,gauge])press(mid+aside+side,.42*smear,few)
          }
        }
        continue
      }
      if(Number.isInteger(s)){whole=unbroken(west+a,north+b,load);drip=.3+.7*smooth(waits(s))}
      const pressure=weight*ends*clear*whole
      for(const [l,lane] of running(s,p).entries()){
        // Keep right. The passing lane sees fewer wheels.
        const use=lane.rank?.73:1
        const phase=(street.start+s)*.39+(l+1)*4.3,mid=lane.mid+.09*Math.sin(phase*.47)
        for(let side=-1;side<=1;side+=2){
          const d=mid+side*.78
          const depth=pressure*use*(.84+.12*Math.sin(phase+side*.6)+.04*Math.sin(phase*2.7))
          const width=2.24+.38*Math.sin(phase*.76+side)
          stamp((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,width,depth,0)
        }
        // Engines drip between the wheels. Elsewhere so faint a mark in this channel shows nothing.
        if(mended(winter))stamp((a+p.nx*mid)*SCALE,(b+p.nz*mid)*SCALE,1.95,(.35*load+.1*drip)*drip*ends*(.8+.2*Math.sin(phase*.31)),1)
      }
    }
    for(const p of paths){
      const key=cell(p.x,p.z),group=busy.get(key)
      if(group)group.push(p)
      else busy.set(key,[p])
    }
  }
}

type Point={x:number;y?:number;z:number}
type Eye=Point
type Rails=(x:number,z:number,radius:number)=>Iterable<{a:Point;b:Point;s:number;bridge?:boolean}>

/** Metres from the middle of a track within which trams and cars wear down the snow of a cleared street. */
const SWEPT=2.1
/** How far the flange wears down the snow beside a rail, of 255. On High that draws the colour itself, and more than a grey rim would be a brown band. */
const PRESS=initialLevel.compact||cleared?230:88
// Outside winter the footfall channel is free. Lay the concrete and its
// expansion joints there, so they cannot float over the ground or rails.
function* trackWear(winter:boolean,rails:Rails,x:number,z:number,tiles:ReadonlyMap<string,Tile>){
  for(const {a,b,s,bridge} of rails(x,z,RADIUS+2)){
    yield
    if(winter?!shows((a.x+b.x)/2-x+RADIUS,(a.z+b.z)/2-z+RADIUS,()=>a.y,x-RADIUS,z-RADIUS):bridge)continue
    const l=Math.hypot(b.x-a.x,b.z-a.z)
    if(!l)continue
    const dx=(b.x-a.x)/l,dz=(b.z-a.z)/l
    // A grass bed wears along the two rails, without transverse slab joints.
    const cx=(a.x+b.x)*.5,cz=(a.z+b.z)*.5,tile=tiles.get(cellKey(cx,cz))
    const surface=tile&&surfaceId(tile,cx,cz)
    const col=(a.x-x+RADIUS)*SCALE,row=(a.z-z+RADIUS)*SCALE
    const endX=col+dx*l*SCALE,endZ=row+dz*l*SCALE
    // On a cleared street the snow beside a track suffers too.
    const reach=winter&&cleared?SWEPT:1.12,hem=Math.ceil(reach*SCALE)
    const u0=Math.max(0,Math.floor(Math.min(col,endX)-hem)),u1=Math.min(SIDE,Math.ceil(Math.max(col,endX)+hem))
    const v0=Math.max(0,Math.floor(Math.min(row,endZ)-hem)),v1=Math.min(SIDE,Math.ceil(Math.max(row,endZ)+hem))
    for(let v=v0;v<v1;v++)for(let u=u0;u<u1;u++){
      const a=u+.5-col,b=v+.5-row
      const m=(a*dx+b*dz)/SCALE,side=Math.abs(a*dz-b*dx)/SCALE
      if(m<-.035||m>l+.035||side>reach)continue
      const offset=(v*SIDE+u)*DEPTH+1
      if(winter){
        // The flange clears a furrow either side of the crown. A faint
        // pressure across the whole bed keeps prints out of the gauge,
        // well below the threshold for a visible wheel track.
        const pressure=fade(1-Math.abs(side-.5)/.39)
        // Trams brush what stands higher than their floor allows, cars cross it, and salt drips on it. So it is as low and dirty as what
        // lies between the wheels of cars, here more and there less, and thick only in the middle between two tracks.
        const X=(u+.5)/SCALE+x-RADIUS,Z=(v+.5)/SCALE+z-RADIUS
        const rubbed=cleared?fade((SWEPT-side)/.7)*(.08+.19*smooth((drift(X/2.3,Z/2.3)*.6+drift(X/9+31,Z/9)*.4-.3)*2.5)):0
        data[offset-1]=Math.max(data[offset-1],8,Math.round(PRESS*pressure),Math.round(255*rubbed))
        continue
      }
      if(surface===1){
        // No tyre ruts on grass. The red channel gives the lighter
        // swath of the mower down the middle of the track.
        data[offset-1]=Math.max(data[offset-1],Math.round(255*fade((.62-side)*4)))
        data[offset]=Math.max(data[offset],Math.round(255*fade(1-Math.abs(side-.5)/.37)))
        continue
      }
      // Expansion joints belong to the concrete poured into streets.
      // Across setts a full-strength joint reads as a black sleeper.
      const along=(s+m)/4.5,cast=surface===7||surface===24||surface===25
      const joint=cast?fade(1-Math.abs(along-Math.round(along))*18):0
      // The metre-gauge rails collect brake dust and oil. Store a broad
      // shoulder below the joint range so filtering keeps both continuous.
      const rail=fade(1-Math.abs(side-.5)/.43)
      const edge=fade((1.12-side)*3.2),slab=94+12*Math.sin(Math.floor(along)*37)+112*rail
      data[offset]=Math.max(data[offset],Math.round(edge*(slab+joint*23)))
    }
  }
}

const paving=new Set([6,10,11,12,16,19,23])
interface Door extends Point {nx:number;nz:number}
interface Walks {
  entrances:{get(tile:Tile):readonly Door[]|undefined}
  stops:readonly {d:Pick<Platform,'side'|'width'|'points'|'code'>}[]
  fronts:WeakMap<Tile,FrontWalk[]>
}
const loaded=new Map<string,{tile?:Tile;doors?:readonly Door[];fronts?:FrontWalk[]}>()

// Junctions and sidings outside the service routes are drawn from tile
// samples. Clear the same pair of grooves through the snow over them.
function* junctions(x:number,z:number,radius:number){
  for(const {tile} of loaded.values()){
    if(!list(tile?.rails))continue
    for(const row of tile.rails){
      if(!packedRail(row))continue
      const [,points]=row
      for(let i=1;i<points.length;i++){
        const [ax,y,az]=points[i-1],[bx,,bz]=points[i]
        if(Math.min(ax,bx)>x+radius||Math.max(ax,bx)<x-radius||
           Math.min(az,bz)>z+radius||Math.max(az,bz)<z-radius)continue
        yield {a:{x:ax,y,z:az},b:{x:bx,z:bz},s:0}
      }
    }
  }
}

// Follow the normal of a real threshold or the end of a platform out
// to the trodden pavement. Never continue the path across traffic.
function* approaches(tiles:ReadonlyMap<string,Tile>,walks:Walks,west:number,north:number){
  function walk(x:number,z:number,dx:number,dz:number,width:number){
    if(Math.abs(x-west-RADIUS)>RADIUS+6||Math.abs(z-north-RADIUS)>RADIUS+6)return
    for(let i=0;i<14;i++){
      const step=i*.43+.29,a=x+step*dx,b=z+step*dz
      const tile=tiles.get(cellKey(a,b))
      if(!tile||!shows(a-west,b-north,()=>ground(tile,a-tile.x,b-tile.z),west,north))break
      const id=surfaceId(tile,a,b)
      if(id===7||id===8||id===13||id===22||id===24||id===25)break
      const u=(a-west)*SCALE,v=(b-north)*SCALE
      const sway=Math.sin(step*1.1)*.52
      const use=.94-.03*i
      stamp(u-dz*sway,v+dx*sway,width,use,1)
      const foot=(i%2?1:-1)*width*.72
      stamp(u-dz*foot,v+dx*foot,1.26,use*.84,1)
    }
  }
  for(const {tile,doors,fronts} of loaded.values()){
    if(!tile)continue
    if(doors)for(const [i,d] of doors.entries()){
      if(i%16===0)yield
      walk(d.x,d.z,d.nx,d.nz,3.55)
    }
    // On a broad pavement the shortest route from door to door runs
    // along the houses, several metres away from the kerb.
    if(fronts)for(const {wall:[x,z,a,b],entries} of fronts){
      if(Math.min(x,a)>west+rutSpan+6||Math.max(x,a)<west-6||
         Math.min(z,b)>north+rutSpan+6||Math.max(z,b)<north-6)continue
      yield
      const length=Math.hypot(a-x,b-z),tx=(a-x)/length,tz=(b-z)/length
      for(const u of entries)walk(x+tx*u,z+tz*u,-tz,tx,3.55)
      for(let u=0;u<=length;u+=.5){
        const out=1.88+.14*Math.sin(u*.75)
        const X=x+tx*u-tz*out,Z=z+tz*u+tx*out
        const at=tiles.get(cellKey(X,Z))
        if(!at||!paving.has(surfaceId(at,X,Z))||!shows(X-west,Z-north,()=>ground(at,X-at.x,Z-at.z),west,north))continue
        stamp((X-west)*SCALE,(Z-north)*SCALE,5.25,.84,1)
      }
    }
    // The survey stores the road bearing and the crossing length.
    // Start just past each end, on the pedestrian side of the kerb.
    for(const [kind,x,,z,yaw,length] of tile.props)if(kind==='zebra'){
      const dx=-Math.sin(yaw),dz=Math.cos(yaw)
      for(const side of [-1,1])walk(x+side*dx*length*.5,z+side*dz*length*.5,side*dx,side*dz,5.3)
    }
  }
  for(const [i,{d}] of walks.stops.entries()){
    if(i%64===0)yield
    for(const sign of [-1,1]){
      const p=d.points[sign<0?0:d.points.length-1]
      if(!p||Math.abs(p[0]-west-RADIUS)>RADIUS+12||Math.abs(p[2]-north-RADIUS)>RADIUS+12)continue
      const [x,,z]=offset(p,d.side*(1.35+d.width*.5))
      walk(x,z,p[3]*sign,p[4]*sign,4.8)
    }
  }
}
/** In winter there are two channels for all, and wheels and feet at full pressure at once stand for a roof. */
const covered=(k:number)=>{data[k*DEPTH]=data[k*DEPTH+1]=255}
/** Metres from the middle of a track within which no lid lies. */
const TRACKSIDE=1.35
/** The middle of every track around an eye, by the square of the ground, to ask how near one runs. */
function* besideRails(rails:Iterable<{a:Point;b:Point}>){
  const squares=new Map<number,{x:number;z:number;dx:number;dz:number}[]>(),square=(x:number,z:number)=>Math.floor(x/4)*65536+Math.floor(z/4)
  for(const {a,b} of rails){
    const key=square(a.x,a.z),list=squares.get(key),one={x:a.x,z:a.z,dx:b.x-a.x,dz:b.z-a.z}
    if(list)list.push(one)
    else squares.set(key,[one])
    yield
  }
  return ({x,z}:Mark)=>[-4,0,4].every(i=>[-4,0,4].every(k=>(squares.get(square(x+i,z+k))??[]).every(one=>{
    const t=fade(((x-one.x)*one.dx+(z-one.z)*one.dz)/(one.dx**2+one.dz**2||1))
    return Math.hypot(x-one.x-t*one.dx,z-one.z-t*one.dz)>TRACKSIDE
  })))
}
let laid=new Map<string,Tile|undefined>()
/** Only Ultra knows the stones of a street and what was repaired in it. The second lies below the snow. */
const mended=(winter:boolean)=>initialLevel.passes===3&&!winter
function* layMarks(tiles:ReadonlyMap<string,Tile>,x:number,z:number,winter:boolean,rails?:Rails,stops:Walks['stops']=[]){
  const reach=MARK_CELL*MARK_SIDE/2
  laid=new Map()
  for(let i=Math.floor((x-reach)/SIZE);i<=Math.floor((x+reach)/SIZE);i++)for(let k=Math.floor((z-reach)/SIZE);k<=Math.floor((z+reach)/SIZE);k++)
    laid.set(i+'_'+k,tiles.get(i+'_'+k))
  const near=[...rails?.(x,z,reach)??[]]
  yield
  const streets=Array.from(laid.values()).filter(tile=>tile!==undefined)
  yield* packWays(data,streets,x,z,trackWays(near))
  if(winter){
    // Of all that lies in the asphalt only the lids of warm pipes show.
    if(cleared){
      const free=yield* besideRails(near)
      yield* packMarks(data,streets,x,z,free,[],LID)
    }
    return
  }
  const track=[...slabs(near)]
  for(const {d} of stops){
    const [px,,pz]=d.points[0]??[Infinity,0,0]
    if(Math.hypot(px-x,pz-z)<reach*1.5+80)track.push(...drips(d.points))
  }
  yield
  yield* packMarks(data,streets,x,z,yield* besideRails(near),track)
}
let hasTread=false
/** Seconds in which marks appear that were not there before. */
const APPEAR=1.3
/** Note how much of each mark the eye has not seen yet, before this map takes the place of the last one. */
function* unseen(x:number,z:number){
  const last=ruts.image.data!,fresh=rutFresh.value,east=(x-rutCentre.value.x)*SCALE,south=(z-rutCentre.value.y)*SCALE
  for(let j=0;j<SIDE;j++){
    if(j%32===0)yield
    const v=j+south,known=v>=0&&v<SIDE
    for(let i=0,k=j*SIDE*DEPTH;i<SIDE;i++,k+=DEPTH){
      const now=data[k]+data[k+1],u=i+east
      // Half pressed marks would lie where a roof keeps the snow off.
      if(!now||now===510)continue
      const o=(v*SIDE+u)*DEPTH,was=known&&u>=0&&u<SIDE?(last[o]+last[o+1])*(1-last[o+3]/255*(1-fresh)):0
      data[k+3]=255*Math.max(0,1-was/now)
    }
  }
}
function* redraw(tiles:ReadonlyMap<string,Tile>,eye:Eye,winter:boolean,rails?:Rails,walks?:Walks,levels?:Levels){
  const x=Math.round(eye.x),z=Math.round(eye.z),west=x-RADIUS,north=z-RADIUS
  loaded.clear()
  data.fill(0)
  const tops=winter&&levels?deckTops(levels,x,z,RADIUS):[]
  yield* layDecks(tops,eye,west,north)
  const roads:Road[]=[]
  for(let i=Math.floor(west/SIZE);i<=Math.floor((west+rutSpan)/SIZE);i++)
    for(let k=Math.floor(north/SIZE);k<=Math.floor((north+rutSpan)/SIZE);k++){
      const key=i+'_'+k,tile=tiles.get(key)
      loaded.set(key,winter&&tile&&walks?{tile,doors:walks.entrances.get(tile),fronts:walks.fronts.get(tile)}:{tile})
      if(!tile)continue
      const dx=tile.x-west,dz=tile.z-north
      for(const street of streetsOf(tile.streets)){
        if(street.flags&DECK&&!winter)continue
        const [minX,maxX,minZ,maxZ,width]=street.bounds,margin=Math.max(16,width)
        if(dx+maxX<-margin||dx+minX>rutSpan+margin||dz+maxZ<-margin||dz+minZ>rutSpan+margin)continue
        roads.push({street,x:dx,z:dz,tile,joints:[]})
      }
    }
  for(const top of tops)for(const street of top.streets)roads.push({street,x:-west,z:-north,joints:[]})
  yield
  yield* joinStreets(roads)
  yield* draw(roads,winter,west,north,walks?.stops)
  if(winter&&walks)yield* approaches(tiles,walks,west,north)
  // Where many single prints lie, they are a path.
  if(winter)for(const {x,z,share} of trampled(west,north,rutSpan))stamp((x-west)*SCALE,(z-north)*SCALE,2.4,share,1)
  if(rails)yield* trackWear(winter,rails,x,z,tiles)
  if(winter)yield* trackWear(true,junctions,x,z,tiles)
  if(DEPTH>2)yield* shelters(Array.from(loaded.values(),({tile})=>tile).filter(tile=>tile!==undefined),tile=>streetsOf(tile.streets),walks?.stops??[],west,north,{
    round(a,b,radius,share){if(!winter)stamp((a-west)*SCALE,(b-north)*SCALE,radius*SCALE,share,2)},
    roof([a,b,c,d,e,f],y){
      cover((a-west)*SCALE,(b-north)*SCALE,(c-west)*SCALE,(d-north)*SCALE,(e-west)*SCALE,(f-north)*SCALE,k=>{
        if(!winter)data[k*DEPTH+2]=255
        else if(!layers||!(layers[k]&255)||y>decks[(layers[k]&255)-1].top.level(a,b)+1)covered(k)
      })
    }
  })
  if(initialLevel.passes===3)yield* layMarks(tiles,x,z,winter,rails,walks?.stops)
  else laid.clear()
  if(layers)for(let k=0;k<layers.length;k++){
    if(k%16384===0)yield
    if(layers[k]>>8)covered(k)
  }
  if(DEPTH>3)yield* unseen(x,z)
  hasTread=winter
  rutFresh.value=0
  rutCentre.value.set(x,z)
  ruts.image.data!.set(data)
  ruts.needsUpdate=true
}

/** The marks of bare ground, those of a cleared street in snow, and how much of the second the map shows. */
let ends:{bare:Uint8Array;snowy:Uint8Array;share:number;x:number;z:number}|undefined
/** While a whole year goes by the eye stands still. Both maps are drawn once, and then one turns into the other little by little.
 * Without a share the usual map comes back. What was repaired in the road stays, as snow lies on top of it. */
export function wheelYear(share:number|undefined,tiles:ReadonlyMap<string,Tile>,eye:Eye,rails?:Rails,walks?:Walks,levels?:Levels){
  if(share===undefined){
    if(ends){ends=undefined;pending=undefined;loaded.clear();before={x:Infinity,z:Infinity}}
    return
  }
  const last=ruts.image.data!
  if(!ends||Math.hypot(ends.x-eye.x,ends.z-eye.z)>STRAY||[...laid].some(([key,tile])=>tiles.get(key)!==tile)){
    pending=undefined
    const drawn=(winter:boolean)=>{for(const _ of redraw(tiles,eye,winter,rails,walks,levels));return new Uint8Array(last)}
    const snowy=drawn(true)
    ends={snowy,bare:drawn(false),share:0,x:eye.x,z:eye.z}
  }
  rutFresh.value=1
  if(share===ends.share)return
  ends.share=share
  const {bare,snowy}=ends
  for(let k=0,n=SIDE*SIDE*DEPTH;k<n;k+=DEPTH)for(let c=k;c<k+2;c++)last[c]=bare[c]+(snowy[c]-bare[c])*share
  ruts.needsUpdate=true
}

// Build the next map off screen. Swap it together with its centre so no half-drawn tracks appear.
let pending:Generator<void>|undefined
/** The eye may go this far from the middle of the map, in metres, before a new one is drawn. */
const STRAY=12
/** Where the eye was in the last picture. */
let before={x:Infinity,z:Infinity}
/** The street comes from `tiles`, and the decks over it from `levels`. `step` is the time since the last picture. Behind a cover the map is
 * wanted `whole`, all of it in this very picture, and so it is after a cut. Otherwise it takes some, and what is new in it appears slowly. */
export function wheelTracks(tiles:ReadonlyMap<string,Tile>,eye:Eye,winter=false,rails?:Rails,walks?:Walks,levels?:Levels,{step=0,whole=false}={}){
  whole||=Math.hypot(eye.x-before.x,eye.z-before.z)>STRAY
  before={x:eye.x,z:eye.z}
  rutFresh.value=whole?1:Math.min(1,rutFresh.value+step/APPEAR)
  // What was begun may be for the place before the cut. Begin anew.
  if(whole&&pending){pending=undefined;loaded.clear()}
  if(!pending){
    const centre=rutCentre.value
    if(Math.abs(eye.x-centre.x)<=STRAY&&Math.abs(eye.z-centre.y)<=STRAY&&loaded.size&&winter===hasTread){
      let changed=decks.some(({top,above})=>above!==isAbove(top,eye))
      for(const [key,tile] of laid)if(tiles.get(key)!==tile)changed=true
      for(const [key,{tile,doors,fronts}] of loaded)if(tiles.get(key)!==tile||
        winter&&tile&&(walks?.entrances.get(tile)!==doors||walks?.fronts.get(tile)!==fronts))changed=true
      if(!changed)return true
    }
    pending=redraw(tiles,eye,winter,rails,walks,levels)
  }
  const until=performance.now()+.45
  do{
    if(pending.next().done){
      pending=undefined
      if(whole)rutFresh.value=1
      return true
    }
  }while(whole||performance.now()<until)
  return false
}

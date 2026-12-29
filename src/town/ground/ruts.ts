import {rutCentre,rutDepth as DEPTH,rutSide as SIDE,rutSpan,ruts} from '../../render/ruts.js'
import {list} from '../../core/rc.js'
import {packedRail} from '../track/points/index.js'
import {lanes} from '../streets/roads/layout.js'
import type {FrontWalk} from '../buildings/shopfronts/pavement.js'
import {DECK,ground,streetsOf,type Street} from '../streets/roads/record.js'
import {deckTops,type DeckTop} from './deck-tops.js'
import {shelters} from './shelter.js'
import {SIZE,cellKey,offset,surfaceId,type Levels,type Platform,type Tile} from './spatial.js'

const SCALE=SIDE/rutSpan,RADIUS=rutSpan/2
const data=new Uint8Array(SIDE*SIDE*DEPTH)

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
let layers:Uint16Array|undefined,decks:{top:DeckTop;above:boolean}[]=[]
/** Metres between a deck and what counts as below it. */
const BELOW=1.5
const isAbove=(top:DeckTop,{x,y=Infinity,z}:Eye)=>y>top.level(x,z)+.3
function* layDecks(tops:readonly DeckTop[],eye:Eye,west:number,north:number){
  decks=tops.map(top=>({top,above:isAbove(top,eye)}))
  if(!tops.length){layers=undefined;return}
  const map=layers=new Uint16Array(SIDE*SIDE),height=({top}:typeof decks[number])=>top.level(eye.x,eye.z)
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
/** The end of a street whose traffic goes straight on. On a deck of line 12 the lanes start out where the lanes of the street left off. */
interface Joint {s:number;end:-1|1;y?:number;lanes?:number[]}
interface Path {x:number;z:number;nx:number;nz:number;width:number}
const fade=(d:number)=>Math.min(1,Math.max(0,d))
/** Metres over which the lanes of a deck move from those of the street to their own. */
const EASE=24
const smooth=(t:number)=>{const k=fade(t);return k*k*(3-2*k)}

/** Find where the traffic of one street goes straight on in another. */
function* joinStreets(roads:readonly Road[]){
  const ends=roads.flatMap(road=>([-1,1] as const).map(end=>{
    const s=end<0?0:road.street.length,p=road.street.at(s)
    return {road,end,s,x:road.x+p.x,z:road.z+p.z,p}
  }))
  for(const a of ends){
    yield
    const long=!a.road.tile
    for(const b of ends){
      const dx=b.x-a.x,dz=b.z-a.z,same=a.p.nx*b.p.nx+a.p.nz*b.p.nz
      if(a.road===b.road||Math.abs(same)<.93)continue
      if(!long){
        // The tiles cut a street where its deck begins, and at every change of its lanes.
        if(!b.road.tile||dx*dx+dz*dz>.1)continue
        a.road.joints.push({s:a.s,end:a.end,y:a.p.y??b.p.y})
        break
      }
      // The deck of a tram line has its own length. The street may stop short of it or reach onto it.
      const along=dx*a.p.nz-dz*a.p.nx,aside=dx*a.p.nx+dz*a.p.nz
      if(!b.road.tile||Math.abs(along)>15||Math.abs(aside)>(a.p.left+a.p.right)*.6)continue
      const s=Math.max(0,Math.min(a.road.street.length,a.s+along)),own=a.road.street.at(s),{lines}=lanes(b.road.street,b.p)
      const mids=lines.slice(1).map((line,i)=>{
        const mid=(line+lines[i])/2
        return (b.x+b.p.nx*mid-a.road.x-own.x)*own.nx+(b.z+b.p.nz*mid-a.road.z-own.z)*own.nz
      })
      a.road.joints.push({s,end:a.end,lanes:mids.sort((a,b)=>a-b)})
      b.road.joints.push({s:b.s,end:b.end,y:own.y})
      break
    }
  }
}

// Let a through street keep its wheel marks. Where other traffic crosses it,
// several turns share the snow and leave only a shallow trace.
function* draw(roads:Road[],winter:boolean,west:number,north:number){
  const busy=new Map<number,Path[]>()
  const cell=(x:number,z:number)=>Math.floor(x/16)+32*Math.floor(z/16)
  const priority=({street:s}:Road)=>100*s.rank+10*s.lanes+Math.min(s.length,100)/100
  roads.sort((a,b)=>priority(b)-priority(a))
  for(const {street,x,z,tile,joints} of roads){
    const paths:Path[]=[],load=[.25,.33,.47,.65,.88,1][street.rank]??1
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
    let from=1,to=influence(0)
    for(let s=0;s<street.length;s+=.125){
      if(s%2===0)yield
      if(Number.isInteger(s)){from=to;to=influence(s+1)}
      const p=street.at(s),a=x+p.x,b=z+p.z
      if(a< -p.left-p.right||b< -p.left-p.right||a>rutSpan+p.left+p.right||b>rutSpan+p.left+p.right)continue
      // Where the street reaches onto the deck, it has drawn its lanes already.
      if(!shown(s,p)||joints.some(joint=>joint.lanes&&(s-joint.s)*joint.end>0))continue
      const {lines,centre}=lanes(street,p)
      const eased=joints.map(({s:at,lanes})=>({lanes,share:smooth(1-Math.abs(s-at)/EASE)}))
      const ends=fade(Math.min(start?8:s,end?8:street.length-s)/8)
      // A soft tread follows each pavement. A separate channel keeps
      // walkers from cutting across the wheel marks at junctions.
      if(winter&&s%.5===0){
        for(const side of [-1,1]){
          const phase=(street.start+s)*.45+side*2
          const d=side*((side<0?p.left:p.right)+(p.walk??1.35)+.19*Math.sin(phase))
          stamp((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,5.75+.55*Math.sin(phase*.67),ends*.96,1)
          // Footfalls just outside the packed path. Stagger them and
          // let the softer margin swallow some of the impressions.
          const step=d+side*(.57+.12*Math.cos(phase*3)+(s%1===0?.12:-.12))
          stamp((a+p.nx*step)*SCALE,(b+p.nz*step)*SCALE,1.32,ends*(.62+.23*Math.sin(phase*1.7)),1)
        }
      }
      const pressure=weight*ends*(from+(to-from)*(s%1))
      for(let l=1;l<lines.length;l++){
        // Keep right. The passing lane sees fewer wheels.
        const use=l===lines.length-1||centre!==undefined&&l===1?1:.73
        const phase=(street.start+s)*.39+l*4.3
        let mid=(lines[l-1]+lines[l])/2
        for(const {lanes,share} of eased)if(share&&lanes?.length){
          const own=mid
          mid+=share*((lanes.length===lines.length-1?lanes[l-1]:lanes.reduce((a,b)=>Math.abs(b-own)<Math.abs(a-own)?b:a))-mid)
        }
        mid+=.09*Math.sin(phase*.47)
        for(let side=-1;side<=1;side+=2){
          const d=mid+side*.78
          // In snow other cars cut their own, shallower path a little to one side.
          if(winter&&s%.25===0){
            const o=d+.32*Math.sin((street.start+s)*.083+l*2.1)+.13*Math.sin(phase*.61+side)
            stamp((a+p.nx*o)*SCALE,(b+p.nz*o)*SCALE,1.55+.3*Math.sin(phase*.53),pressure*use*(.28+.1*Math.sin((street.start+s)*.19+l)),0)
          }
          const depth=pressure*use*(.84+.12*Math.sin(phase+side*.6)+.04*Math.sin(phase*2.7))
          const width=2.24+.38*Math.sin(phase*.76+side)
          stamp((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,width,depth,0)
        }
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
    const u0=Math.max(0,Math.floor(Math.min(col,endX)-5)),u1=Math.min(SIDE,Math.ceil(Math.max(col,endX)+5))
    const v0=Math.max(0,Math.floor(Math.min(row,endZ)-5)),v1=Math.min(SIDE,Math.ceil(Math.max(row,endZ)+5))
    for(let v=v0;v<v1;v++)for(let u=u0;u<u1;u++){
      const a=u+.5-col,b=v+.5-row
      const m=(a*dx+b*dz)/SCALE,side=Math.abs(a*dz-b*dx)/SCALE
      if(m<-.035||m>l+.035||side>1.12)continue
      const offset=(v*SIDE+u)*DEPTH+1
      if(winter){
        // The flange clears a furrow either side of the crown. A faint
        // pressure across the whole bed keeps prints out of the gauge,
        // well below the threshold for a visible wheel track.
        const pressure=fade(1-Math.abs(side-.5)/.39)
        data[offset-1]=Math.max(data[offset-1],8,Math.round(230*pressure))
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
let hasTread=false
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
  yield* draw(roads,winter,west,north)
  if(winter&&walks)yield* approaches(tiles,walks,west,north)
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
  if(layers)for(let k=0;k<layers.length;k++){
    if(k%16384===0)yield
    if(layers[k]>>8)covered(k)
  }
  hasTread=winter
  rutCentre.value.set(x,z)
  ruts.image.data!.set(data)
  ruts.needsUpdate=true
}

// Build the next map off screen. Swap it together with its centre so no half-drawn tracks appear.
let pending:Generator<void>|undefined
/** The street comes from `tiles`, and the decks over it from `levels`. */
export function wheelTracks(tiles:ReadonlyMap<string,Tile>,eye:Eye,winter=false,rails?:Rails,walks?:Walks,levels?:Levels){
  if(!pending){
    const centre=rutCentre.value
    if(Math.abs(eye.x-centre.x)<=12&&Math.abs(eye.z-centre.y)<=12&&loaded.size&&winter===hasTread){
      let changed=decks.some(({top,above})=>above!==isAbove(top,eye))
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
      return true
    }
  }while(performance.now()<until)
  return false
}

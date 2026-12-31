import {drift,random} from '../../core/random.js'
import {lanes} from '../streets/roads/layout.js'
import {CUT_LANES,DECK,ONEWAY,open,streetsOf,type Street} from '../streets/roads/record.js'
import {SPREAD,shelf,turned} from './shelf.js'
import {surfaceId,type Tile} from './spatial.js'

/** What lies in the asphalt of a street, in the order in which one lies on the other: the concrete that a track is cast in, new asphalt in a
 * straight cut, a net of cracks where heavy wheels brake, what engines drip where cars wait, the joint between two strips of the paver, bitumen
 * over a crack, a crack that nobody closed yet, an iron lid and the grate of a gully. */
export const SLAB=1,PATCH=2,NET=3,OIL=4,SEAM=5,SEAL=6,CRACK=7,LID=8,GULLY=9
export interface Mark {
  kind:number
  /** Its middle in the world, and the way along the street. */
  x:number;z:number;tx:number;tz:number
  /** Half its size along the street and across it. */
  long:number;wide:number
  /** Its brightness as a share of the old road's. A slab says here whether it begins with a joint. */
  tone:number
  /** From 0 to 1, for what else differs from one to the next. */
  seed:number
  /** Years since somebody made it. */
  age:number
  /** Metres that it lies below the road around it. What stands proud is below 0. */
  deep:number
}
type Place=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'>&{streets?:unknown;props?:readonly (readonly unknown[])[];buildings?:readonly {rings:readonly (readonly (readonly (readonly number[])[])[])[]}[]}
/** Asphalt of a carriageway and of a pavement, and granite setts, by the numbers of the compiler. */
const CARRIAGEWAY=7,PAVEMENT=23,SETTS=22
/** The iron lid, and the gully with its frame, in metres from the middle. */
const LID_REACH=.3,GULLY_REACH=.24
/** Metres from the edge of the lanes within which the kerb of a street stands. */
const BESIDE=4

const hash=(x:number,z:number)=>{
  const h=Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663)
  return Math.imul(h^h>>>13,1274126177)
}

/** How bright asphalt is after so many years, as a share of what it becomes in the end. It is laid black, and tyres and sun wear it grey. */
const worn=(years:number)=>.5+.5*(1-Math.exp(-years/7))
/** Filled ground settles for some years. A hand's width of new asphalt may stand a little proud before that. */
const settled=(years:number,lot:number)=>(1-Math.exp(-years/4))*(.003+.011*lot)-.002

/** Everything on one street. Most of it is calm: something new every 20 to 60 metres, closer where the road is tired. */
function streetMarks(tile:Place,street:Street,out:Mark[]){
  if(street.flags&DECK||street.rank>7)return
  for(const [a,b] of open(street,CUT_LANES)){
    if(b-a<9)continue
    const first=street.at(a),rand=random(hash(tile.x+first.x,tile.z+first.z))
    rand()
    const tired=(s:number)=>{
      const p=street.at(s)
      return drift((tile.x+p.x)/170+3.7,(tile.z+p.z)/170-8.1)
    }
    /** A box from `s` over `length` metres, `off` metres right of the line. A straight box leaves a bend, so there it has to be short. */
    const lay=(kind:number,s:number,length:number,off:number,width:number,tone:number,age=0,deep=0)=>{
      const p=street.at(s),q=street.at(s+length)
      if(length>4&&p.nx*q.nx+p.nz*q.nz<1-.32/length**2)return false
      const m=street.at(s+length/2),x=(p.x+p.nx*off+q.x+q.nx*off)/2,z=(p.z+p.nz*off+q.z+q.nz*off)/2
      out.push({kind,x:tile.x+x,z:tile.z+z,tx:m.nz,tz:-m.nx,long:length/2,wide:width/2,tone,seed:rand(),age,deep})
      return true
    }
    const asphalt=(s:number,off:number,reach:number,kind=CARRIAGEWAY)=>{
      const p=street.at(s)
      return [[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].every(([u,v])=>{
        const x=p.x+p.nx*(off+u*reach)+p.nz*v*reach,z=p.z+p.nz*(off+u*reach)-p.nx*v*reach
        return x>=0&&z>=0&&x<192&&z<192&&surfaceId(tile,tile.x+x,tile.z+z)===kind
      })
    }
    // Busy streets are laid again sooner. All that lies in one is younger than the street.
    const laid=4+(street.rank>4?14:26)*rand()
    /** Somebody dug here and filled it up. Its stones come from another quarry, so an old one may be paler than the road. */
    const dug=(s:number,length:number,off:number,width:number)=>{
      const age=laid*rand()**1.5
      return lay(PATCH,s,length,off,width,worn(age)/worn(laid)*(.9+.3*rand()),age,settled(age,rand()))
    }
    // The paver runs once each way. Its joint keeps clear of the middle, where the paint lies.
    const {lines:kerbs}=lanes(street,street.at((a+b)/2)),beside=(rand()<.5?-1:1)*(.16+.2*rand())
    const joint=(lines:readonly number[],l:number)=>(lines[l]??NaN)+(l>0&&l<lines.length-1?beside:0)
    if(street.rank>0)for(let l=1;l<kerbs.length-1;l++)for(let s=a;s<b-2;){
      const length=[44,22,11,5].find(length=>{
        const long=Math.min(length,b-s)
        return lay(SEAM,s,long,joint(lanes(street,street.at(s+long/2)).lines,l),.03,1,laid)
      })
      s+=length??5
    }
    // Years later one lane gets a new surface, and the other one does not.
    if(street.rank>0)for(let l=0;l<kerbs.length-1;l++)for(let s=a+30*rand()-15;s<b-8;){
      const from=Math.max(a,s),length=Math.min(b-from,22+58*rand()),{lines}=lanes(street,street.at(from+length/2)),left=joint(lines,l),right=joint(lines,l+1),age=laid*(.2+.8*rand()),tone=Math.max(.7,worn(age)/worn(laid))*(rand()<.6?.9+.08*rand():1.05+.12*rand())
      if(rand()<.55&&right-left>2.2)[1,.6,.35].some(share=>lay(PATCH,from,length*share,(left+right)/2,right-left-.04,tone,age,-.003))
      s=from+length+8+44*rand()
    }
    for(let s=a+2+18*rand();s<b-3;s+=(52-26*tired(s))*(.6+.8*rand())){
      const p=street.at(s),{lines}=lanes(street,p),l=Math.floor(rand()*(lines.length-1)),left=lines[l],pitch=lines[l+1]-left,pick=rand(),room=b-s-1
      if(pick<.36){
        // A trench along the street, for a pipe or a cable.
        const length=Math.min(room,5+11*rand())
        dug(s,length,left+pitch*(.2+.6*rand()),.65+.35*rand())
      }else if(pick<.74){
        const length=Math.min(room,1.1+2.3*rand())
        dug(s,length,left+pitch*(.3+.4*rand()),1+.9*rand())
      }else{
        // A trench across, from one kerb to the middle or to the other one.
        const whole=rand()<.35,side=rand()<.5,from=side||whole?-p.left:0,to=side&&!whole?0:p.right
        dug(s,.6+.4*rand(),(from+to)/2,to-from)
      }
    }
    // Where wheels brake year after year the ground gives way, and the road breaks into a net.
    const broken=(s:number,length:number,off:number)=>{if(s>a&&s+length<b)lay(NET,s,length,off,.7+.5*rand(),1,laid,.004+.01*rand())}
    // Cars wait at a stop line, and drip there.
    for(const [,at,sign] of street.marks){
      const {lines,centre=0}=lanes(street,street.at(at)),s=sign>0?at-13:at+1
      if(s<a||s+12>b)continue
      for(let l=0;l<lines.length-1;l++)if(street.flags&ONEWAY||l<centre===sign<0){
        const mid=(lines[l]+lines[l+1])/2
        lay(OIL,s,12,mid,1.1,.6+.25*rand())
        if(laid>9&&rand()<.6)broken(sign>0?at-1.5-4*rand():at+1.5,2+2.5*rand(),mid+(rand()<.5?-.78:.78))
      }
    }
    if(laid>9)for(let s=a+50*rand();s<b-6;s+=40+60*rand()){
      const {lines}=lanes(street,street.at(s)),outer=rand()<.5?0:lines.length-2
      if(rand()<tired(s)*1.1)broken(s,1.5+3.5*rand(),(lines[outer]+lines[outer+1])/2+(rand()<.5?-.78:.78))
    }
    // Where two strips of asphalt meet, the joint opens first. Frost breaks the rest across.
    for(let s=a+12*rand();s<b-6;s+=14+30*rand()){
      const {lines}=lanes(street,street.at(s)),worn=tired(s)
      if(rand()>worn*1.1)continue
      const i=lines.length>2?1+Math.floor(rand()*(lines.length-2)):Math.floor(rand()*2)
      lay(rand()<.6?SEAL:CRACK,s,Math.min(b-s-1,6+13*rand()),joint(lines,i)+(rand()-.5)*.2,.05+.05*rand(),1,laid*.6*rand(),-.002)
    }
    for(let s=a+5+20*rand();s<b-2;s+=17+34*rand()){
      const p=street.at(s),{lines}=lanes(street,p)
      if(rand()>tired(s)*1.05)continue
      const l=Math.floor(rand()*(lines.length-1)),whole=rand()<.75,from=whole?-p.left+.2:lines[l],to=whole?p.right-.2:lines[l+1]
      // It runs across, so its length lies the other way.
      const x=p.x+p.nx*(from+to)/2,z=p.z+p.nz*(from+to)/2
      out.push({kind:rand()<.55?SEAL:CRACK,x:tile.x+x,z:tile.z+z,tx:p.nx,tz:p.nz,long:(to-from)/2,wide:.022+.024*rand(),tone:1,seed:rand(),age:laid*.6*rand(),deep:-.002})
    }
    for(let s=a+3+22*rand();s<b-1.5;s+=24+34*rand()){
      const {lines}=lanes(street,street.at(s)),l=Math.floor(rand()*(lines.length-1)),off=(lines[l]+lines[l+1])/2+(rand()-.5)*.5
      const paved=asphalt(s,off,LID_REACH+.15)
      if(!paved&&!asphalt(s,off,LID_REACH+.15,SETTS))continue
      if(paved&&rand()<.35)dug(s-.62,1.24,off,1.24)
      lay(LID,s-LID_REACH,2*LID_REACH,off,2*LID_REACH,1)
    }
    // Cables lie below the pavement, and somebody digs for them more often than for a pipe in the road.
    for(const side of [-1,1])for(let s=a+3+24*rand();s<b-4;s+=16+34*rand()){
      const length=Math.min(b-s-.5,1.4+10*rand()**2),wide=.45+.5*rand(),out=.75+1.5*rand(),off=(at:number)=>{const p=street.at(at);return side*((side<0?p.left:p.right)+out)}
      if([0,.25,.5,.75,1].every(t=>asphalt(s+length*t,off(s+length*t),wide/2+.12,PAVEMENT)))dug(s,length,off(s+length/2),wide)
    }
    if(street.rank>1)for(const side of [-1,1])for(let s=a+4+26*rand();s<b-2;s+=34+24*rand()){
      const p=street.at(s),edge=(side<0?p.left:p.right)-GULLY_REACH-.12,kind=[CARRIAGEWAY,SETTS].find(kind=>asphalt(s,side*edge,GULLY_REACH+.04,kind))
      if(kind===undefined)continue
      // Water runs to the kerb, and the kerb may stand further out than the lanes reach.
      const out=Array.from({length:BESIDE*10},(_,i)=>i/10).find(more=>!asphalt(s,side*(edge+more+.1),GULLY_REACH+.04,kind))??0
      lay(GULLY,s-GULLY_REACH,2*GULLY_REACH,side*(edge+out),2*GULLY_REACH,1)
    }
  }
}
/** Drives and car parks are mended piece by piece too, along the houses that they belong to. */
function driveMarks(tile:Place,out:Mark[]){
  const walls=(tile.buildings??[]).flatMap(({rings})=>{
    let best=6,wall:readonly [x:number,z:number,tx:number,tz:number]|undefined
    const ring=rings[0]?.[0]??[]
    ring.forEach(([x=0,z=0],i)=>{
      const [u=0,v=0]=ring[(i+1)%ring.length]??[],l=Math.hypot(u-x,v-z)
      if(l>best){best=l;wall=[(x+u)/2,(z+v)/2,(u-x)/l,(v-z)/l]}
    })
    return wall?[wall]:[]
  })
  if(!walls.length)return
  const lanes=streetsOf(tile.streets).filter(s=>s.rank>0).flatMap(s=>Array.from({length:Math.ceil(s.length/4)+1},(_,i)=>{
    const p=s.at(Math.min(s.length,i*4))
    return [tile.x+p.x,tile.z+p.z,Math.max(p.left,p.right)+3.5] as const
  }))
  for(let i=0;i<32;i++)for(let k=0;k<32;k++){
    const rand=random(hash(tile.x+i*6,tile.z+k*6))
    rand()
    const x=tile.x+(i+rand())*6,z=tile.z+(k+rand())*6,pick=rand()
    if(pick>.62||surfaceId(tile,x,z)!==CARRIAGEWAY)continue
    let near=60,way:readonly number[]|undefined
    for(const w of walls){const d=Math.hypot(w[0]-x,w[1]-z);if(d<near){near=d;way=w}}
    if(!way||lanes.some(([u,v,wide])=>Math.hypot(u-x,v-z)<wide))continue
    const [,,ax=1,az=0]=way,turned=rand()<.5,tx=turned?-az:ax,tz=turned?ax:az,kind=pick<.4?PATCH:pick<.53?SEAL:CRACK
    const long=kind===PATCH?.6+1.9*rand()**2:1.2+2.4*rand(),wide=kind===PATCH?.35+.8*rand():.025+.03*rand()
    // The whole of it lies in the asphalt.
    if(![-1,0,1].every(a=>[-1,1].every(b=>surfaceId(tile,x+tx*(long+.3)*a-tz*(wide+.3)*b,z+tz*(long+.3)*a+tx*(wide+.3)*b)===CARRIAGEWAY)))continue
    const laid=12+20*rand(),age=laid*rand()**1.5
    out.push({kind,x,z,tx,tz,long,wide,tone:kind===PATCH?worn(age)/worn(laid)*(.9+.3*rand()):1,seed:rand(),age,deep:kind===PATCH?settled(age,rand()):-.002})
  }
}
/** An engine that stands in the same bay every night drips on the same spot. */
function bayMarks(tile:Place,out:Mark[]){
  for(const [kind,x,,z,yaw] of tile.props??[]){
    if(kind!=='parked_car'||typeof x!=='number'||typeof z!=='number'||typeof yaw!=='number')continue
    const rand=random(hash(x,z)),end=rand()<.75?1.35:-1.35,tx=Math.cos(yaw),tz=Math.sin(yaw)
    if(rand()<.7&&[CARRIAGEWAY,PAVEMENT].includes(surfaceId(tile,x+tx*end,z+tz*end)))
      out.push({kind:OIL,x:x+tx*end,z:z+tz*end,tx,tz,long:.35+.35*rand(),wide:.25+.2*rand(),tone:.5+.5*rand(),seed:rand(),age:3,deep:0})
  }
}
const known=new WeakMap<object,readonly Mark[]>()
/** The marks of a tile, laid once. */
export function repairs(tile:Place):readonly Mark[]{
  const key=tile.ground
  let marks=known.get(key)
  if(!marks){
    const out:Mark[]=[]
    for(const street of streetsOf(tile.streets))streetMarks(tile,street,out)
    driveMarks(tile,out)
    bayMarks(tile,out)
    known.set(key,marks=out)
  }
  return marks
}

/** Metres from the middle of a track to the end of its concrete, metres between the joints in it, and how far a slab may leave a bend. */
const TRACK=1.18,POUR=4.5,ASTRAY=.02,NEAR=.01
type Point={x:number;z:number}
/** The concrete below a track, from pieces of it that follow each other. `s` is how far along the line a piece begins. A slab ends at every
 * joint, and in a bend as often as it takes to stay below the rails. */
export function* slabs(track:Iterable<{a:Point;b:Point;s:number;bridge?:boolean}>){
  let from:Point&{s:number;joint:boolean}|undefined,to:Point&{s:number}|undefined,between:Point[]=[]
  const slab=():Mark[]=>{
    if(!from||!to)return []
    const l=Math.hypot(to.x-from.x,to.z-from.z)
    return l<.05?[]:[{kind:SLAB,x:(from.x+to.x)/2,z:(from.z+to.z)/2,tx:(to.x-from.x)/l,tz:(to.z-from.z)/l,long:l/2,wide:TRACK,tone:from.joint?1:0,age:10,deep:0,
      seed:Math.abs(hash(Math.floor((from.s+2*NEAR)/POUR)*7,0))%997/997}]
  }
  const away=(end:Point)=>{
    const dx=end.x-from!.x,dz=end.z-from!.z,l=Math.hypot(dx,dz)||1
    return between.some(p=>Math.abs((p.x-from!.x)*dz-(p.z-from!.z)*dx)/l>ASTRAY)
  }
  for(const {a,b,s,bridge} of track){
    const l=Math.hypot(b.x-a.x,b.z-a.z)
    if(!l||bridge)continue
    if(!to||Math.hypot(a.x-to.x,a.z-to.z)>.1){
      yield* slab()
      from={x:a.x,z:a.z,s,joint:false}
      between=[]
    }
    // Cut the piece at every joint in it. In a bend it is a hair shorter than the line.
    for(let at=s;at<s+l-NEAR;){
      const joint=(Math.floor((at+NEAR)/POUR)+1)*POUR,next=Math.min(s+l,joint),t=(next-s)/l,end={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,s:next}
      if(to&&between.length&&away(end)){
        yield* slab()
        from={...to,joint:false}
        between=[]
      }
      to=end
      between.push(end)
      if(joint-next<NEAR){
        yield* slab()
        from={...end,joint:true}
        between=[]
      }
      at=next
    }
  }
  yield* slab()
}

/** What trams drip between the rails while they stand at a platform, along the middle of its track. */
export function drips(line:readonly (readonly number[])[]){
  const out:Mark[]=[]
  for(let i=1,from=line[0];i<line.length;i++){
    const [x,,z]=line[i],l=Math.hypot(x-from[0],z-from[2])
    if(l<5&&i<line.length-1||l<.5)continue
    out.push({kind:OIL,x:(x+from[0])/2,z:(z+from[2])/2,tx:(x-from[0])/l,tz:(z-from[2])/l,long:l*.8,wide:.42,tone:.75+.4*(hash(x,z)>>>8)/2**24,seed:0,age:3,deep:0})
    from=line[i]
  }
  return out
}

/** Steps to a year and to a metre, and the middle of the second, as the shader reads an age and a depth. */
export const YEAR=5,DEPTHS=4000
/** Metres that a mark reaches past its own box, with the soaked asphalt around it. */
const HEM=.36
/** Write the marks around an eye below the picture of the wheel tracks: `track` and what the tiles hold. `clear` says where a lid may lie, and `only` leaves out all other kinds. */
export function* packMarks(data:Uint8Array,tiles:Iterable<Tile>,x:number,z:number,clear:(mark:Mark)=>boolean,track:readonly Mark[]=[],only=0){
  const west=x-SPREAD/2,north=z-SPREAD/2,{squares,free,put,word,place}=shelf(data,0,x,z),near=[...track]
  for(const tile of tiles){
    for(const mark of repairs(tile)){
      if(only&&mark.kind!==only)continue
      const reach=Math.hypot(mark.long,mark.wide)+HEM
      if(mark.x+reach>west&&mark.z+reach>north&&mark.x-reach<west+SPREAD&&mark.z-reach<north+SPREAD&&(mark.kind<LID||clear(mark)))near.push(mark)
    }
    yield
  }
  // Of two repairs in one place the younger one lies on top.
  near.sort((a,b)=>a.kind-b.kind||(a.kind===PATCH?b.age-a.age:0))
  for(const mark of near){
    const {kind,x,z,tx,tz,long,wide,tone,seed,age,deep}=mark,cells=squares({...mark,long:long+HEM,wide:wide+HEM})
    // Half a mark would end in a line. So it lies there whole, or not at all.
    if(!cells.length||!cells.every(free))continue
    const at=put(cells)
    if(at===undefined)return
    place(at,x,z)
    word(at+4,turned(tx,tz))
    word(at+6,long*1000)
    word(at+8,wide*1000)
    data[at+10]=kind
    data[at+11]=Math.round(tone*128)
    data[at+12]=Math.round(seed*255)
    data[at+13]=Math.min(255,Math.round(age*YEAR))
    data[at+14]=Math.max(0,Math.min(255,Math.round(deep*DEPTHS)+128))
  }
}

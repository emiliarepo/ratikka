import {drift,random} from '../../core/random.js'
import {CELL_MARKS,MARKS,MARK_CELL,MARK_SIDE,MARK_TEXELS,firstMark,rutSide} from '../../render/ruts.js'
import {lanes} from '../streets/roads/layout.js'
import {CUT_LANES,DECK,ONEWAY,open,streetsOf,type Street} from '../streets/roads/record.js'
import {surfaceId,type Tile} from './spatial.js'

/** What lies in the asphalt of a street, in the order in which one lies on the other: the concrete that a track is cast in, new asphalt in a
 * straight cut, what engines drip where cars wait, bitumen over a crack, a crack that nobody closed yet, an iron lid and the grate of a gully. */
export const SLAB=1,PATCH=2,OIL=3,SEAL=4,CRACK=5,LID=6,GULLY=7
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
}
type Place=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'>&{streets?:unknown}
/** Asphalt of a carriageway and of a pavement, by the numbers of the compiler. */
const CARRIAGEWAY=7,PAVEMENT=23
/** The iron lid, and the gully with its frame, in metres from the middle. */
const LID_REACH=.3,GULLY_REACH=.24

const hash=(x:number,z:number)=>{
  const h=Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663)
  return Math.imul(h^h>>>13,1274126177)
}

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
    const lay=(kind:number,s:number,length:number,off:number,width:number,tone:number)=>{
      const p=street.at(s),q=street.at(s+length)
      if(length>4&&p.nx*q.nx+p.nz*q.nz<1-.32/length**2)return false
      const m=street.at(s+length/2),x=(p.x+p.nx*off+q.x+q.nx*off)/2,z=(p.z+p.nz*off+q.z+q.nz*off)/2
      out.push({kind,x:tile.x+x,z:tile.z+z,tx:m.nz,tz:-m.nx,long:length/2,wide:width/2,tone,seed:rand()})
      return true
    }
    const asphalt=(s:number,off:number,reach:number,kind=CARRIAGEWAY)=>{
      const p=street.at(s)
      return [[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].every(([u,v])=>{
        const x=p.x+p.nx*(off+u*reach)+p.nz*v*reach,z=p.z+p.nz*(off+u*reach)-p.nx*v*reach
        return x>=0&&z>=0&&x<192&&z<192&&surfaceId(tile,tile.x+x,tile.z+z)===kind
      })
    }
    /** New asphalt is black and turns grey, and in the end it is paler than the road around it. */
    const age=()=>{
      const r=rand()
      return r<.34?.5+.14*rand():r<.78?.7+.15*rand():1.12+.14*rand()
    }
    // A machine lays a street lane by lane, and years apart. So lanes differ, and meet in a straight joint.
    const {lines:kerbs}=lanes(street,street.at((a+b)/2))
    if(street.rank>0)for(let l=0;l<kerbs.length-1;l++)for(let s=a+30*rand()-15;s<b-8;){
      const from=Math.max(a,s),length=Math.min(b-from,22+58*rand()),{lines}=lanes(street,street.at(from+length/2)),right=lines[l+1]??NaN,tone=rand()<.62?.64+.17*rand():1.14+.16*rand()
      if(rand()<.55&&right-lines[l]>2.2)[1,.6,.35].some(share=>lay(PATCH,from,length*share,(lines[l]+right)/2,right-lines[l]-.04,tone))
      s=from+length+8+44*rand()
    }
    for(let s=a+2+18*rand();s<b-3;s+=(52-26*tired(s))*(.6+.8*rand())){
      const p=street.at(s),{lines}=lanes(street,p),l=Math.floor(rand()*(lines.length-1)),left=lines[l],pitch=lines[l+1]-left,pick=rand(),room=b-s-1
      if(pick<.36){
        // A trench along the street, for a pipe or a cable.
        const length=Math.min(room,5+11*rand())
        lay(PATCH,s,length,left+pitch*(.2+.6*rand()),.65+.35*rand(),age())
      }else if(pick<.74){
        const length=Math.min(room,1.1+2.3*rand())
        lay(PATCH,s,length,left+pitch*(.3+.4*rand()),1+.9*rand(),age())
      }else{
        // A trench across, from one kerb to the middle or to the other one.
        const whole=rand()<.35,side=rand()<.5,from=side||whole?-p.left:0,to=side&&!whole?0:p.right
        lay(PATCH,s,.6+.4*rand(),(from+to)/2,to-from,age())
      }
    }
    // Cars wait at a stop line, and drip there.
    for(const [,at,sign] of street.marks){
      const {lines,centre=0}=lanes(street,street.at(at)),s=sign>0?at-13:at+1
      if(s<a||s+12>b)continue
      for(let l=0;l<lines.length-1;l++)if(street.flags&ONEWAY||l<centre===sign<0)lay(OIL,s,12,(lines[l]+lines[l+1])/2,1.1,.6+.25*rand())
    }
    // Where two strips of asphalt meet, the joint opens first. Frost breaks the rest across.
    for(let s=a+12*rand();s<b-6;s+=14+30*rand()){
      const {lines}=lanes(street,street.at(s)),worn=tired(s)
      if(rand()>worn*1.1)continue
      const i=lines.length>2?1+Math.floor(rand()*(lines.length-2)):Math.floor(rand()*2)
      lay(rand()<.6?SEAL:CRACK,s,Math.min(b-s-1,6+13*rand()),lines[i]+(rand()-.5)*.5,.05+.03*rand(),1)
    }
    for(let s=a+5+20*rand();s<b-2;s+=17+34*rand()){
      const p=street.at(s),{lines}=lanes(street,p)
      if(rand()>tired(s)*1.05)continue
      const l=Math.floor(rand()*(lines.length-1)),whole=rand()<.4,from=whole?-p.left+.2:lines[l],to=whole?p.right-.2:lines[l+1]
      // It runs across, so its length lies the other way.
      const x=p.x+p.nx*(from+to)/2,z=p.z+p.nz*(from+to)/2
      out.push({kind:rand()<.55?SEAL:CRACK,x:tile.x+x,z:tile.z+z,tx:p.nx,tz:p.nz,long:(to-from)/2,wide:.022+.018*rand(),tone:1,seed:rand()})
    }
    for(let s=a+3+22*rand();s<b-1.5;s+=24+34*rand()){
      const {lines}=lanes(street,street.at(s)),l=Math.floor(rand()*(lines.length-1)),off=(lines[l]+lines[l+1])/2+(rand()-.5)*.5
      if(!asphalt(s,off,LID_REACH+.15))continue
      if(rand()<.35)lay(PATCH,s-.62,1.24,off,1.24,.7+.15*rand())
      lay(LID,s-LID_REACH,2*LID_REACH,off,2*LID_REACH,1)
    }
    // Cables lie below the pavement, and somebody digs for them more often than for a pipe in the road.
    for(const side of [-1,1])for(let s=a+3+24*rand();s<b-4;s+=16+34*rand()){
      const length=Math.min(b-s-.5,1.4+10*rand()**2),wide=.45+.5*rand(),out=.75+1.5*rand(),off=(at:number)=>{const p=street.at(at);return side*((side<0?p.left:p.right)+out)}
      if([0,.25,.5,.75,1].every(t=>asphalt(s+length*t,off(s+length*t),wide/2+.12,PAVEMENT)))lay(PATCH,s,length,off(s+length/2),wide,age())
    }
    if(street.rank>1)for(const side of [-1,1])for(let s=a+4+26*rand();s<b-2;s+=34+24*rand()){
      const p=street.at(s),off=side*((side<0?p.left:p.right)-GULLY_REACH-.12)
      if(asphalt(s,off,GULLY_REACH+.04))lay(GULLY,s-GULLY_REACH,2*GULLY_REACH,off,2*GULLY_REACH,1)
    }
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
    return l<.05?[]:[{kind:SLAB,x:(from.x+to.x)/2,z:(from.z+to.z)/2,tx:(to.x-from.x)/l,tz:(to.z-from.z)/l,long:l/2,wide:TRACK,tone:from.joint?1:0,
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
    out.push({kind:OIL,x:(x+from[0])/2,z:(z+from[2])/2,tx:(x-from[0])/l,tz:(z-from[2])/l,long:l*.8,wide:.42,tone:.75+.4*(hash(x,z)>>>8)/2**24,seed:0})
    from=line[i]
  }
  return out
}

/** Metres that a mark reaches past its own box, with the soaked asphalt around it. */
const HEM=.3
const full=new Uint8Array(MARK_SIDE*MARK_SIDE)
/** Write the marks around an eye below the picture of the wheel tracks: `track` and what the tiles hold. First comes a list for every square of
 * the ground, with room for the numbers of a few marks, and then the marks themselves. `clear` says where a lid may lie. */
export function* packMarks(data:Uint8Array,tiles:Iterable<Tile>,x:number,z:number,clear:(mark:Mark)=>boolean,track:readonly Mark[]=[]){
  const west=x-MARK_SIDE*MARK_CELL/2,north=z-MARK_SIDE*MARK_CELL/2,lists=rutSide*rutSide*4,rows=lists+firstMark*4,room=CELL_MARKS/3*4
  data.fill(0,lists)
  full.fill(0)
  const near=[...track]
  for(const tile of tiles){
    for(const mark of repairs(tile)){
      const reach=Math.hypot(mark.long,mark.wide)+HEM
      if(mark.x+reach>west&&mark.z+reach>north&&mark.x-reach<west+256&&mark.z-reach<north+256&&(mark.kind<LID||clear(mark)))near.push(mark)
    }
    yield
  }
  near.sort((a,b)=>a.kind-b.kind)
  let count=0
  for(const {kind,x,z,tx,tz,long,wide,tone,seed} of near){
    if(count>=MARKS)return
    const u=(x-west)/MARK_CELL,v=(z-north)/MARK_CELL,l=(long+HEM)/MARK_CELL,w=(wide+HEM)/MARK_CELL
    const across=Math.abs(tx)*l+Math.abs(tz)*w,down=Math.abs(tz)*l+Math.abs(tx)*w,corner=(Math.abs(tx)+Math.abs(tz))/2,cells:number[]=[]
    for(let j=Math.max(0,Math.floor(v-down));j<=Math.min(MARK_SIDE-1,v+down);j++)for(let i=Math.max(0,Math.floor(u-across));i<=Math.min(MARK_SIDE-1,u+across);i++){
      const dx=i+.5-u,dz=j+.5-v
      if(Math.abs(dx*tx+dz*tz)<l+corner&&Math.abs(dz*tx-dx*tz)<w+corner)cells.push(j*MARK_SIDE+i)
    }
    // Half a mark would end in a line. So it lies there whole, or not at all.
    if(!cells.length||cells.some(cell=>full[cell]>=CELL_MARKS))continue
    count++
    for(const cell of cells){
      const n=full[cell]++,k=n%3,texel=lists+cell*room+(n-k)/3*4
      data[texel+k]=count&255
      data[texel+3]|=count>>8<<k*2
    }
    const two=(at:number,value:number)=>{
      const whole=Math.max(0,Math.min(65535,Math.round(value)))
      data[at]=whole&255
      data[at+1]=whole>>8
    }
    const at=rows+(count-1)*MARK_TEXELS*4,turn=Math.atan2(tz,tx)/(2*Math.PI)
    two(at,(x-west)*256)
    two(at+2,(z-north)*256)
    two(at+4,(turn-Math.floor(turn))*65535)
    two(at+6,long*1000)
    two(at+8,wide*1000)
    data[at+10]=kind
    data[at+11]=Math.round(tone*128)
    data[at+12]=Math.round(seed*255)
  }
}

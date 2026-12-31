import {random} from '../core/random.js'
import type {Work} from '../core/works.js'

/** One broken stone about a metre across: corners, and flat faces that look out. */
export interface Stone {readonly points:readonly Triple[];readonly faces:readonly Triple[]}
type Triple=[number,number,number]

/** A block of granite as a crusher leaves it: a box with its corners and edges knocked off by a few flat breaks. */
export function brokenStone(seed:number):Stone{
  const luck=random(seed*7919+13),planes:[Triple,number][]=[]
  const plane=(x:number,y:number,z:number,d:number)=>{const l=Math.hypot(x,y,z);planes.push([[x/l,y/l,z/l],d])}
  const tilt=()=>(luck()-.5)*.5
  for(const s of [-1,1]){
    plane(s,tilt(),tilt(),.36+.14*luck())
    plane(tilt(),s,tilt(),.24+.12*luck())
    plane(tilt(),tilt(),s,.3+.13*luck())
  }
  for(let i=0;i<7;i++){
    const y=luck()*2-1,a=luck()*Math.PI*2,r=Math.sqrt(1-y*y)
    plane(r*Math.cos(a),y,r*Math.sin(a),.34+.12*luck())
  }
  // Each face is what the other planes leave of it.
  const points:Triple[]=[],faces:Triple[]=[],known=new Map<string,number>()
  const corner=(p:Triple)=>{
    const key=p.map(v=>Math.round(v*1e4)).join()
    let at=known.get(key)
    if(at===undefined){known.set(key,at=points.length);points.push(p)}
    return at
  }
  for(const [n,d] of planes){
    const side:Triple=Math.abs(n[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(side,n)),v=cross(n,u)
    let ring:Triple[]=[[-2,-2],[2,-2],[2,2],[-2,2]].map(([a,b]):Triple=>[n[0]*d+u[0]*a+v[0]*b,n[1]*d+u[1]*a+v[1]*b,n[2]*d+u[2]*a+v[2]*b])
    for(const [m,e] of planes){
      if(m===n)continue
      const out=(p:Triple)=>dot(p,m)-e
      ring=ring.flatMap((p,i)=>{
        const q=ring[(i+1)%ring.length],a=out(p),b=out(q),kept:Triple[]=a<=0?[p]:[]
        if(a<=0!==b<=0){const t=a/(a-b);kept.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t])}
        return kept
      })
    }
    const at=ring.map(corner).filter((p,i,all)=>p!==all[(i+1)%all.length])
    for(let i=2;i<at.length;i++)faces.push([at[0],at[i-1],at[i]])
  }
  return {points,faces}
}
const dot=(a:Triple,b:Triple)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a:Triple,b:Triple):Triple=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=(a:Triple):Triple=>{const l=Math.hypot(...a);return [a[0]/l,a[1]/l,a[2]/l]}

/** A square of heaped stone seen from above. The edges fit together, so it repeats. */
export interface Heap {
  /** Points along a side, and metres along it. */
  readonly size:number
  readonly metres:number
  /** Slope along x and z, height from the lowest to the highest point, and how light the stone is with the shade between stones. */
  readonly pixels:Uint8Array
  /** Metres from the lowest point to the highest. */
  readonly depth:number
  /** Metres from the lowest point to where the surface lies on average. */
  readonly mean:number
  /** Where the uppermost stones lie: x, y, z, size, three turns, kind, tone, and the share of it that shows from above. */
  readonly laid:readonly number[][]
}

/** Metres that every heap fits in, so that a shader can rely on it. */
const DEEP=.15
/** How many kinds of stone there are. */
export const KINDS=12
/** Pour stones of `from` to `to` metres into a square, one after the other, and look at it from above. */
export function* heap(size=512,metres=1.28,from=.03,to=.063):Work<Heap>{
  const kinds=Array.from({length:KINDS},(_,i)=>brokenStone(i+1)),luck=random(4711),scale=size/metres
  const high=new Float32Array(size*size),slope=new Float32Array(size*size*2),whose=new Int32Array(size*size).fill(-1),laid:number[][]=[]
  // How high it lies on squares of four points, to find those places.
  const coarse=size>>2,wide=new Float32Array(coarse*coarse)
  const mean=(from+to)/2,count=Math.round(metres*metres/(mean*mean)*2.6)
  const p:Float32Array=new Float32Array(3*64)
  for(let k=0;k<count;k++){
    const kind=k%KINDS,{points,faces}=kinds[kind],big=from+(to-from)*luck()**1.4,turn=[luck()*6.3,luck()*6.3,luck()*6.3]
    // It rolls to the lowest of a few places.
    let x=0,z=0,lie=Infinity
    for(let j=0;j<6;j++){
      const u=luck()*size,v=luck()*size,at=wide[(v>>2)*(size>>2)+(u>>2)]
      if(at<lie){lie=at;x=u;z=v}
    }
    const m=turned(turn[0],turn[1],turn[2],big*scale)
    let low=Infinity
    for(const [i,[a,b,c]] of points.entries()){
      p[3*i]=x+m[0]*a+m[1]*b+m[2]*c
      p[3*i+1]=(m[3]*a+m[4]*b+m[5]*c)/scale
      p[3*i+2]=z+m[6]*a+m[7]*b+m[8]*c
      low=Math.min(low,p[3*i+1])
    }
    // It comes to rest on three of the stones below it, a little sunk between them.
    const under:number[]=[],r=big*scale*.3
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,u=Math.floor(x+r*Math.cos(a)),v=Math.floor(z+r*Math.sin(a))
      under.push(high[(v&size-1)*size+(u&size-1)])
    }
    under.sort((a,b)=>b-a)
    const rest=under[4]-low-big*.12
    for(const [ia,ib,ic] of faces){
      const ax=p[3*ia],az=p[3*ia+2],bx=p[3*ib],bz=p[3*ib+2],cx=p[3*ic],cz=p[3*ic+2],area=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
      if(area<=0)continue
      const ay=p[3*ia+1]+rest,by=p[3*ib+1]+rest,cy=p[3*ic+1]+rest
      const gx=((by-ay)*(az-cz)+(cy-ay)*(bz-az))/area,gz=((by-ay)*(cx-ax)+(cy-ay)*(ax-bx))/area
      const x1=Math.ceil(Math.max(ax,bx,cx)),z1=Math.ceil(Math.max(az,bz,cz))
      for(let v=Math.floor(Math.min(az,bz,cz));v<=z1;v++)for(let u=Math.floor(Math.min(ax,bx,cx));u<=x1;u++){
        const px=u+.5,pz=v+.5
        if((bz-az)*(px-ax)-(bx-ax)*(pz-az)<0||(cz-bz)*(px-bx)-(cx-bx)*(pz-bz)<0||(az-cz)*(px-cx)-(ax-cx)*(pz-cz)<0)continue
        const y=ay+gx*(px-ax)+gz*(pz-az),at=(v&size-1)*size+(u&size-1)
        if(y<=high[at])continue
        high[at]=y;slope[2*at]=gx*scale;slope[2*at+1]=gz*scale;whose[at]=k
      }
    }
    const reach=Math.ceil(big*scale*.4/4),cu=x>>2,cv=z>>2,mask=coarse-1
    for(let v=-reach;v<=reach;v++)for(let u=-reach;u<=reach;u++)if(u*u+v*v<=reach*reach){
      const at=(cv+v&mask)*coarse+(cu+u&mask)
      wide[at]=Math.max(wide[at],rest+big*.2)
    }
    laid.push([x/scale,rest,z/scale,big,...turn,kind,luck()])
    if(!(k&63))yield
  }
  let least=Infinity,most=0
  for(const y of high){least=Math.min(least,y);most=Math.max(most,y)}
  const depth=Math.max(DEEP,most-least),around=blurred(high,size,Math.round(.03*scale)),pixels=new Uint8Array(size*size*4),seen=new Map<number,number>()
  let sum=0
  for(let i=0;i<high.length;i++){
    const sunk=Math.min(1,Math.max(0,(around[i]-high[i])/.03)),tone=whose[i]<0?.3:laid[whose[i]][8]
    // A steep face goes on below what the eye of the picture sees.
    pixels[4*i]=128+127*soft(slope[2*i]);pixels[4*i+1]=128+127*soft(slope[2*i+1])
    pixels[4*i+2]=255*(high[i]-least)/depth
    pixels[4*i+3]=255*(.5+.5*tone)*(1-.85*sunk)
    seen.set(whose[i],(seen.get(whose[i])??0)+1)
    sum+=high[i]-least
    if(!(i&65535))yield
  }
  return {size,metres,pixels,depth,mean:sum/high.length,
    laid:laid.flatMap(([x,y,z,big,...rest],i)=>seen.has(i)?[[x,y-least,z,big,...rest,(seen.get(i)??0)/(big*scale)**2]]:[])}
}
/** A slope that always fits in one byte, and back in the shader: s = v / (1 - |v|). */
const soft=(s:number)=>s/(1+Math.abs(s))

/** Turn about y, then x, then z, and make larger. */
export function turned(a:number,b:number,c:number,s:number){
  const [ca,sa,cb,sb,cc,sc]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b),Math.cos(c),Math.sin(c)]
  return [(cc*ca-sc*sb*sa)*s,-sc*cb*s,(cc*sa+sc*sb*ca)*s,(sc*ca+cc*sb*sa)*s,cc*cb*s,(sc*sa-cc*sb*ca)*s,-cb*sa*s,sb*s,cb*ca*s]
}

/** The mean height around each point, along both ways one after the other. */
function blurred(from:Float32Array,size:number,r:number){
  let now=from
  for(const step of [1,size]){
    const next=new Float32Array(from.length),other=step===1?size:1
    for(let row=0;row<size;row++){
      let sum=0
      for(let i=-r;i<=r;i++)sum+=now[row*other+(i&size-1)*step]
      for(let i=0;i<size;i++){
        next[row*other+i*step]=sum/(2*r+1)
        sum+=now[row*other+(i+r+1&size-1)*step]-now[row*other+(i-r&size-1)*step]
      }
    }
    now=next
  }
  return now
}

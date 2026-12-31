import {Point} from './point.js'
import type {Stem} from './grow.js'

// The leaf masses of a crown and the light inside it. Without Three, because the workers load it.

/** How far a crown may reach at a height and to one side. */
export type Reach=(y:number,x:number,z:number)=>number
/** The masses of leaves that lie over each other like shingles. Lengths are shares of the height of the tree. */
export interface Masses {
  /** Radius of one, how thick it is for that, and how far apart they are for their radius. */
  size:number;flat:number;apart:number
  /** How many leaves they have together, and how far the rim of each hangs. */
  leaves:number;hang:number
  /** How much of the light a leaf stops. Small leaves on thin twigs move and hang apart. */
  thick?:number
}
export interface Mass {at:Point;axis:Point;size:number;tufts:readonly Point[]}

/** The masses sit at the ends of boughs and branches, the outermost first, and keep their distance. Each lies inside the reach of the crown. */
export function massesOf(stems:readonly Stem[],{size,flat,apart}:Masses,reach:Reach,r:()=>number):Mass[]{
  const ends:{at:Point;out:number}[]=[]
  for(const {points,order,fold} of stems)if(order===1||order===2){
    const last=points.length-1
    for(let i=Math.ceil(last/fold*(order===1?.4:.5))*fold;i<=last;i+=fold)ends.push({at:points[i],out:Math.hypot(points[i].x,points[i].z)*1.5+points[i].y*.5+r()*.12})
  }
  ends.sort((a,b)=>b.out-a.out)
  const all:Mass[]=[],gaps:Point[]=[]
  for(const {at:end} of ends){
    // Where one is missing the sky shows, and the boughs.
    if(gaps.length<all.length*.09)gaps.push(end)
    if(gaps.some(p=>p.distanceTo(end)<size*.8))continue
    const own=size*(.6+.8*r()**1.5),at=end.clone(),far=Math.hypot(at.x,at.z)||1,most=reach(at.y,at.x,at.z)-own*(.55+.4*r())
    if(most<own*.1)continue
    if(far>most){at.x*=most/far;at.z*=most/far}
    at.y=Math.min(at.y,.985-own*flat)
    if(all.some(m=>Math.hypot(m.at.x-at.x,(m.at.y-at.y)/Math.min(1,flat*1.25),m.at.z-at.z)<(m.size+own)*.5*apart))continue
    // It leans out over the one below.
    const axis=new Point(at.x/far*.55+(r()-.5)*.5,1,at.z/far*.55+(r()-.5)*.5).normalize(),tufts:Point[]=[]
    const mass={at,axis,size:own,tufts}
    for(let k=0;k<TUFTS;k++)tufts.push(upon(axis,r))
    all.push(mass)
  }
  return all
}
const TUFTS=15
/** A way out of a mass: many on top, fewer down the sides and hardly any below. */
function upon(axis:Point,r:()=>number){
  const way=new Point()
  do{way.set(r()*2-1,r()*2-1,r()*2-1)}while(way.lengthSq()>1||way.lengthSq()<.01||way.normalize().dot(axis)<.75*r()**2-.5)
  return way
}

/** A place for a leaf on the lit side of a mass, and the way that its upper side looks. Leaves stand in tufts, with hollows between them.
 * `open` is how much more light than its surroundings it gets, around 1: `shadeIn` is too coarse to tell a tuft from the hollow beside it. */
export function onMass({at,axis,size,tufts}:Mass,{flat,hang}:Masses,r:()=>number){
  const tuft=Math.floor(r()*tufts.length),spread=.2+.3*r(),way=tufts[tuft].clone().addScaledVector(new Point(r()+r()-1,r()+r()-1,r()+r()-1),spread*1.5).normalize()
  const up=way.dot(axis),near=way.dot(tufts[tuft]),shell=(.74+.2*(tuft*.618%1)+.9*(near-1))*(1-.3*r()**2),out=Math.max(0,Math.min(1,(shell-.45)/.42)),place=at.clone().addScaledVector(way,size*shell).addScaledVector(axis,size*shell*up*(flat-1))
  const rim=1-Math.max(0,up),some=tuft*.382+at.x*37+at.z*53,lot=some-Math.floor(some)
  place.y-=size*hang*rim*rim*r()*(tuft*.382%1)*1.6
  return {place,open:(.3+.95*out*out*(3-2*out))*(.62+.76*lot),face:way.addScaledVector(axis,.45).normalize()}
}

const CELLS=44,ROOM=CELLS+8,DIRECTIONS:Point[]=[]
for(let i=0;i<26;i++){
  const y=1-(i+.5)/13,a=i*2.399963,flat=Math.sqrt(1-y*y)
  DIRECTIONS.push(new Point(Math.sin(a)*flat,y,Math.cos(a)*flat))
}
const cellOf=(i:number,j:number,k:number)=>i<0||j<0||k<0||i>=ROOM||j>=ROOM||k>=ROOM?-1:i+ROOM*(k+ROOM*j)

/** How much light gets through the leaves to each place of a crown, and from where: `[x,y,z,mean]`, so that `mean+dot(xyz,way)` is
 * the share that comes from `way`. `leaves` are places with the area of each. */
export function shadeIn(leaves:readonly {root:Point;area:number}[],thick=1){
  const full=new Float32Array(ROOM**3),known=new Map<number,readonly [number,number,number,number]>()
  const grid=(v:number)=>v*CELLS+ROOM/2,high=(v:number)=>v*CELLS+4
  for(const {root:{x,y,z},area} of leaves){
    const c=cellOf(Math.floor(grid(x)),Math.floor(high(y)),Math.floor(grid(z)))
    // Leaves face every way, so half of their area is in the way of the light.
    if(c>=0)full[c]+=area*CELLS*CELLS*.5*thick
  }
  const at=(i:number,j:number,k:number)=>{
    const key=i+ROOM*2*(k+ROOM*2*j),old=known.get(key)
    if(old)return old
    let x=0,y=0,z=0,mean=0
    for(const d of DIRECTIONS){
      let sum=0
      for(let s=.9;s<20&&sum<5;s++){
        const c=cellOf(Math.round(i+d.x*s),Math.round(j+d.y*s),Math.round(k+d.z*s))
        if(c<0)break
        sum+=full[c]
      }
      const light=Math.exp(-sum)/DIRECTIONS.length
      mean+=light;x+=3*light*d.x;y+=3*light*d.y;z+=3*light*d.z
    }
    const made=[x,y,z,mean] as const
    known.set(key,made)
    return made
  }
  return ({x,y,z}:Point)=>{
    const a=grid(x)-.5,b=high(y)-.5,c=grid(z)-.5,i=Math.floor(a),j=Math.floor(b),k=Math.floor(c),out:[number,number,number,number]=[0,0,0,0]
    for(let n=0;n<8;n++){
      const u=n&1,v=n>>1&1,w=n>>2,share=(u?a-i:1-a+i)*(v?b-j:1-b+j)*(w?c-k:1-c+k),one=at(i+u,j+v,k+w)
      for(let m=0;m<4;m++)out[m]+=one[m]*share
    }
    return out
  }
}
/** The light that reaches a place from the sky. */
export const skyOf=([,y,,mean]:readonly number[])=>Math.max(0,Math.min(1,mean+.6*y))

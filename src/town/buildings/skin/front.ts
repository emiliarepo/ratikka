import type {Work} from '../../../core/works.js'
import type {PaintedWall} from '../index.js'

/** Everything about the street front of a house that decides how it ages. Lengths are metres. `u` runs along the front and `y` up from its foot. */
export interface Front {
  wide:number;tall:number
  /** Metres to a texel. */
  texel:number
  /** Which way it looks, east and south. */
  facing:readonly [x:number,z:number]
  seed:number
  /** From 0 for a coat of this summer to 1. */
  worn:number
  /** The colours of the coat and of the stone of the street floor, as light. */
  paint:readonly [number,number,number];stone:readonly [number,number,number]
  /** How high the pavement lies, every `PACE` metres. */
  pavement:Float32Array
  openings:readonly Hole[]
  ledges:readonly Ledge[]
  pipes:readonly Pipe[]
  /** Iron that is fixed to the wall and rusts. */
  irons:readonly {u:number;y:number}[]
  /** Where the stone of the street floor ends, and its bond, bay by bay. */
  base:number;bays:readonly Bay[];course:number
  /** The rain, the sun and the sky that the city lets through to the front, from 0 to 1, in squares of `PACE`, the lowest row first. */
  rain:Float32Array;sun:Float32Array;sky:Float32Array
}
export interface Hole {left:number;right:number;bottom:number;top:number;door:boolean}
/** Something that stands out of the wall by `out` metres and sheds what falls on it. `y` is its lower edge. */
export interface Ledge {left:number;right:number;y:number;high:number;out:number;sill:boolean}
export interface Pipe {u:number;low:number;top:number}
export interface Bay {left:number;right:number;stones:number}
export const PACE=1

/** Room for so many texels. With their smaller copies they take 135 MB. */
const ROOM=12_600_000,FINEST=.008,LARGEST=8192

/** Walls that follow each other with hardly a bend, as along a curved street, are one front. Water and dirt know no seam between them. */
export function chain(walls:readonly PaintedWall[],start:PaintedWall){
  const at=(w:PaintedWall,end:'lo'|'hi')=>w.at(w[end],w.bottom),near=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z)<.15
  const on=(a:PaintedWall,b:PaintedWall)=>a!==b&&a.upright&&b.upright&&Math.abs(a.bottom-b.bottom)<.6&&a.dx*b.dx+a.dz*b.dz>.94&&start.dx*b.dx+start.dz*b.dz>.85
  const out=[start]
  for(let more=true;more;){
    more=false
    const after=walls.find(w=>!out.includes(w)&&on(out[out.length-1],w)&&near(at(out[out.length-1],'hi'),at(w,'lo')))
    if(after){out.push(after);more=true}
    const before=walls.find(w=>!out.includes(w)&&on(out[0],w)&&near(at(w,'hi'),at(out[0],'lo')))
    if(before){out.unshift(before);more=true}
  }
  return out
}
/** The straight line from one end of a chain to the other. A place on the front is told by how far along it lies. */
export function chord(walls:readonly PaintedWall[]){
  const first=walls[0],last=walls[walls.length-1],a=first.at(first.lo,first.bottom),b=last.at(last.hi,last.bottom),wide=Math.hypot(b.x-a.x,b.z-a.z)
  const dx=(b.x-a.x)/wide,dz=(b.z-a.z)/wide
  return {x:a.x,z:a.z,dx,dz,wide,along:(p:{x:number;z:number})=>(p.x-a.x)*dx+(p.z-a.z)*dz}
}
export function fineness(wide:number,tall:number){
  return Math.max(FINEST,Math.sqrt(wide*tall/ROOM),wide/LARGEST,tall/LARGEST)
}

/** A house as a block with upright walls, for what it keeps away from another. */
export interface Block {ring:readonly (readonly [x:number,z:number])[];top:number}
/** Whether a ray that climbs `rise` metres for each metre on its way passes over all blocks. `x`, `z` is a unit step. */
function open(blocks:readonly Block[],[px,py,pz]:readonly [number,number,number],x:number,z:number,rise:number){
  for(const {ring,top} of blocks){
    if(top<=py)continue
    const reach=rise>1e-3?(top-py)/rise:1e4
    for(let i=0;i<ring.length;i++){
      const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],ex=bx-ax,ez=bz-az,det=x*ez-z*ex
      if(Math.abs(det)<1e-9)continue
      const t=((ax-px)*ez-(az-pz)*ex)/det,s=((ax-px)*z-(az-pz)*x)/det
      if(t>.05&&t<reach&&s>=0&&s<=1)return false
    }
  }
  return true
}
/** Where the rain of Helsinki comes from, as east and south. */
export const WIND=[-.78,.62] as const
/** The places at which a front is looked at from the sky, one to a square, and the houses around. Finding out takes seconds, so it is done beside the game. */
export interface Around {blocks:readonly Block[];/** x, y, z and the way the wall looks there, square by square. */spots:Float32Array}
export function* weathering({rain,sun,sky}:Front,{blocks,spots}:Around):Work<void>{
  for(let i=0;i<rain.length;i++){
    const [x,y,z,nx,nz]=spots.subarray(i*5,i*5+5),got=exposure(blocks,[x,y,z],[nx,nz])
    rain[i]=got.rain;sun[i]=got.sun;sky[i]=got.sky
    if(i%64===0)yield
  }
}
/** What reaches a place in front of a wall past the houses around it: `rain` as the share of what a free wall square to the wind gets, `sun` as the
 * share of a year of it that a free south wall gets, and `sky` as the share of the half sky that an upright wall can see. */
export function exposure(blocks:readonly Block[],at:readonly [number,number,number],[nx,nz]:readonly [number,number]){
  let rain=0,most=0,sun=0,all=0,sky=0,whole=0
  for(let i=-4;i<=4;i++)for(const slope of [.5,1,1.8]){
    // Gusts turn by some 20 degrees either way, and the harder it blows the flatter the drops come.
    const turn=i*.2,c=Math.cos(turn),s=Math.sin(turn),x=WIND[0]*c-WIND[1]*s,z=WIND[0]*s+WIND[1]*c,weight=Math.exp(-turn*turn*3)/(.6+slope),on=x*nx+z*nz
    most+=weight*.96
    if(on>0&&open(blocks,at,x,z,slope))rain+=weight*on
  }
  for(const tilt of [-23,-12,0,12,23])for(let hour=-8;hour<=8;hour+=1){
    const d=tilt*Math.PI/180,h=hour*Math.PI/12,lat=60.17*Math.PI/180,up=Math.sin(lat)*Math.sin(d)+Math.cos(lat)*Math.cos(d)*Math.cos(h)
    if(up<.03)continue
    const west=Math.cos(d)*Math.sin(h),south=Math.cos(d)*Math.cos(h)*Math.sin(lat)-Math.sin(d)*Math.cos(lat),flat=Math.hypot(west,south),power=up/(up+.12)
    all+=Math.max(0,south)*power
    const on=-west*nx+south*nz
    if(on>0&&open(blocks,at,-west/flat,south/flat,up/flat))sun+=on*power
  }
  for(let i=0;i<9;i++)for(let j=0;j<4;j++){
    const turn=(i-4)*.36,up=(j+.5)/4,flat=Math.sqrt(1-up*up),c=Math.cos(turn),s=Math.sin(turn),weight=flat*c
    whole+=weight
    if(open(blocks,at,nx*c-nz*s,nx*s+nz*c,up/flat))sky+=weight
  }
  return {rain:Math.min(1,rain/most),sun:Math.min(1,sun/all),sky:sky/whole}
}

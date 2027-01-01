import type {Data3DTexture,Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,atan,clamp,cos,dot,float,floor,fract,globalId,int,inverseSqrt,length,max,min,mix,mod,select,sin,smoothstep,texture3D,textureStore,uvec3,vec2,vec3,vec4} from 'three/tsl'
import {number,triple} from './nodes.js'
import {away,fades,nearby,past,sight,turned} from './panes.js'
import {SHOPS_FROM,WIDE,type Surroundings} from './surroundings.js'

type F=Node<'float'>
type I=Node<'int'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Metres between the points, how many there are upwards, and the ways that a surface can face: eight around the horizon, up and down. */
const GAP=2.5,HIGH=10,AROUND=8,UP=AROUND,DOWN=AROUND+1
export const SHOP_ROWS=HIGH*(AROUND+2)
/** Metres from the eye, along either axis, to where the points know every shop, and to where they end. */
export const SURE=70
const ENDS=75
const GROUP=4
/** How much of a window's light comes from its whole face. */
export const FACE=.3

/** What the lamps know of a shop: its place, its light, and the size of its window. */
export interface ShopList {
  /** The place of the `i`th shop, and its light, the way it looks and its size when they are asked for. */
  shop(i:I):{place:V4;light():V4;front(light:V4):V2;size():V4}
  /** What stands in the light of a window, by the last number of its size. */
  blocks(size:F):{count:I;block(i:I):{box:V4;own:V4}}
}

/** The light of shops from some metres off. Close to the glass each pixel works it out. Further away it changes slowly, and in a street of shops each pixel
 * had to add up a dozen of them. So points in the air add it up once for a picture, in the spare rows of the grid of `Surroundings`. */
export class ShopAir {
  /** How many shops there are. */
  readonly count=number()
  /** The lowest corner, counted in points. */
  readonly corner=triple()
  private readonly eye=triple()
  private readonly map
  readonly work
  constructor(private readonly around:Surroundings,list:ShopList){
    this.map=texture3D(around.grid as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):V4}}
    this.work=this.kernel(list)
  }
  /** For an eye at this place, before the card adds it up. `low` is the lowest middle of a window. */
  place({x,y,z}:Pick<Vector3,'x'|'y'|'z'>,count:number,low:number){
    this.count.value=count
    this.eye.value.set(x,y,z)
    if(count)this.corner.value.set(Math.floor(x/GAP)-WIDE/2,Math.floor((low-3)/GAP),Math.floor(z/GAP)-WIDE/2)
  }
  private kernel(list:ShopList){
    const ways=Array.from({length:AROUND},(_,k)=>[Math.cos(k*2*Math.PI/AROUND),Math.sin(k*2*Math.PI/AROUND)] as const)
    return Fn(()=>{
      const cell=vec3(globalId).toVar(),p=cell.add(.5).add(this.corner).mul(GAP).toVar(),faces=Array.from({length:AROUND+2},()=>vec3(0).toVar())
      Loop(int(this.count),({i}:{i:I})=>{
        const {place,light:read,front:looks,size}=list.shop(i),from=place.xyz.sub(p).toVar(),reach=floor(place.w).div(16).toVar()
        If(dot(from,from).lessThan(reach.mul(reach)),()=>{
          const light=read(),front=looks(light).toVar(),delta=turned(from,front).toVar()
          If(delta.z.greaterThan(.04),()=>{
            const pane=size(),gap=away(delta,pane.x).toVar(),much=fades(gap,reach.sub(pane.x)).x.mul(nearby(gap).oneMinus()).toVar()
            If(much.greaterThan(0),()=>{
              const {count,block}=list.blocks(pane.w)
              Loop(count,({i:k}:{i:I})=>{
                const {box,own}=block(k)
                much.mulAssign(past(p.sub(box.xyz),from,vec3(front.y,0,front.x.negate()).mul(pane.x),pane.x,box.w,own))
              })
              const sent=light.rgb.mul(much.mul(pane.z).mul(shaded(delta,gap)).mul(FACE)).toVar(),way=sight(delta,pane.x,pane.y).toVar()
              const x=way.x.mul(front.y).sub(way.z.mul(front.x)).toVar(),z=way.x.mul(front.x).add(way.z.mul(front.y)).negate().toVar()
              ways.forEach(([u,v],k)=>faces[k].addAssign(sent.mul(max(x.mul(u).add(z.mul(v)),0))))
              faces[UP].addAssign(sent.mul(max(way.y,0)))
              faces[DOWN].addAssign(sent.mul(max(way.y.negate(),0)))
            })
          })
        })
      })
      faces.forEach((light,k)=>textureStore(this.around.grid,uvec3(vec3(cell.x,cell.y.add(SHOPS_FROM+k*HIGH),cell.z)),vec4(light,1)).toStack())
    })().compute([WIDE/GROUP,HIGH/2,WIDE/GROUP] as unknown as number,[GROUP,2,GROUP]).setName('Light of shops')
  }
  /** How far the points stand in for the sum at a place, from 0 to 1. */
  share(p:V3):F{
    const off=abs(p.xz.sub(this.eye.xz)).toVar()
    return select(this.count.greaterThan(0),smoothstep(SURE,ENDS,max(off.x,off.y)).oneMinus(),0)
  }
  /** What a leaf at `p` gets of it, which glows on both sides and is too small to show from which eighth of the street its light comes. */
  through(p:V3,n:V3):V3{
    const g=p.div(GAP).sub(this.corner).toVar(),row=clamp(g.y,.5,HIGH-.5).toVar(),way=floor(atan(n.z,n.x).div(2*Math.PI).add(1).mul(AROUND).add(.5)).toVar()
    const face=(k:F)=>this.map.sample(vec3(g.x.div(WIDE),row.add(SHOPS_FROM).add(k.mul(HIGH)).div(this.around.rows),g.z.div(WIDE))).level(float(0)).rgb
    return max(face(mod(way,AROUND)),face(mod(way.add(AROUND/2),AROUND))).mul(length(n.xz)).mul(smoothstep(HIGH-.5,HIGH+3,g.y).oneMinus())
  }
  /** What a surface at `p` that faces `n` gets of it. */
  at(p:V3,n:V3):V3{
    const g=p.div(GAP).sub(this.corner).toVar(),row=clamp(g.y,.5,HIGH-.5).toVar(),sum=vec3(0).toVar()
    const face=(k:F)=>this.map.sample(vec3(g.x.div(WIDE),row.add(SHOPS_FROM).add(k.mul(HIGH)).div(this.around.rows),g.z.div(WIDE))).level(float(0)).rgb
    const flat=length(n.xz).toVar(),turn=atan(n.z,n.x).div(2*Math.PI).add(1).mul(AROUND).toVar(),first=floor(turn).toVar(),part=fract(turn).toVar()
    const towards=(half:number)=>mix(face(mod(first.add(half),AROUND)),face(mod(first.add(half+1),AROUND)),part)
    If(abs(n.y).greaterThan(.02),()=>{sum.assign(face(select(n.y.greaterThan(0),UP,DOWN)).mul(abs(n.y)))})
    If(flat.greaterThan(.01),()=>{
      const before=towards(0).toVar()
      // A stone that leans away from a low light takes less of it than a level one.
      If(n.y.greaterThan(.3),()=>{
        const behind=towards(AROUND/2).toVar()
        sum.subAssign(min(behind.mul(flat),sum.mul(behind).div(max(before.add(behind),1e-5))))
      })
      sum.addAssign(before.mul(flat))
    })
    return sum.mul(smoothstep(HIGH-.5,HIGH+3,g.y).oneMinus())
  }
}
/** What an awning, and the frame around the glass, leave of the light. `gap` is the square of the metres to the window. */
export const shaded=(delta:V3,gap:F):F=>smoothstep(-.8,.1,delta.y.mul(inverseSqrt(dot(delta,delta)))).mul(.9).add(.1)
  .mul(framed(delta,gap))
export const framed=(delta:V3,gap:F):F=>smoothstep(0,.35,delta.z.mul(inverseSqrt(gap))).mul(smoothstep(.04,.15,delta.z))

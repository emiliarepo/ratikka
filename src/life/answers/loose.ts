import type {StorageInstancedBufferAttribute} from 'three/webgpu'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,cos,exp,float,floor,fract,instanceIndex,instancedArray,int,length,max,min,mix,select,sign,sin,step,storage,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../../render/gpu/display.js'
import {number,pair} from '../../render/gpu/nodes.js'
import {BEAT,BODIES,type Air} from '../../render/stir/air.js'
import {cellKey,localSurface,type Tile} from '../../town/ground/spatial.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** The ground below them: so many heights to a side, that far apart. Kerbs have to show in it. */
const SIDE=192,GAP=.25
/** Heights looked up in a picture, and the height that stands for a wall. */
const LOOKS=700,WALL=40,UNKNOWN=-9000

/** Leaves, paper and blossom that lie loose. The wind of whatever drives past lifts them, they tumble in the air, sink, and stay where they come down.
 * Where each of them is lives on the graphics card alone. */
export function createLoose(display:Display,air:Air,spot:StorageInstancedBufferAttribute,lift:number,tiles:ReadonlyMap<string,Tile>){
  const total=spot.count,home=storage(spot,'vec4').toReadOnly(),places=instancedArray(total,'vec4'),ways=instancedArray(total,'vec4')
  const heights=instancedArray(SIDE*SIDE,'vec2'),low=storage(heights.value,'vec2').toReadOnly(),table=heights.value.array as Float32Array,stamp=new Int32Array(SIDE*SIDE*2).fill(2**30),soaked=number(),eye=pair()
  table.fill(UNKNOWN)
  const floorAt=(p:V2)=>{
    const q=floor(p.div(GAP).add(.5)).toVar(),c=q.sub(floor(q.div(SIDE)).mul(SIDE)).toVar(),off=abs(p.sub(eye)).toVar()
    return select(max(off.x,off.y).lessThan(SIDE*GAP/2-1),low.element(int(c.x.add(c.y.mul(SIDE)).add(.5))).x,UNKNOWN) as unknown as F
  }
  const step_=Fn(()=>{
    const from=home.element(instanceIndex).toVar(),at=places.element(instanceIndex).toVar(),way=ways.element(instanceIndex).toVar()
    // A tree that comes near lays its leaves anew. `from.w` changes with each time.
    If(way.w.notEqual(from.w),()=>{at.assign(vec4(from.xyz,0));way.assign(vec4(0,0,0,from.w))})
    If(length(at.xz.sub(eye)).lessThan(30),()=>{
      const own=fract(sin(float(instanceIndex).mul(12.9898)).mul(43758.5453)).toVar(),other=fract(own.mul(71.7)).toVar(),time=air.beats.mul(BEAT)
      const wind=air.airAt(at.xz).toVar(),hard=length(wind.xy).add(wind.z.mul(1.5)).toVar(),here=floorAt(at.xz).toVar()
      const ground=select(here.lessThan(UNKNOWN+1),from.y,here.add(lift).add(other.mul(.03))).toVar(),aloft=at.y.sub(ground).toVar()
      // Some lie flat and stick, more of them when it is wet.
      const holds=mix(.45,2.3,own.mul(own)).mul(soaked.mul(1.7).add(1)),moves=length(way.xyz).greaterThan(.02).or(aloft.greaterThan(.08))
      If(moves.or(hard.greaterThan(holds)),()=>{
        const down=step(aloft,.02).toVar()
        If(down.greaterThan(0).and(hard.greaterThan(holds)),()=>{
          // The first tug tears it off the ground.
          way.y.assign(max(way.y,wind.z.mul(other.mul(.75).add(.28)).min(2.6)))
        })
        const high=exp(max(aloft,0).div(-1.5)).toVar(),p=at.xyz
        const eddy=vec3(sin(p.z.mul(1.9).add(time.mul(4.1)).add(own.mul(4))),sin(p.x.mul(1.6).add(p.z.mul(1.3)).sub(time.mul(3.3)).add(other.mul(5))).add(.6),cos(p.x.mul(2.2).sub(time.mul(4.7)).add(own.mul(4)))).mul(wind.z).mul(high)
        const wish=vec3(wind.x.mul(high),own.mul(.5).add(.45).negate(),wind.y.mul(high)).add(eddy.mul(vec3(.75,1.05,.75))).toVar()
        way.xyz.addAssign(wish.sub(way.xyz).mul(1-Math.exp(-BEAT*4.6)))
        const next=at.xyz.add(way.xyz.mul(BEAT)).toVar()
        // No leaf goes through a wall, or through a tram: below the floor there is little room, and the sides push it out.
        Loop(BODIES,({i}:{i:Node<'int'>})=>{
          If(float(i).lessThan(air.count),()=>{
            const {spot:body,shape,speed,along,side}=air.seen(next.xz,i),deep=shape.y.add(.06).sub(abs(side)).toVar()
            If(abs(along).lessThan(shape.x).and(deep.greaterThan(0)).and(speed.greaterThan(1)),()=>{
              If(aloft.lessThan(.3),()=>{next.y.assign(min(next.y,ground.add(.27)))}).ElseIf(aloft.lessThan(3.6),()=>{
                next.xz.addAssign(vec2(body.w.negate(),body.z).mul(sign(side)).mul(min(deep,.14)))
              })
            })
          })
        })
        const there=floorAt(next.xz).toVar()
        // Nor up a kerb, unless it flies: there they gather.
        If(there.greaterThan(at.y.add(select(aloft.lessThan(.1),.06,.4))),()=>{next.xz.assign(at.xz);way.x.mulAssign(-.2);way.z.mulAssign(-.2)}).ElseIf(there.greaterThan(UNKNOWN+1),()=>{ground.assign(there.add(lift).add(other.mul(.03)))})
        If(next.y.lessThanEqual(ground),()=>{
          // It slides a little and lies.
          next.y.assign(ground)
          way.y.assign(0)
          way.xz.mulAssign(Math.exp(-BEAT*8))
          If(length(way.xz).lessThan(.14),()=>{way.xz.assign(vec2(0))})
        })
        at.assign(vec4(next,at.w.add(length(way.xyz).mul(own.sub(.5)).mul(BEAT*7))))
      })
    })
    places.element(instanceIndex).assign(at)
    ways.element(instanceIndex).assign(way)
  })().compute(total)
  step_.setName('Loose leaves')
  air.follow(()=>step_)
  let row=0
  const lie=storage(places.value,'vec4').toReadOnly(),go=storage(ways.value,'vec4').toReadOnly()
  return {
    /** Nodes for the vertex shader: where a leaf is, with how far it has turned, and how it flies in metres a second. */
    place:lie.element(instanceIndex) as unknown as V4,way:go.element(instanceIndex) as unknown as V4,
    /** The height of the ground at a place, or far below or above it where nothing can lie. */
    floorAt,
    /** Look up the ground as the eye moves on, a little in each picture. `whole` does it all at once. */
    update(at:{x:number;z:number},wet:number,whole:boolean){
      soaked.value=wet
      eye.value.set(at.x,at.z)
      const x0=Math.floor(at.x/GAP)-SIDE/2,z0=Math.floor(at.z/GAP)-SIDE/2
      let budget=whole?Infinity:LOOKS,first=Infinity,last=-1
      for(let n=0;n<SIDE&&budget>0;n++,row=(row+1)%SIDE){
        const z=z0+((row-z0)%SIDE+SIDE)%SIDE
        for(let c=0;c<SIDE;c++){
          const x=x0+((c-x0)%SIDE+SIDE)%SIDE,i=row*SIDE+c
          if(stamp[i*2]===x&&stamp[i*2+1]===z)continue
          const px=x*GAP,pz=z*GAP,tile=tiles.get(cellKey(px,pz))
          if(!tile){table[i*2]=UNKNOWN;continue}
          const {y,blocked}=localSurface(tile,px,pz)
          table[i*2]=blocked?y+WALL:y
          stamp[i*2]=x;stamp[i*2+1]=z
          first=Math.min(first,i);last=Math.max(last,i)
          budget--
        }
      }
      if(last<0)return
      heights.value.addUpdateRange(first*2,(last-first+1)*2)
      heights.value.needsUpdate=true
    },
    /** Only so many of them are in use, the first ones. */
    only(n:number){step_.count=n},
    dispose(){step_.dispose()}
  }
}
export type Loose=ReturnType<typeof createLoose>

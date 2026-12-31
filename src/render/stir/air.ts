import {HalfFloatType,LinearFilter,RepeatWrapping,Vector4} from 'three'
import {StorageTexture,type ComputeNode,type Node,type Texture as GpuTexture} from 'three/webgpu'
import {Fn,If,Loop,abs,dot,exp,float,floor,instanceIndex,instancedArray,int,length,max,min,mix,normalize,select,sign,smoothstep,step,texture,textureStore,uint,uvec2,vec2,vec4} from 'three/tsl'
import {listed} from '../dry.js'
import type {Display} from '../gpu/display.js'
import {number,pair} from '../gpu/nodes.js'
import {initialLevel} from '../levels.js'

/** What passing vehicles do to the air of a street. Each pushes air ahead of itself, drags some along its sides and pulls a wake behind it that
 * tumbles on for some seconds. It is one field over the ground around the eye. A shader asks `rush`, and what moves by itself in steps asks `airAt`.
 *
 * The field goes on in steps of one 60th of a second, whatever the pictures do, so 15 and 60 pictures a second give the same. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** Cells to a side, and metres to a cell. Ultra looks twice as far, as snow lies there that must not end within sight. The cells keep their places in the city, and those that the eye leaves behind come back on the other side. */
const SIDE=initialLevel.passes===3?256:128,CELL=.5
export const SPAN=SIDE*CELL
export const BEAT=1/60
/** Bodies that stir the air at once, and the most steps to a picture. */
export const BODIES=12,MOST=16
/** Seconds after which a third of the wind, and of its tumbling, is left. */
const CALMS=.95,SETTLES=1.7
/** How fast powder comes down where the air tumbles: a tram at 40 km/h lays an eighth of the most beside itself. The share that is left after a
 * second below a body. Seconds in which feet and brooms take two thirds, or a busy street would turn white from wall to wall. */
const LAYS=.1,SWEPT=.02,WEARS=900

/** One stiff piece of a vehicle: its middle, which way it goes, half its length and width, its metres a second, and how much air it moves: 1 for a tram. */
export interface Passer {x:number;z:number;tx:number;tz:number;half:number;wide:number;speed:number;bulk:number;/** Whether it is the first or the last piece. */nose:boolean;tail:boolean;/** It pushes a blade. */plough?:unknown}

/** Whether anything here may answer to a passing vehicle: on High and Ultra. */
export const stirs=()=>!initialLevel.compact&&initialLevel.detail===2

let held:StorageTexture|undefined
const middle=pair()
/** The field as a picture: wind east and south, how hard it tumbles, and the powder that has settled, from 0 to 1. */
export const airSheet=()=>{
  if(!held){
    held=new StorageTexture(SIDE,SIDE)
    Object.assign(held,{name:'Air of the street',type:HalfFloatType,wrapS:RepeatWrapping,wrapT:RepeatWrapping,minFilter:LinearFilter,magFilter:LinearFilter,generateMipmaps:false})
  }
  return held
}
/** The wind of passing vehicles at a place on the ground: east and south in metres a second, and how hard it tumbles. */
export const rush=(at:V2)=>{
  const off=abs(at.sub(middle)).toVar(),near=smoothstep(SPAN/2-6,SPAN/2-1,max(off.x,off.y)).oneMinus()
  return (texture(airSheet() as unknown as GpuTexture,at.div(SPAN)).level(float(0)) as unknown as V4).mul(near)
}
/** How far that wind lays something down that stands: 0 to about 1.6, with its way. */
export const lays=(wind:V4)=>wind.xy.mul(.62).div(length(wind.xy).mul(.34).add(1)) as unknown as V2

export function createAir(display:Display){
  const state=instancedArray(SIDE*SIDE*2,'vec4'),from=number(),back=number(),count=number(),powder=number(),corner=pair(),before=pair(1e6,1e6)
  const spots=Array.from({length:BODIES},()=>new Vector4()),forms=Array.from({length:BODIES},()=>new Vector4()),at=listed(spots),form=listed(forms)
  const wrap=(cell:V2)=>cell.sub(floor(cell.div(SIDE)).mul(SIDE)),index=(cell:V2,half:F)=>{const c=wrap(cell).toVar();return int(c.x.add(c.y.mul(SIDE)).add(half.mul(SIDE*SIDE)).add(.5))}
  const read=(p:V2,half:F)=>{
    const q=p.div(CELL).sub(.5).toVar(),base=floor(q).toVar(),f=q.sub(base).toVar(),one=(x:number,y:number)=>state.element(index(base.add(vec2(x,y)),half))
    return mix(mix(one(0,0),one(1,0),f.x),mix(one(0,1),one(1,1),f.x),f.y) as unknown as V4
  }
  /** Where a body was `back` seconds ago, seen from a place: metres along it and to its right, with its half length and width. */
  const seen=(p:V2,i:Node<'int'>)=>{
    const spot=at.element(i).toVar(),shape=form.element(i).toVar(),speed=abs(shape.z).toVar(),off=p.sub(spot.xy).add(spot.zw.mul(speed.mul(back))).toVar()
    return {spot,shape,speed,along:dot(off,spot.zw).toVar(),side:off.y.mul(spot.z).sub(off.x.mul(spot.w)).toVar()}
  }
  const move=Fn(()=>{
    const cell=vec2(float(instanceIndex.mod(uint(SIDE))),float(instanceIndex.div(uint(SIDE)))).toVar(),place=corner.add(wrap(cell.sub(corner))).toVar(),p=place.add(.5).mul(CELL).toVar()
    const old=place.sub(before).toVar(),known=step(0,min(old.x,old.y)).mul(step(max(old.x,old.y),SIDE-.5)).toVar()
    const was=state.element(index(place,from)).toVar(),air=vec4(0).toVar(),lies=was.w.mul(known).toVar()
    If(known.greaterThan(0),()=>{air.assign(read(p.sub(was.xy.mul(BEAT)),from))})
    air.xy.mulAssign(Math.exp(-BEAT/CALMS))
    air.z.mulAssign(Math.exp(-BEAT/SETTLES))
    Loop(BODIES,({i}:{i:Node<'int'>})=>{
      If(float(i).lessThan(count),()=>{
        const {spot,shape,speed,along,side}=seen(p,i),half=shape.x,out=max(abs(side).sub(shape.y),0).toVar(),bulk=abs(shape.w).toVar(),nose=step(0,shape.w),tail=step(0,shape.z)
        const right=vec2(spot.w.negate(),spot.z).mul(sign(side)).toVar(),ahead=along.sub(half).toVar(),behind=along.negate().sub(half).toVar()
        // The bow wave parts before the nose.
        const bow=exp(max(ahead,0).div(1.9).pow2().negate()).mul(exp(out.div(1.7).pow2().negate())).mul(step(-.6,ahead)).mul(nose).mul(bulk).toVar()
        const parts=normalize(spot.zw.mul(ahead.add(1.4)).add(right.mul(abs(side).add(.01))))
        // Along its sides the layer that it drags grows with every metre.
        const thick=mix(.5,1.6,smoothstep(0,14,half.sub(along))).mul(bulk.mul(.5).add(.5)),beside=step(abs(along),half).mul(exp(out.div(thick).negate())).mul(bulk).toVar()
        // Behind the tail air rushes in from both sides and follows.
        const gap=smoothstep(-.8,.3,behind).mul(exp(max(behind,0).div(-3.2))).mul(exp(out.div(2.1).pow2().negate())).mul(tail).mul(bulk).toVar()
        const wish=(share:F)=>min(share.mul(1-Math.exp(-BEAT*15)),1)
        air.xy.assign(mix(air.xy,parts.mul(speed).mul(.6),wish(bow)))
        air.xy.assign(mix(air.xy,spot.zw.mul(.46).add(right.mul(.07)).mul(speed),wish(beside)))
        air.xy.assign(mix(air.xy,spot.zw.mul(.62).sub(right.mul(smoothstep(0,1.4,abs(side))).mul(.22)).mul(speed),wish(gap)))
        lies.mulAssign(select(out.greaterThan(0).or(abs(along).greaterThan(half)).or(speed.lessThan(.5)),1,Math.pow(SWEPT,BEAT)))
        const wild=speed.mul(max(bow.mul(.16),max(beside.mul(.24),gap.mul(.52)))).toVar()
        air.z.addAssign(max(wild.sub(air.z),0).mul(1-Math.exp(-BEAT*18)))
      })
    })
    // It comes down where the wind drops, and a strong one carries it on. Without snow there is none.
    lies.addAssign(air.z.mul(powder).mul(smoothstep(1.2,4.5,length(air.xy)).oneMinus()).mul(lies.oneMinus()).mul(BEAT*LAYS))
    lies.mulAssign(step(.01,powder).mul(Math.exp(-BEAT/WEARS)))
    air.xyz.mulAssign(step(.003,length(air.xyz)))
    state.element(index(place,from.oneMinus())).assign(vec4(air.xyz,lies))
  })().compute(SIDE*SIDE)
  move.setName('Air of the street')
  const show=Fn(()=>{
    const x=instanceIndex.mod(uint(SIDE)),y=instanceIndex.div(uint(SIDE))
    textureStore(airSheet(),uvec2(x,y),state.element(int(instanceIndex).add(int(from.mul(SIDE*SIDE).add(.5))))).toStack()
  })().compute(SIDE*SIDE)
  show.setName('Air for the shaders')
  let left=0,rests=0,calm=Infinity
  const followers:(()=>ComputeNode)[]=[]
  return {
    /** The field at a place, for whatever goes on in the same steps. */
    airAt:(p:V2)=>read(p,from),
    seen,count,
    /** Whether anything passed within the last seconds. */
    get stirred(){return calm<60*12},
    /** Goes on for a while although nothing passes, for whoever has something new to lay out. */
    wake(){rests=0},
    /** Has `node` run after every step of the air. */
    follow(node:()=>ComputeNode){followers.push(node)},
    /** How many steps that was. Whoever follows takes its time from it. */
    beats:number(),
    update(seconds:number,eye:{x:number;z:number},passers:readonly Passer[],/** How much loose snow there is to carry, from 0 to 1. */loose=0){
      powder.value=loose
      // A picture that comes late must not make the street forget its powder.
      const leap=!(seconds>=0)
      if(leap){before.value.set(1e6,1e6);left=0}
      else left+=seconds
      const n=Math.min(MOST,Math.floor(left/BEAT+1e-4))
      if(left>MOST*BEAT)left=n*BEAT
      if(passers.length)rests=calm=0
      else{rests+=n;calm+=n}
      // Long after the last one nothing moves any more.
      // But the powder keeps its places only while the field goes along with the eye.
      const {x,y}=before.value,away=loose>0&&Math.max(Math.abs(eye.x/CELL-SIDE/2-x),Math.abs(eye.z/CELL-SIDE/2-y))>4
      if(!n&&!leap||rests>60*20&&!leap&&!away)return
      count.value=Math.min(BODIES,passers.length)
      for(let i=0;i<count.value;i++){
        const b=passers[i]
        spots[i].set(b.x,b.z,b.tx,b.tz)
        forms[i].set(b.half,b.wide,Math.max(.001,b.speed)*(b.tail?1:-1),b.bulk*(b.nose?1:-1))
      }
      corner.value.set(Math.floor(eye.x/CELL)-SIDE/2,Math.floor(eye.z/CELL)-SIDE/2)
      for(let i=0;i<Math.max(n,leap?1:0);i++){
        left-=leap?0:BEAT
        back.value=Math.max(0,left)
        this.beats.value=(this.beats.value+1)%36000
        display.compute(move)
        before.value.copy(corner.value)
        from.value=1-from.value
        for(const node of followers)display.compute(node())
      }
      middle.value.set(eye.x,eye.z)
      display.compute(show)
    },
    dispose(){move.dispose();show.dispose()}
  }
}
export type Air=ReturnType<typeof createAir>

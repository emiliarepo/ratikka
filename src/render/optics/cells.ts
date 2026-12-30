import type {Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,atomicAdd,atomicLoad,atomicStore,cos,cross,dot,float,floor,fract,globalId,instanceIndex,instancedArray,int,ivec3,length,log2,max,min,mix,mod,normalize,select,sin,smoothstep,sqrt,step,storage,
  uint,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import type {Bounce} from './bounce.js'
import {inOwnCar,type CinemaUniforms} from './cinema.js'
import type {CasterCity} from './distance.js'
import {createRays} from './rays.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type U=Node<'uint'>
type I=Node<'int'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Places in the list of cells, and how many of them a cell may try. */
const PLACES=1<<19,TRIES=6
/** Metres along a side of the smallest cells, and metres from the eye up to which they are that small. Further on they double. */
const SIZE=.1,NEAR=9
/** Rays in each picture, spread evenly over it. */
const ACROSS=320,DOWN=184,GROUP=8
/** Maximum unique cells a single `trace` dispatch can write (1 base + 2 larger LODs per ray), fold dispatch width, and rolling sweep slices. */
const MAX_TOUCHED=ACROSS*DOWN*3,FOLD_THREADS=1<<15,FOLD_PASSES=Math.ceil(MAX_TOUCHED/FOLD_THREADS),SWEEP_SLICES=32,SWEEP_GROUP=64
/** While a cell knows less than `SHY` rays, it listens to a larger one around it that knows at least `WISER` times as many. What it hears
 * counts as much as `HEARSAY` rays, and what the grid guesses for a new cell counts far less. On the picture the larger ones fill in until a
 * cell knows `SURE` rays. Without that, a wall would have blots. */
const HEARSAY=24,GUESS=4,SHY=96,WISER=8,SURE=160
/** A ray first looks for places that know less than `YOUNG` rays, and takes the last of so many it looked at. */
const LOOKS=4,YOUNG=256
/** Rays that a cell remembers, how many while houses arrive, once the sun has moved on and after a jump of the clock, and pictures after
 * which a cell that nobody saw makes room. */
const MEMORY=1024,HASTY=64,MOVED=16,JUMPED=1,PATIENCE=600
/** Light is added up in whole numbers. */
const FINE=1024
/** Metres that a ray goes among the triangles. */
const REACH=150
/** How far, in metres, what the picture shows may stand from the triangles, on walls and on the ground. People, cars and posts are further off. */
const WALL=.35,FLOOR=.7

/** One uint out of another, with nothing left of its order. */
const mixed=(v:U)=>{
  const s=v.mul(uint(747796405)).add(uint(2891336453)).toVar(),w=s.shiftRight(s.shiftRight(uint(28)).add(uint(4))).bitXor(s).mul(uint(277803737)).toVar()
  return w.shiftRight(uint(22)).bitXor(w).toVar()
}
const unit=(v:U)=>float(v.shiftRight(uint(8))).div(16777216)

/** The light on every surface that the eye sees, kept where it falls. The street is cut into cells, small ones close by. Rays leave
 * from what the picture shows and add what they meet to the cell they left from. A cell keeps its light for as long as it is in
 * sight, so the light stands still however fast the tram goes. */
export function createCells(display:Display,space:Space,u:OpticsUniforms,bounce:Bounce,city:CasterCity,cinema:CinemaUniforms){
  const rays=createRays(city),keys=instancedArray(PLACES,'uint').toAtomic(),inbox=instancedArray(PLACES*4,'uint').toAtomic(),ages=instancedArray(PLACES,'float')
  const held=instancedArray(PLACES,'vec4'),touched=instancedArray(MAX_TOUCHED,'uint'),touchedCount=instancedArray(2,'uint').toAtomic()
  const names=storage(keys.value,'uint').toReadOnly(),known=storage(held.value,'vec4').toReadOnly()
  const turn=number(),memory=number(MEMORY),share=number(),sweepBase=number()
  const metres=(level:F)=>level.exp2().mul(SIZE)
  /** The side of a small box that a surface lies on. */
  const faceOf=(n:V3)=>{
    const a=abs(n).toVar()
    return select(a.y.greaterThan(max(a.x,a.z)),step(0,n.y),select(a.x.greaterThan(a.z),step(0,n.x).add(2),step(0,n.z).add(4)))
  }
  const nameOf=(cell:Node<'ivec3'>,level:F,face:F)=>{
    const a=mixed(uint(cell.x).add(mixed(uint(cell.y).add(mixed(uint(cell.z).add(uint(level.mul(8).add(face)))))))).toVar()
    return {first:a.bitAnd(uint(PLACES-1)).toVar(),name:mixed(a.add(uint(cell.x)).bitXor(uint(cell.z).mul(uint(73856093)))).bitOr(uint(1)).toVar()}
  }
  const inPlace=(first:U,i:I)=>first.add(uint(i)).bitAnd(uint(PLACES-1)).toVar()
  /** Where a cell is, or -1, and the first free place for it. */
  const lookUp=(cell:Node<'ivec3'>,level:F,face:F)=>{
    const {first,name}=nameOf(cell,level,face),at=int(-1).toVar(),free=int(-1).toVar()
    Loop(TRIES,({i}:{i:I})=>{
      const o=inPlace(first,i),there=atomicLoad(keys.element(o)).toVar()
      If(there.equal(name),()=>{at.assign(int(o));Break()}).ElseIf(there.equal(uint(0)).and(free.lessThan(0)),()=>{free.assign(int(o))})
    })
    return {at,free,name}
  }

  const trace=Fn(()=>{
    const id=vec2(globalId.xy).toVar(),seed=mixed(uint(id.x).add(uint(id.y).mul(uint(ACROSS))).add(uint(turn).mul(uint(ACROSS*DOWN)))).toVar()
    const chance=()=>{seed.assign(mixed(seed));return unit(seed).toVar()}
    const away=float(0).toVar(),n=vec3(0).toVar(),p=vec3(0).toVar(),at=int(-1).toVar(),size=float(0).toVar()
    Loop(LOOKS,({i:look}:{i:I})=>{
      const spot=select(look.equal(int(0)),id.add(vec2(chance(),chance())).div(vec2(ACROSS,DOWN)),vec2(chance(),chance()))
      const uv=floor(spot.div(space.pixel)).add(.5).mul(space.pixel).toVar()
      away.assign(space.rangeAt(uv))
      at.assign(-1)
      const eye=space.ray(uv).mul(away).toVar()
      // The tram takes its own cells along, so they would never last.
      If(away.greaterThan(.6).and(away.lessThan(600)).and(inOwnCar(eye,away,cinema).not()),()=>{
        n.assign(u.world.mul(vec4(space.normalAt(eye,uv),0)).xyz.normalize())
        p.assign(u.world.mul(vec4(eye,1)).xyz)
        const lod=max(0,log2(length(eye).div(NEAR))).toVar(),level=floor(lod).add(step(chance(),fract(lod))).toVar()
        const found=lookUp(ivec3(floor(p.div(metres(level)))),level,faceOf(n))
        at.assign(found.at)
        size.assign(level)
        // Two cells can take the same place in one picture, and the last one keeps it. So no light goes in before the next picture.
        If(at.lessThan(0).and(found.free.greaterThanEqual(0)),()=>{
          // The triangles hold nothing that moves. On a person or a car the cells would stay behind and show as patches.
          const lies=rays.strike(p.add(n.mul(.05)),n.negate(),mix(float(WALL),float(FLOOR),step(.7,n.y)),float(0)).found
          If(lies.greaterThanEqual(0),()=>{
            atomicStore(keys.element(found.free),found.name)
            ages.element(found.free).assign(turn)
          })
        })
      })
      If(at.greaterThanEqual(0).and(known.element(at).w.lessThan(YOUNG)),()=>{Break()})
    })
    If(at.greaterThanEqual(0),()=>{
      const writeSlot=int(uint(turn).bitAnd(uint(1)))
      const markTouched=(cell:I)=>{
        const slot=atomicAdd(touchedCount.element(writeSlot),uint(1)).toVar()
        If(slot.lessThan(uint(MAX_TOUCHED)),()=>{touched.element(slot).assign(uint(cell))})
      }
      const o=at.mul(4).toVar(),before=atomicAdd(inbox.element(o.add(3)),uint(1)).toVar(),rayed=known.element(at).w.toVar()
      If(before.equal(uint(0)),()=>{markTouched(at)})
      // Each ray of a cell goes where the ones before it left the largest gap. Twenty of them know as much as a hundred that go by chance.
      const own=mixed(uint(at)).toVar(),count=select(rayed.lessThan(memory),rayed,mod(turn,2048).mul(5)).add(float(before)).toVar()
      const a=fract(count.mul(.7548777).add(unit(own))).mul(6.2831853).toVar(),h=fract(count.mul(.5698403).add(unit(mixed(own)))).toVar(),r=sqrt(h),side=normalize(cross(select(abs(n.y).lessThan(.9),vec3(0,1,0),vec3(1,0,0)),n)).toVar()
      const d=side.mul(cos(a).mul(r)).add(cross(n,side).mul(sin(a).mul(r))).add(n.mul(sqrt(h.oneMinus().max(0)))).normalize().toVar()
      const light=min(bounce.arriving(p.add(n.mul(away.mul(.0015).add(.012))),d,chance(),rays,REACH),vec3(16)).toVar()
      const put=(o:I,light:V3)=>{(['r','g','b'] as const).forEach((c,k)=>{atomicAdd(inbox.element(o.add(k)),uint(light[c].mul(FINE)))})}
      put(o,light)
      // The larger cells around hear of every ray too, so they know the light long before the small ones do.
      const around=vec4(0).toVar(),enough=max(rayed.mul(WISER),HEARSAY*2).toVar()
      Loop(2,({i}:{i:I})=>{
        const level=size.add(float(i)).add(1).toVar(),{at:larger,free,name}=lookUp(ivec3(floor(p.div(metres(level)))),level,faceOf(n))
        If(larger.greaterThanEqual(0),()=>{
          const into=larger.mul(4).toVar()
          put(into,light)
          const prev=atomicAdd(inbox.element(into.add(3)),uint(1)).toVar()
          If(prev.equal(uint(0)),()=>{markTouched(larger)})
          If(around.w.lessThan(enough),()=>{around.assign(known.element(larger))})
        }).ElseIf(free.greaterThanEqual(0),()=>{
          atomicStore(keys.element(free),name)
          ages.element(free).assign(turn)
        })
      })
      const knows=around.w.greaterThanEqual(enough).toVar()
      If(before.equal(uint(0)).and(rayed.lessThan(SHY)).and(knows.or(rayed.equal(0))),()=>{
        const worth=select(knows,HEARSAY,GUESS).toVar()
        If(knows.not(),()=>{around.assign(vec4(bounce.light(p,n,mix(u.groundFill,u.skyFill,n.y.mul(.5).add(.5))).mul(.8),0))})
        put(o,min(around.rgb,vec3(16)).mul(worth))
        atomicAdd(inbox.element(o.add(3)),uint(worth))
      })
    })
  })().computeKernel([GROUP,GROUP,1])
  trace.setName('Light, traced')

  // Fold only cells touched by `trace` this frame (double-buffered count so clearing needs no extra pass).
  const fold=Fn(()=>{
    const i=int(instanceIndex).toVar(),readSlot=int(uint(turn).bitAnd(uint(1)))
    const rawCount=int(atomicLoad(touchedCount.element(readSlot))).toVar()
    const count=select(rawCount.lessThan(int(MAX_TOUCHED)),rawCount,int(MAX_TOUCHED)).toVar()
    If(i.equal(int(0)),()=>{atomicStore(touchedCount.element(readSlot.bitXor(int(1))),uint(0))})
    Loop(FOLD_PASSES,({i:pass}:{i:I})=>{
      const idx=i.add(pass.mul(int(FOLD_THREADS))).toVar()
      If(idx.greaterThanEqual(count),()=>{Break()})
      const c=int(touched.element(idx)).toVar(),o=c.mul(4).toVar(),mine=held.element(c)
      const came=float(atomicLoad(inbox.element(o.add(3)))).toVar()
      If(came.greaterThan(0),()=>{
        const sum=vec3(float(atomicLoad(inbox.element(o))),float(atomicLoad(inbox.element(o.add(1)))),float(atomicLoad(inbox.element(o.add(2))))).div(FINE).toVar()
        const had=min(mine.w,memory).toVar(),now=had.add(came).toVar()
        mine.assign(vec4(mine.rgb.mul(had).add(sum).div(now),select(memory.greaterThanEqual(MEMORY),min(now,memory),now)))
        ages.element(c).assign(turn)
        for(let k=0;k<4;k++)atomicStore(inbox.element(o.add(k)),uint(0))
      })
    })
  })().compute(FOLD_THREADS)
  fold.setName('Light, kept')

  // Evict stale cells in rolling 1/32 slices during steady rides, and sweep all slots when `memory` drops (clock jump / sun step / bare tiles).
  const sweep=Fn(()=>{
    const i=int(globalId.x).add(int(sweepBase)).toVar()
    If(atomicLoad(keys.element(i)).greaterThan(uint(0)),()=>{
      const mine=held.element(i)
      If(turn.sub(ages.element(i)).greaterThan(PATIENCE),()=>{
        atomicStore(keys.element(i),uint(0))
        mine.assign(vec4(0))
      }).ElseIf(mine.w.greaterThan(memory),()=>{mine.w.assign(memory)})
    })
  })().computeKernel([SWEEP_GROUP,1,1])
  sweep.setName('Light, swept')

  /** The light on a surface at `p` that faces `n`, `far` metres from the eye, times W, which says how well it is known, from 0 to 1. */
  const at=(p:V3,n:V3,far:F)=>{
    const sum=vec4(0).toVar(),lod=max(0,log2(far.div(NEAR))).toVar(),face=faceOf(n).toVar()
    Loop(3,({i}:{i:I})=>{
      If(sum.w.lessThan(.99),()=>{
        const level=floor(lod).add(float(i)).toVar(),g=p.div(metres(level)).sub(.5).toVar(),low=floor(g).toVar(),f=g.sub(low).toVar()
        const own=vec4(0).toVar(),found=float(0).toVar(),sure=float(0).toVar()
        Loop(8,({i:c}:{i:I})=>{
          const corner=vec3(float(c.bitAnd(int(1))),float(c.shiftRight(int(1)).bitAnd(int(1))),float(c.shiftRight(int(2)))).toVar()
          const part=mix(f.oneMinus(),f,corner).toVar(),w=part.x.mul(part.y).mul(part.z).toVar(),done=float(0).toVar()
          If(w.greaterThan(.004),()=>{
            const {first,name}=nameOf(ivec3(low.add(corner)),level,face)
            Loop(TRIES,({i:k}:{i:I})=>{
              If(done.lessThan(.5),()=>{
                const o=inPlace(first,k)
                If(names.element(o).equal(name),()=>{
                  // A cell counts by its rays. One that only touches a wall gets few, and would show as a blot on it.
                  const light=known.element(o).toVar()
                  own.addAssign(vec4(light.rgb,1).mul(light.w.mul(w)))
                  sure.addAssign(smoothstep(0,SURE,light.w).mul(w))
                  found.addAssign(w)
                  done.assign(1)
                })
              })
            })
          })
        })
        If(own.w.greaterThan(0),()=>{
          const w=sure.div(found).mul(smoothstep(.02,.2,found)).mul(select(i.equal(int(0)),fract(lod).oneMinus(),1)).mul(sum.w.oneMinus()).toVar()
          sum.addAssign(vec4(own.rgb.div(own.w).mul(w),w))
        })
      })
    })
    return sum
  }

  let times=0,jumps=0,sweepSlice=0
  function update(place:Vector3,by:number){
    share.value=by*Math.min(1,Math.max(0,turn.value-30)/60)
    if(!by||bounce.waiting())return
    rays.follow(place)
    if(!rays.state.houses)return
    turn.value++
    // Light from before a jump of the clock, or from a sky where a house belongs, must not linger.
    const {moved}=bounce
    memory.value=jumps!==moved.jumps?JUMPED:times!==moved.times?MOVED:rays.state.bare?HASTY:MEMORY
    ;({times,jumps}=moved)
    display.compute(trace,[ACROSS/GROUP,DOWN/GROUP,1])
    display.compute(fold)
    if(memory.value<MEMORY){
      sweepBase.value=0
      display.compute(sweep,[PLACES/SWEEP_GROUP,1,1])
    }else{
      sweepBase.value=(sweepSlice++&(SWEEP_SLICES-1))*(PLACES/SWEEP_SLICES)
      display.compute(sweep,[PLACES/SWEEP_SLICES/SWEEP_GROUP,1,1])
    }
  }
  return {at,update,share,dispose(){
    trace.dispose()
    fold.dispose()
    sweep.dispose()
    rays.dispose()
    for(const store of [keys,inbox,ages,held,touched,touchedCount])(store.value as unknown as {dispose?():void}).dispose?.()
  }}
}
export type Cells=ReturnType<typeof createCells>

import type {Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,atomicAdd,atomicLoad,atomicStore,cos,cross,dot,float,floor,fract,globalId,instanceIndex,instancedArray,int,ivec3,length,log2,max,min,mix,mod,normalize,select,sin,smoothstep,sqrt,step,storage,
  uint,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number,triple} from '../gpu/nodes.js'
import type {Bounce} from './bounce.js'
import {inOwnCar,type CinemaUniforms} from './cinema.js'
import type {CasterCity} from './distance.js'
import {Gathering} from './gathering.js'
import {createRays} from './rays.js'
import {eyeInRoom,roomLights,roomShare} from './rooms.js'
import type {Space} from './space.js'
import {planted} from '../rainlight/met.js'
import {LONGEST,walked} from '../rainlight/walked.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type U=Node<'uint'>
type I=Node<'int'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Places in the list of cells, and how many of them a cell may try. */
/** Metres to the nearest thing that has cells. In a hall one may lean against a wall. */
const BESIDE=.2
/** Sizes of the cells in the air of a room that somebody asks for their light, from the finest on. */
const AIRS=3
const PLACES=1<<19,TRIES=6
/** Metres along a side of the smallest cells, and metres from the eye up to which they are that small. Further on they double. */
const SIZE=.1,NEAR=9
/** Rays in each picture, spread evenly over it. */
const ACROSS=320,DOWN=184,GROUP=8
/** While a cell knows less than `SHY` rays, it listens to a larger one around it that knows at least `WISER` times as many. What it hears
 * counts as much as `HEARSAY` rays, and what the grid guesses for a new cell counts far less. On the picture the larger ones fill in until a
 * cell knows `SURE` rays. Without that, a wall would have blots. */
const HEARSAY=24,GUESS=4,SHY=96,WISER=8,SURE=160
/** A ray first looks for places that know less than `YOUNG` rays, and takes the last of so many it looked at. */
const LOOKS=4,YOUNG=256
/** Rays after which a ray that meets a cell in the street believes it, and how much of the grid's light there is between houses. */
const KNOWS=24,WALLED=.45
/** Metres before a lamp or a pane at which a ray to it ends. */
const CLEAR=.35
/** Rays that a cell remembers, how many while houses arrive, once the sun has moved on and after a jump of the clock, and pictures after
 * which a cell that nobody saw makes room. */
const MEMORY=1024,HASTY=64,MOVED=16,JUMPED=1,PATIENCE=600
/** Four views fill the list. A new cell then takes the place of the one that nobody has seen for longest, if that is at least so many pictures.
 * Without that, whoever ran in from the street found walls with holes in their light. */
const LEFT=90
/** Pictures in which a cell comes into view, however many rays it had in the first. */
const COMES=45
/** How far a cell has come is kept behind the point of the number of its rays. */
const WHOLE=.98
/** Light is added up in whole numbers. */
const FINE=1024
/** Metres that a ray goes among the triangles. */
const REACH=150
/** How far, in metres, what the picture shows may stand before the triangles, on walls and on the ground, and how far behind or below them. The ground
 * of the rays is coarser than the pavement: beside a house it lay above it, and a strip without cells kept the warm light of the sunny street. People,
 * cars and posts are further off. */
const WALL=.3,FLOOR=.65,SUNK=.2,BELOW=.65

/** What moves through a room has no triangles, and what lies behind the eye has no cells. Both have cells of their own with sides of `SIZE` times
 * 2^`COARSE`, under levels that no surface in sight has. */
const COARSE=3,AIR=16,UNSEEN=32

/** The mean of `had` rays once the `sum` of `came` more is in. By the rays alone: W of a cell also has a part behind the point, and with that in it a cell
 * that few rays reach went dark while one stood and looked, down to half its light. */
export const meanWith=(mean:V3,had:F,sum:V3,came:F)=>mean.mul(had).add(sum).div(had.add(came))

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
  const held=instancedArray(PLACES,'vec4')
  const names=storage(keys.value,'uint').toReadOnly(),known=storage(held.value,'vec4').toReadOnly()
  const turn=number(),memory=number(MEMORY),share=number(),eye=triple(),walled=number()
  const metres=(level:F)=>mod(level,AIR).exp2().mul(SIZE),rooms=roomLights()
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
  /** Where a cell is, or -1, and the place for it if there is one. */
  const lookUp=(cell:Node<'ivec3'>,level:F,face:F)=>{
    const {first,name}=nameOf(cell,level,face),at=int(-1).toVar(),free=int(-1).toVar(),longest=float(LEFT).toVar()
    Loop(TRIES,({i}:{i:I})=>{
      const o=inPlace(first,i),there=atomicLoad(keys.element(o)).toVar(),unseen=select(there.equal(uint(0)),1e9,turn.sub(abs(ages.element(o)))).toVar()
      If(there.equal(name),()=>{at.assign(int(o));Break()}).ElseIf(unseen.greaterThan(longest),()=>{free.assign(int(o));longest.assign(unseen)})
    })
    return {at,free,name}
  }
  /** Gives a place to a new cell. An age below zero tells `fold` to forget what was there. */
  const take=(place:I,name:U)=>{
    atomicStore(keys.element(place),name)
    ages.element(place).assign(turn.negate())
  }

  /** What a lamp of the `room` sends to a place, if nothing stands between. */
  const lamplight=(p:V3,n:V3,room:I,chance:()=>F)=>{
    const {way,far,light}=rooms.lampOn(p,n,room,chance,bounce.dome)
    // The lamps stand in their own shades and before their panes, so stop a little before them.
    If(light.r.add(light.g).add(light.b).greaterThan(0).and(far.greaterThan(CLEAR)),()=>{
      If(rays.strike(p,way,far.sub(CLEAR),chance()).found.greaterThanEqual(0),()=>{light.assign(vec3(0))})
    })
    return light
  }
  /** The light on a place `q` of a room that a ray has met. What the eye has seen has cells. What it has not gets its lamps here, and the cells behind it remember them. */
  const indoors=(q:V3,n:V3,light:V3,chance:()=>F)=>{
    const room=rooms.of(q.add(n.mul(.1))).toVar(),housed=select(room.greaterThanEqual(int(0)),1,0).toVar()
    If(housed.greaterThan(0),()=>{
      const lod=max(0,log2(length(q.sub(eye)).div(NEAR))).toVar(),face=faceOf(n).toVar(),found=float(0).toVar(),beside=vec3(chance(),chance(),chance()).sub(.5).toVar()
      Loop(3,({i}:{i:I})=>{
        If(found.lessThan(.5),()=>{
          const level=floor(lod).add(float(i)).toVar(),{at}=lookUp(ivec3(floor(q.div(metres(level)).add(beside))),level,face)
          If(at.greaterThanEqual(0),()=>{
            const own=known.element(at).toVar()
            If(own.w.greaterThan(8),()=>{light.assign(own.rgb);found.assign(1)})
          })
        })
      })
      If(found.lessThan(.5),()=>{
        const level=float(COARSE+UNSEEN),{at,free,name}=lookUp(ivec3(floor(q.div(metres(level)).add(beside))),level,face),own=vec4(0).toVar()
        If(at.greaterThanEqual(0),()=>{own.assign(known.element(at))})
        // Now and then such a place asks again, for a lamp may have gone on.
        If(own.w.greaterThan(24).and(chance().greaterThan(.2)),()=>{light.assign(own.rgb)}).Else(()=>{
          // One more ray from there finds the paint and the light of another wall. As the cells there have asked in the same way, all bounces add up.
          const from=q.add(n.mul(.02)).toVar(),spread=chance().mul(6.2831853).toVar(),rise=chance().mul(2).sub(1).toVar(),flat=sqrt(rise.mul(rise).oneMinus().max(0))
          const way=normalize(n.mul(1.001).add(vec3(cos(spread).mul(flat),rise,sin(spread).mul(flat)))).toVar(),back=vec3(0).toVar()
          const {metres:far,found:end}=rays.strike(from,way,float(REACH),chance())
          If(end.greaterThanEqual(0),()=>{
            const {normal:m,paint}=rays.shapeAt(end,way),there=from.add(way.mul(far)).toVar(),{at:cell}=lookUp(ivec3(floor(there.div(metres(level)).add(vec3(chance(),chance(),chance()).sub(.5)))),level,faceOf(m))
            back.assign(rooms.mean(room,bounce.dome(vec3(0,1,0))))
            If(cell.greaterThanEqual(0),()=>{
              const lit=known.element(cell).toVar()
              If(lit.w.greaterThan(4),()=>{back.assign(lit.rgb.mul(max(paint.rgb,vec3(0))).mul(.9))})
            })
          })
          light.assign(min(lamplight(from,n,room,chance).add(back),vec3(16)))
          If(at.greaterThanEqual(0),()=>{
            const o=at.mul(4).toVar()
            ;(['r','g','b'] as const).forEach((c,k)=>{atomicAdd(inbox.element(o.add(k)),uint(light[c].mul(FINE)))})
            atomicAdd(inbox.element(o.add(3)),uint(1))
          }).ElseIf(free.greaterThanEqual(0),()=>{
            take(free,name)
          })
        })
      })
    })
    return housed
  }

  /** A cell in the street that the eye does not see, larger the further away it is. */
  const unseen=(q:V3,n:V3,chance:()=>F)=>{
    const level=max(0,log2(length(q.sub(eye)).div(NEAR))).sub(1).clamp(0,3).floor().add(COARSE+UNSEEN).toVar()
    return lookUp(ivec3(floor(q.div(metres(level)).add(vec3(chance(),chance(),chance()).sub(.5)))),level,faceOf(n))
  }
  const guessed=(q:V3,n:V3)=>bounce.light(q.add(n.mul(.6)),n,mix(u.groundFill,u.skyFill,n.y.mul(.5).add(.5))).mul(WALLED)
  /** What comes from the sky and the houses to a place `q` of the street that a ray has met. The coarse grid had two and a half times too much of it
   * between houses, and shaded roads shone. What the eye sees has cells. What it does not sends one more ray and remembers, so all bounces add up. */
  const outdoors=(q:V3,n:V3,chance:()=>F)=>{
    const lod=max(0,log2(length(q.sub(eye)).div(NEAR))).toVar(),face=faceOf(n).toVar(),light=vec3(0).toVar(),found=float(0).toVar(),beside=vec3(chance(),chance(),chance()).sub(.5).toVar()
    Loop(3,({i}:{i:I})=>{
      If(found.lessThan(.5),()=>{
        const level=floor(lod).add(float(i)).toVar(),{at}=lookUp(ivec3(floor(q.div(metres(level)).add(beside))),level,face)
        If(at.greaterThanEqual(0),()=>{
          const own=known.element(at).toVar()
          If(own.w.greaterThan(KNOWS),()=>{light.assign(own.rgb);found.assign(1)})
        })
      })
    })
    If(found.lessThan(.5),()=>{
      const {at,free,name}=unseen(q,n,chance),own=vec4(0).toVar()
      If(at.greaterThanEqual(0),()=>{own.assign(known.element(at))})
      If(own.w.greaterThan(KNOWS).and(chance().greaterThan(.15)),()=>{light.assign(own.rgb)}).Else(()=>{
        const spread=chance().mul(6.2831853).toVar(),rise=chance().mul(2).sub(1).toVar(),flat=sqrt(rise.mul(rise).oneMinus().max(0))
        const way=normalize(n.mul(1.001).add(vec3(cos(spread).mul(flat),rise,sin(spread).mul(flat)))).toVar()
        light.assign(min(bounce.arriving(q.add(n.mul(.03)).toVar(),way,chance(),rays,REACH,undefined,undefined,{n,beside:(there,m)=>{
          const {at:cell}=unseen(there,m,chance),back=guessed(there,m).toVar()
          If(cell.greaterThanEqual(0),()=>{
            const lit=known.element(cell).toVar()
            If(lit.w.greaterThan(8),()=>{back.assign(lit.rgb)})
          })
          return back
        }}),vec3(16)))
        If(at.greaterThanEqual(0),()=>{
          const o=at.mul(4).toVar()
          ;(['r','g','b'] as const).forEach((c,k)=>{atomicAdd(inbox.element(o.add(k)),uint(light[c].mul(FINE)))})
          atomicAdd(inbox.element(o.add(3)),uint(1))
        }).ElseIf(free.greaterThanEqual(0),()=>{
          take(free,name)
        })
        // One ray alone is a wild guess, and what the cell has so far steadies it.
        If(own.w.greaterThan(0),()=>{light.assign(light.add(own.rgb.mul(own.w)).div(own.w.add(1)))})
      })
    })
    return light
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
      const open=away.greaterThan(BESIDE).and(away.lessThan(600)).and(inOwnCar(eye,away,cinema).not()).toVar()
      If(open,()=>{
        n.assign(u.world.mul(vec4(space.normalAt(eye,uv),0)).xyz.normalize())
        p.assign(u.world.mul(vec4(eye,1)).xyz)
        // Until a hall has its walls on the card, rays would leave it for the noon outside, and its ceiling took the colour of the roofs above.
        If(walled.lessThan(.5),()=>{open.assign(rooms.of(p.add(n.mul(.1))).lessThan(int(0)))})
      })
      If(open,()=>{
        const lod=max(0,log2(length(eye).div(NEAR))).toVar(),level=floor(lod).add(step(chance(),fract(lod))).toVar()
        const found=lookUp(ivec3(floor(p.div(metres(level)))),level,faceOf(n))
        at.assign(found.at)
        size.assign(level)
        // Two cells can take the same place in one picture, and the last one keeps it. So no light goes in before the next picture.
        If(at.lessThan(0).and(found.free.greaterThanEqual(0)),()=>{
          // The triangles hold nothing that moves. On a person or a car the cells would stay behind and show as patches.
          const lying=step(.7,n.y).toVar(),out=mix(float(SUNK),float(BELOW),lying).toVar()
          const lies=rays.strike(p.add(n.mul(out)),n.negate(),out.add(mix(float(WALL),float(FLOOR),lying)),float(0)).found
          If(lies.greaterThanEqual(0),()=>{
            take(found.free,found.name)
          }).ElseIf(rooms.of(p).greaterThanEqual(int(0)),()=>{
            // Somebody walks here. Light in the air of a room stays true when they have gone on.
            const air=lookUp(ivec3(floor(p.div(metres(float(COARSE))))),float(COARSE+AIR),faceOf(n))
            at.assign(air.at)
            size.assign(COARSE+AIR)
            If(at.lessThan(0).and(air.free.greaterThanEqual(0)),()=>{
              take(air.free,air.name)
            })
          })
        })
      })
      If(at.greaterThanEqual(0).and(known.element(at).w.lessThan(YOUNG)),()=>{Break()})
    })
    If(at.greaterThanEqual(0),()=>{
      const o=at.mul(4).toVar(),before=atomicAdd(inbox.element(o.add(3)),uint(1)).toVar(),rayed=floor(known.element(at).w).toVar()
      // Each ray of a cell goes where the ones before it left the largest gap. Twenty of them know as much as a hundred that go by chance.
      const own=mixed(uint(at)).toVar(),count=select(rayed.lessThan(memory),rayed,mod(turn,2048).mul(5)).add(float(before)).toVar()
      const a=fract(count.mul(.7548777).add(unit(own))).mul(6.2831853).toVar(),h=fract(count.mul(.5698403).add(unit(mixed(own)))).toVar(),r=sqrt(h),side=normalize(cross(select(abs(n.y).lessThan(.9),vec3(0,1,0),vec3(1,0,0)),n)).toVar()
      const d=side.mul(cos(a).mul(r)).add(cross(n,side).mul(sin(a).mul(r))).add(n.mul(sqrt(h.oneMinus().max(0)))).normalize().toVar()
      const room=rooms.of(p.add(n.mul(.1))).toVar(),from=p.add(n.mul(away.mul(.0015).add(.012))).toVar(),light=bounce.arriving(from,d,chance(),rays,REACH,(q,n,light)=>indoors(q,n,light,chance),{inside:room.greaterThanEqual(int(0)),light:select(room.greaterThanEqual(int(0)),rooms.mean(select(room.greaterThanEqual(int(0)),room,int(0)),bounce.dome(vec3(0,1,0))),vec3(0))},{n,beside:(q,n)=>outdoors(q,n,chance)}).toVar()
      If(room.greaterThanEqual(int(0)),()=>{light.addAssign(lamplight(from,n,room,chance))})
      light.assign(min(light,vec3(16)))
      const put=(o:I,light:V3)=>{(['r','g','b'] as const).forEach((c,k)=>{atomicAdd(inbox.element(o.add(k)),uint(light[c].mul(FINE)))})}
      put(o,light)
      // The larger cells around hear of every ray too, so they know the light long before the small ones do.
      const around=vec4(0).toVar(),enough=max(rayed.mul(WISER),HEARSAY*2).toVar()
      Loop(2,({i}:{i:I})=>{
        const level=size.add(float(i)).add(1).toVar(),{at:larger,free,name}=lookUp(ivec3(floor(p.div(metres(level)))),level,faceOf(n))
        If(larger.greaterThanEqual(0),()=>{
          const into=larger.mul(4).toVar()
          put(into,light)
          atomicAdd(inbox.element(into.add(3)),uint(1))
          If(around.w.lessThan(enough),()=>{around.assign(known.element(larger))})
        }).ElseIf(free.greaterThanEqual(0),()=>{
          take(free,name)
        })
      })
      const knows=around.w.greaterThanEqual(enough).toVar()
      If(before.equal(uint(0)).and(rayed.lessThan(SHY)).and(knows.or(rayed.equal(0))),()=>{
        const worth=select(knows,HEARSAY,GUESS).toVar()
        If(knows.not(),()=>{
          around.assign(vec4(bounce.light(p,n,mix(u.groundFill,u.skyFill,n.y.mul(.5).add(.5))).mul(.8),0))
          If(room.greaterThanEqual(int(0)),()=>{around.assign(vec4(rooms.guess(p,n,room,bounce.dome),0))})
        })
        put(o,min(around.rgb,vec3(16)).mul(worth))
        atomicAdd(inbox.element(o.add(3)),uint(worth))
      })
    })
  })().computeKernel([GROUP,GROUP,1])
  trace.setName('Light, traced')

  const fold=Fn(()=>{
    const i=instanceIndex.toVar(),o=int(i).mul(4).toVar(),mine=held.element(i),age=ages.element(i)
    If(atomicLoad(keys.element(i)).greaterThan(uint(0)),()=>{
      const came=float(atomicLoad(inbox.element(o.add(3)))).toVar()
      If(age.lessThan(0),()=>{
        mine.assign(vec4(0))
        age.assign(turn)
        for(let k=0;k<4;k++)atomicStore(inbox.element(o.add(k)),uint(0))
      }).ElseIf(came.greaterThan(0),()=>{
        const sum=vec3(float(atomicLoad(inbox.element(o))),float(atomicLoad(inbox.element(o.add(1)))),float(atomicLoad(inbox.element(o.add(2))))).div(FINE).toVar()
        const had=min(floor(mine.w),memory).toVar(),now=had.add(came).add(fract(mine.w)).toVar()
        mine.assign(vec4(meanWith(mine.rgb,had,sum,came),now))
        age.assign(turn)
        for(let k=0;k<4;k++)atomicStore(inbox.element(o.add(k)),uint(0))
      }).ElseIf(turn.sub(age).greaterThan(PATIENCE),()=>{
        atomicStore(keys.element(i),uint(0))
        mine.assign(vec4(0))
      }).ElseIf(mine.w.greaterThan(memory.add(1)),()=>{mine.w.assign(memory.add(fract(mine.w)))})
      const had=floor(mine.w).toVar()
      mine.w.assign(had.add(min(fract(mine.w).add(1/COMES),smoothstep(0,SURE,had).mul(WHOLE))))
    })
  })().compute(PLACES)
  fold.setName('Light, kept')

  /** The light on a surface at `p` that faces `n`, `far` metres from the eye, times W, which says how well it is known, from 0 to 1. */
  const at=(p:V3,n:V3,far:F,housed?:Node<'bool'>)=>{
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
                  sure.addAssign(fract(light.w).div(WHOLE).mul(w))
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
    // In a room the cells of its air answer for what has none of its own. Somebody is round, so three sides of the air share in each point.
    if(housed)If(housed.and(sum.w.lessThan(.99)),()=>{
      const share=n.mul(n).toVar(),along=(v:V3,axis:I)=>select(axis.equal(int(0)),v.x,select(axis.equal(int(1)),v.y,v.z)),faces=vec3(step(0,n.x).add(2),step(0,n.y),step(0,n.z).add(4)).toVar()
      Loop(AIRS,({i}:{i:I})=>{
        If(sum.w.lessThan(.99),()=>{
          const level=float(COARSE+AIR).add(float(i)).toVar(),g=p.div(metres(level)).sub(.5).toVar(),low=floor(g).toVar(),f=g.sub(low).toVar(),own=vec4(0).toVar(),sure=float(0).toVar()
          Loop(24,({i:c}:{i:I})=>{
            const axis=c.div(int(8)).toVar(),corner=vec3(float(c.bitAnd(int(1))),float(c.shiftRight(int(1)).bitAnd(int(1))),float(c.shiftRight(int(2)).bitAnd(int(1)))).toVar()
            const part=mix(f.oneMinus(),f,corner).toVar(),w=part.x.mul(part.y).mul(part.z).mul(along(share,axis)).toVar(),done=float(0).toVar()
            If(w.greaterThan(.004),()=>{
              const {first,name}=nameOf(ivec3(low.add(corner)),level,along(faces,axis))
              Loop(TRIES,({i:k}:{i:I})=>{
                If(done.lessThan(.5),()=>{
                  const o=inPlace(first,k)
                  If(names.element(o).equal(name),()=>{
                    const light=known.element(o).toVar(),counts=fract(light.w).div(WHOLE).mul(w).toVar()
                    own.addAssign(vec4(light.rgb,1).mul(counts))
                    sure.addAssign(counts)
                    done.assign(1)
                  })
                })
              })
            })
          })
          If(sure.greaterThan(.001),()=>{
            const w=smoothstep(0,.4,sure).mul(sum.w.oneMinus()).toVar()
            sum.addAssign(vec4(own.rgb.div(own.w).mul(w),w))
          })
        })
      })
    })
    return sum
  }

  let times=0,jumps=0
  const gathering=new Gathering()
  /** `by` is the share of traced light in the street, and `housed` that in rooms. Their lamps burn by night too. What is left of `housed` goes to the stations deep below. */
  function update(place:Vector3,by:number,housed:number){
    const deep=housed<.5
    if(deep)housed=1-housed*2
    rooms.update(place,deep)
    const {near,inside}=rooms.nearness(place)
    housed*=near
    // Houses come while the light still waits for its maps. Left behind by a jump, the tree stood whole at the old place, and trams here mirrored only sky.
    if(by||housed)rays.follow(place,deep)
    const rounds=gathering.picture(place,by>0||housed>0,rays.state.houses>0&&!rays.state.bare)
    const known=Math.min(1,Math.max(0,turn.value-30)/60)
    share.value=by*known
    roomShare.value=housed*known
    eyeInRoom.value=roomShare.value*inside
    planted.value=by&&rays.state.houses&&!rays.state.bare?1:0
    walked.whole.value=Math.min(LONGEST,Math.max(1,rays.state.whole))
    if(!by&&!housed||bounce.waiting())return
    eye.value.copy(place)
    walled.value=rays.state.walled?1:0
    if(!rays.state.houses)return
    // Light from before a jump of the clock, or from a sky where a house belongs, must not linger.
    const {moved}=bounce
    memory.value=jumps!==moved.jumps?JUMPED:times!==moved.times?MOVED:rays.state.bare?HASTY:MEMORY
    ;({times,jumps}=moved)
    for(let i=0;i<rounds;i++){
      turn.value++
      display.compute(trace,[ACROSS/GROUP,DOWN/GROUP,1])
      display.compute(fold)
    }
  }
  /** What the lamps of a room give to a surface that no cell knows yet. */
  const guess=(p:V3,n:V3)=>rooms.guess(p,n,rooms.of(p.add(n.mul(.1))).toVar(),bounce.dome)
  return {at,guess,update,share,gathering,/** What the graphics card runs for it in each round. */work:[trace,fold] as const,dispose(){
    trace.dispose()
    fold.dispose()
    rays.dispose()
    for(const store of [keys,inbox,ages,held])(store.value as unknown as {dispose?():void}).dispose?.()
  }}
}
export type Cells=ReturnType<typeof createCells>

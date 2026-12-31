import * as T from 'three'
import {StorageTexture,type Node,type Texture as GpuTexture} from 'three/webgpu'
import {Discard,Fn,If,Loop,abs,cameraPosition,cameraViewMatrix,clamp,dot,float,floor,instanceIndex,instancedArray,int,ivec2,length,max,min,mix,normalize,positionGeometry,select,sign,sin,smoothstep,step,texture,textureStore,uint,uvec2,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {DEPTH,blizzard} from '../blizzard.js'
import {listed} from '../dry.js'
import type {Display} from '../gpu/display.js'
import {SheenMaterial} from '../gpu/lit.js'
import {number,pair,steady} from '../gpu/nodes.js'
import {lightMap,pictureNode} from '../gpu/passes.js'
import {grit} from '../grit.js'
import {addLamplight} from '../lamplight.js'
import {SNOW,rutAt} from '../materials.js'
import type {Casters} from '../optics/distance.js'
import {streetFill} from '../street-sky.js'
import {snowFill} from '../street-snow.js'
import type {SkyUniforms} from '../weather.js'
import {wind} from '../wind.js'
import type {Passer} from './air.js'
import {inStrip} from './bow.js'

/** The snow of a storm around the eye, as deep as it really lies. A field on the graphics card counts it: it falls, the wind takes it from open
 * places and lays it down in the lee of whatever stands there, wheels cut tracks that fill in again, and a plough clears its lane and leaves a
 * ridge. A surface with corners of its own stands on the ground as high as that. It exists only from the first storm on, and only on Ultra. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Cells to a side, and metres to a cell. A groove of a tram is as wide as one of them. */
const SIDE=1024,CELL=.125,SPAN=SIDE*CELL
/** Seconds between two steps, and the most steps to a picture. */
const BEAT=1/8,MOST=4
/** Metres that the eye moves before the map from above is drawn again, and how far that map looks up and down from the eye. */
const STEP=10,UP=60,DOWN=60
/** Pixels to a side of that map and its metres. It reaches past the field, or the rows that come in before it is drawn again would read its last pixel. */
const SEEN=SIDE+256,WIDE=SEEN*CELL
/** Bodies that press the snow at once. */
const BODIES=16
/** Metres from its middle to the wheels of a car and to the rails, half the width of a tyre and of a groove, and what stays below them. */
const TYRE=.76,RAIL=.5,TREAD=.15,GROOVE=.085,PRESSED=.03
/** Metres of snow that a tram and a car leave standing between their wheels. */
const BELLY=[.12,.17] as const
/** Half the width of a plough's blade, how much snow it leaves, and the width and the most height of the ridge beside it. */
const BLADE=1.35,LEFT=.018,RIDGE=.75,HIGHEST=.62

export function createDrifts(display:Display,casters:Pick<Casters,'draw'|'due'|'complete'>,u:SkyUniforms){
  const tops=[lightMap(display),lightMap(display)],[floorMap,topMap]=tops,above=new T.OrthographicCamera(WIDE/2,-WIDE/2,WIDE/2,-WIDE/2,0,UP+DOWN)
  // A map of depth holds the far sides of things. This one looks in a mirror, east to the left, which turns them round, so it holds their tops.
  above.up.set(0,0,-1)
  for(const {depthTexture:d} of tops){d.compareFunction=null;d.minFilter=d.magFilter=T.NearestFilter}
  const middle=pair(1e6,1e6),high=number(),reversed=!!display.reversedDepthBuffer
  const picture=(name:string)=>Object.assign(new StorageTexture(SIDE,SIDE),{name,type:T.HalfFloatType,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false})
  /** How the ground and what stands on it receive snow: metres of lee, the height in two parts, and how hard the wind sweeps it, -1 where none falls, -1.25 on the rim of a step, or -2 where no ground has come yet.
   * And the snow itself: its depth, and how far it is pressed. */
  /** Along a step: the share of the ground around that belongs to its upper side, how much higher that is than here, and which way it falls. */
  const steps=picture('Steps of the street')
  const lie=picture('Lee of the street'),snow=picture('Snow of the storm')
  const from=number(),known=number(),corner=pair(),before=pair(1e6,1e6),count=number(),adds=number(),haste=number(1),state=instancedArray(SIDE*SIDE*2,'vec2')
  const spots=Array.from({length:BODIES},()=>new T.Vector4()),forms=Array.from({length:BODIES},()=>new T.Vector4()),at=listed(spots),form=listed(forms)
  const wrap=(cell:V2)=>cell.sub(floor(cell.div(SIDE)).mul(SIDE)),index=(cell:V2,half:F)=>{const c=wrap(cell).toVar();return int(c.x.add(c.y.mul(SIDE)).add(half.mul(SIDE*SIDE)).add(.5))}
  const grain=(p:V2,metres:number)=>texture(grit).sample(p.div(metres*256)).level(float(0)) as unknown as V4
  const one=float(1)

  /** The height of a map from above at a place, and far below everything beside it. */
  const heightIn=(map:typeof floorMap)=>(p:V2)=>{
    const q=p.sub(middle).mul(vec2(-1,1)).div(WIDE).add(.5).toVar(),d=(pictureNode(map.depthTexture).load(ivec2(q.mul(SEEN).clamp(0,SEEN-1))) as unknown as V4).r.toVar(),down=reversed?one.sub(d):d
    return high.sub(down.mul(UP+DOWN))
  }
  const floorAt=heightIn(floorMap),topAt=heightIn(topMap)
  /** The place of a cell of the ring buffer. */
  const cellOf=()=>{
    const cell=vec2(float(instanceIndex.mod(uint(SIDE))),float(instanceIndex.div(uint(SIDE)))).toVar()
    return corner.add(wrap(cell.sub(corner))).toVar()
  }
  /** Whether the ring buffer held a cell when its corner was there: 1 or 0. Past its rim one reads the opposite side. */
  const within=(cell:V2,start:Node<'vec2'>)=>{const c=cell.sub(start).toVar();return step(0,min(c.x,c.y)).mul(step(max(c.x,c.y),SIDE-.5))}
  const look=Fn(()=>{
    const cell=cellOf(),p=cell.add(.5).mul(CELL).toVar(),ground=floorAt(p).toVar(),top=topAt(p).toVar(),bottom=high.sub(UP+DOWN-1)
    // One of the two maps can lack a street for a moment.
    const unseen=min(ground,top).lessThan(bottom).toVar()
    // The parapet of a bridge belongs to the bridge, but the snow lies beside it. It is narrow: the ground is lower on both sides.
    const deck=ground.toVar()
    for(const wide of [.45,.95])for(const [x,y] of [[1,0],[0,1],[.7,.7],[.7,-.7]] as const){
      const d=vec2(x*wide,y*wide),beside=max(floorAt(p.add(d)),floorAt(p.sub(d))).toVar()
      deck.assign(select(beside.lessThan(ground.sub(.4)).and(beside.greaterThan(ground.sub(2.5))),min(deck,beside),deck))
    }
    ground.assign(deck)
    const own=top.sub(ground).toVar()
    // What is low and flat, such as a platform or a step, is ground to the snow.
    If(own.greaterThan(.04).and(own.lessThan(.45)),()=>{
      const even=(x:number,y:number)=>abs(topAt(p.add(vec2(x,y))).sub(top)),most=max(max(even(.4,0),even(-.4,0)),max(even(0,.4),even(0,-.4)))
      If(most.lessThan(.05),()=>{ground.assign(top);own.assign(0)})
    })
    const aside=vec2(blizzard.way.y.negate(),blizzard.way.x)
    const lee=float(0).toVar(),swept=float(0).toVar()
    /** Metres that something stands above the ground here. A single post keeps no wind off, so its sides count as well. */
    const stands=(q:V2)=>{
      const rise=(o:number)=>{const r=topAt(q.add(aside.mul(o))).sub(ground);return select(r.greaterThan(.09),min(r,1.5),0)}
      return rise(-.22).add(rise(0)).add(rise(.22)).div(3).toVar()
    }
    const far=float(.2).toVar(),nearer=float(0).toVar(),best=float(0).toVar()
    Loop(16,()=>{
      const rise=stands(p.sub(blizzard.way.mul(far))).toVar()
      If(rise.greaterThan(best.add(.08)),()=>{
        // Its edge lies somewhere since the last look. Without that the drift would come down in terraces.
        const free=nearer.toVar(),hit=far.toVar(),half=best.add(rise).div(2).toVar()
        Loop(4,()=>{
          const middle=free.add(hit).div(2).toVar(),there=stands(p.sub(blizzard.way.mul(middle))).greaterThan(half)
          hit.assign(select(there,middle,hit))
          free.assign(select(there,free,middle))
        })
        lee.assign(max(lee,rise.sub(hit.mul(.21))))
        best.assign(rise)
      })
      nearer.assign(far)
      far.mulAssign(1.28)
    })
    // The wind digs a trough right before a wall and heaps the snow up a step further out.
    swept.assign(max(stands(p.add(blizzard.way.mul(.3))),stands(p.add(blizzard.way.mul(.62))).mul(.6)).min(1))
    const banked=stands(p.add(blizzard.way.mul(1.35))).min(1).mul(swept.oneMinus())
    lee.assign(max(lee,banked.mul(.42)))
    // The wind keeps the rim of a platform or a wall thin, and right at its edge bare.
    const lower=(x:number,y:number)=>{const there=topAt(p.add(vec2(x,y))).toVar();return step(.2,ground.sub(there)).mul(step(bottom,there))}
    const ring=(r:number)=>[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,-.7],[.7,-.7],[-.7,.7]].map(([x,y])=>lower(x*r,y*r)).reduce((a,b)=>a.add(b)).toVar()
    const rim=[-1,0,1].flatMap(x=>[-1,0,1].filter(y=>x||y).map(y=>lower(x*CELL,y*CELL))).reduce((a,b)=>max(a,b)).toVar()
    swept.assign(max(swept,ring(.28).mul(.3)).min(1))
    const share=float(0).toVar(),higher=float(0).toVar(),falls=vec2(0).toVar()
    const flat=(q:V2)=>{const t=topAt(q).toVar(),f=floorAt(q).toVar();return select(t.sub(f).lessThan(.45),t,f)}
    const disk=[...Array(49).keys()].map(i=>[i%7-3,Math.floor(i/7)-3] as const).filter(([x,y])=>x*x+y*y<11)
    const uneven=([[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[2,-2],[-2,2]] as const).map(([x,y])=>abs(flat(p.add(vec2(x*CELL,y*CELL))).sub(ground))).reduce<F>((a,b)=>max(a,b),float(0))
    If(uneven.greaterThan(.18),()=>{
      const lands=disk.map(([x,y])=>flat(p.add(vec2(x*CELL,y*CELL))).sub(ground).toVar()),near=(v:F)=>select(abs(v).lessThan(.75),v,0)
      const top=lands.reduce<F>((a,b)=>max(a,near(b)),float(0)).toVar(),low=lands.reduce<F>((a,b)=>min(a,near(b)),float(0))
      If(top.sub(low).greaterThan(.2),()=>{
        const weigh=disk.map(([x,y])=>Math.exp(-(x*x+y*y)/5)),all=weigh.reduce((a,b)=>a+b)
        disk.forEach(([x,y],i)=>{
          const on=step(top.sub(.15),lands[i]).mul(weigh[i]/all).toVar()
          share.addAssign(on)
          falls.subAssign(vec2(x,y).mul(on))
        })
        higher.assign(top)
      })
    })
    // What was known of a place stays while the map lacks it.
    If(unseen.not().or(within(cell,before).mul(known).lessThan(.5)),()=>{
      textureStore(steps,uvec2(instanceIndex.mod(uint(SIDE)),instanceIndex.div(uint(SIDE))),vec4(share,higher,falls)).toStack()
      const coarse=floor(ground.mul(4)).div(4).toVar(),open=select(own.greaterThan(.3),0,1)
      textureStore(lie,uvec2(instanceIndex.mod(uint(SIDE)),instanceIndex.div(uint(SIDE))),vec4(lee,coarse,ground.sub(coarse),select(unseen,-2,select(rim.greaterThan(.5),-1.25,select(open.greaterThan(.5),swept,-1))))).toStack()
    })
  })().compute(SIDE*SIDE)
  look.setName('Lee of the street')

  const loadAt=(map:GpuTexture,cell:V2)=>texture(map).load(ivec2(wrap(cell).add(.5))) as unknown as V4
  /** What lies there after hours of the same storm, for ground that comes into view. */
  /** Where wheels and feet pass all day. Their wake keeps a street thinner than its edges, and no line of theirs is straight. */
  const worn=(p:V2)=>{
    const marks=rutAt(p.add(grain(p,1.3).xy.sub(.5).mul(.24))) as unknown as V4
    return vec2(smoothstep(.1,.32,marks.r),smoothstep(.12,.5,marks.g)).mul(blizzard.rest.mul(-.9).add(1)).toVar()
  }
  const settled=(p:V2,place:V4,deep:F,used:V2)=>{
    // It lies in long low drifts along the wind with steps across it, a few hands high between hollows that are nearly bare.
    const q=vec2(dot(p,blizzard.way),dot(p,vec2(blizzard.way.y.negate(),blizzard.way.x))).toVar(),bend=grain(q,9.1).z.sub(.5).mul(2.2).toVar()
    const long=grain(vec2(q.x.mul(.3),q.y.add(bend)),4.7).x,steps=grain(vec2(q.x.add(bend),q.y.mul(.4)),2.1).y
    const uneven=smoothstep(.22,.8,long).mul(1.05).add(smoothstep(.3,.75,steps).mul(.42)).add(.3)
    const lee=place.x,most=deep.mul(mix(uneven,uneven.mul(.35).add(.95),blizzard.rest)).mul(place.w.max(0).mul(-.72).add(1)).mul(used.x.mul(-.62).add(1)).mul(used.y.mul(-.42).add(1)).add(lee.mul(.62).mul(smoothstep(0,DEPTH,deep).mul(1.2).min(1)))
    return select(place.w.lessThan(-.5),0,most) as F
  }
  const move=Fn(()=>{
    const cell=cellOf(),p=cell.add(.5).mul(CELL).toVar(),kept=within(cell,before).mul(known).toVar()
    const place=loadAt(lie as unknown as GpuTexture,cell).toVar()
    // No drift has a crease along its back.
    const own=place.x.toVar(),beside=(x:number,y:number)=>{const there=cell.add(vec2(x,y)).toVar();return select(within(there,corner).lessThan(.5),own,loadAt(lie as unknown as GpuTexture,there).x)}
    place.x.assign(place.x.mul(.2).add(beside(2,0).add(beside(-2,0)).add(beside(0,2)).add(beside(0,-2)).mul(.12)).add(beside(3,3).add(beside(-3,3)).add(beside(3,-3)).add(beside(-3,-3)).mul(.08)))
    const was=state.element(index(cell,from)).toVar(),deep=was.x.toVar(),pressed=was.y.toVar(),used=worn(p),goal=settled(p,place,blizzard.deep,used).toVar()
    const trodden=max(used.x.mul(.9),used.y.mul(.34)).toVar()
    // Streets arrive while one drives. Snow lies on them as if it had fallen all the time.
    If(kept.lessThan(.5).or(pressed.lessThan(0)),()=>{deep.assign(goal);pressed.assign(trodden)}).Else(()=>{
      // Nothing slides onto ground that has not come yet.
      const next=(x:number,y:number)=>{const there=cell.add(vec2(x,y)).toVar();return select(within(there,before).lessThan(.5).or(loadAt(lie as unknown as GpuTexture,there).w.lessThan(-1.5)),deep,state.element(index(there,from)).x)}
      const [e,w,n,s]=[next(1,0),next(-1,0),next(0,1),next(0,-1)].map(v=>v.toVar()),mean=e.add(w).add(n).add(s).div(4).toVar()
      // It falls evenly, and the wind goes on until a place is as deep as its shelter lets it be. A track catches what drives along the ground.
      const missing=goal.sub(deep).toVar(),drives=blizzard.hard.mul(wind.strength).mul(haste).toVar()
      deep.addAssign(adds.mul(1.15).mul(step(0,place.w)))
      deep.addAssign(missing.mul(select(missing.greaterThan(0),.0016,.004)).mul(drives))
      deep.addAssign(max(mean.sub(deep),0).mul(.0025).mul(drives))
      // What stands steeper than powder can slides down.
      const slide=(v:F)=>{const d=v.sub(deep).toVar();return sign(d).mul(max(abs(d).sub(mix(1.05,2.6,pressed).mul(CELL)),0))}
      deep.addAssign(slide(e).add(slide(w)).add(slide(n)).add(slide(s)).mul(.16))
      pressed.mulAssign(one.sub(min(adds.mul(26).add(drives.mul(.002)),.2)))
      pressed.assign(max(pressed,trodden.mul(smoothstep(0,.05,blizzard.deep)).mul(.85)))
    })
    Loop(BODIES,({i}:{i:Node<'int'>})=>{
      If(float(i).lessThan(count),()=>{
        const spot=at.element(i).toVar(),shape=form.element(i).toVar(),off=p.sub(spot.xy).toVar(),along=dot(off,spot.zw).toVar(),side=off.y.mul(spot.z).sub(off.x.mul(spot.w)).toVar(),out=abs(side).toVar()
        // Counted from the last step to this one.
        const under=step(abs(along.add(shape.z.mul(BEAT/2))),shape.x.add(shape.z.mul(BEAT/2))).toVar(),rail=step(.9,shape.w).toVar()
        If(under.greaterThan(.5).and(place.w.greaterThan(-.5)),()=>{
          If(shape.w.lessThan(0),()=>{
            // The blade stands askew and throws everything to the right.
            const taken=max(deep.sub(LEFT),0),lane=smoothstep(BLADE,BLADE-.12,out),ridge=side.sub(BLADE+.05).div(RIDGE)
            deep.assign(mix(deep,min(deep,grain(p,.35).x.mul(.02).add(LEFT-.01)),lane))
            pressed.assign(max(pressed,lane))
            const hump=smoothstep(0,.28,ridge).mul(smoothstep(1,.3,ridge)),lumps=grain(p,.55).x.mul(.8).add(.6)
            deep.assign(max(deep,min(HIGHEST,deep.add(taken).mul(.2).add(blizzard.deep.mul(1.7))).mul(hump).mul(lumps)))
          }).Else(()=>{
            const old=select(shape.w.lessThan(.3),shape.w.mul(-3.3).add(1),shape.w.oneMinus().mul(rail).mul(6)).clamp(0,.85).toVar(),wide=mix(TREAD,GROOVE,rail),wheel=smoothstep(wide.add(.07),wide,abs(out.sub(mix(TYRE,RAIL,rail)))).toVar(),stray=grain(p,1.7).x.sub(.5).mul(.05)
            deep.assign(mix(deep,min(deep,mix(mix(PRESSED,.0,rail),deep,old)),wheel))
            deep.assign(select(out.lessThan(shape.y.sub(.1)),min(deep,mix(mix(BELLY[1],BELLY[0],rail).add(stray),deep,old)),deep))
            pressed.assign(max(pressed,wheel.mul(.9).mul(old.mul(-.8).add(1))))
            // A tram pushes the rest out to both sides.
            const heap=out.sub(shape.y.sub(.05)).div(.42)
            deep.addAssign(smoothstep(0,.35,heap).mul(smoothstep(1,.4,heap)).mul(rail).mul(max(deep.sub(.05),0)).mul(.12).mul(step(deep,blizzard.deep.mul(1.7))))
          })
        })
      })
    })
    state.element(index(cell,from.oneMinus())).assign(vec2(clamp(deep,0,1.4),select(place.w.lessThan(-1.5).or(place.w.lessThan(-.5).and(deep.lessThan(.001))),-1,pressed)))
  })().compute(SIDE*SIDE)
  move.setName('Snow of the storm')
  const show=Fn(()=>{
    textureStore(snow,uvec2(instanceIndex.mod(uint(SIDE)),instanceIndex.div(uint(SIDE))),vec4(state.element(int(instanceIndex).add(int(from.mul(SIDE*SIDE).add(.5)))).max(0),0,1)).toStack()
  })().compute(SIDE*SIDE)
  show.setName('Snow for the surface')

  const place=varyingProperty('vec3','driftAt'),lean=varyingProperty('vec2','driftLean')
  const deepAt=(p:V2)=>(texture(snow as unknown as GpuTexture,p.div(SPAN)).level(float(0)) as unknown as V4)
  const facing=varyingProperty('float','driftRim')
  /** The ground below the snow at a place between cells, in the same channels as in `lie`, with its height in the second one alone. */
  const groundAt=(p:V2)=>{
    const q=p.div(CELL).sub(.5).toVar(),cell=floor(q).toVar(),f=q.sub(cell).toVar(),at=(x:number,y:number)=>loadAt(lie as unknown as GpuTexture,cell.add(vec2(x,y))).toVar(),[a,b,c,d]=[at(0,0),at(1,0),at(0,1),at(1,1)],land=(v:V4)=>v.y.add(v.z)
    return vec4(a.x,mix(mix(land(a),land(b),f.x),mix(land(c),land(d),f.x),f.y),0,min(min(a.w,b.w),min(c.w,d.w)))
  }
  const material=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,place))
    snowFill(light,one,u)
    addLamplight(light,place,vec3(0,1,0))
  })
  /** Corners of the surface: `gap` cells apart, on cells that keep their places while the eye moves. */
  const eye=pair(),corners=(gap:F)=>floor(eye.div(CELL).div(gap)).add(positionGeometry.xz).mul(gap).toVar()
  material.positionNode=Fn(()=>{
    const cell=corners(positionGeometry.y),p=cell.add(.5).mul(CELL).toVar(),lieAt=(x:number,y:number)=>loadAt(lie as unknown as GpuTexture,cell.add(vec2(x,y))).toVar(),land=(x:number,y:number)=>{const v=lieAt(x,y);return v.y.add(v.z)},kind=lieAt(0,0).w.toVar()
    const here=land(0,0).toVar(),deep=loadAt(snow as unknown as GpuTexture,cell).x.toVar(),lies=here.add(deep).toVar(),gx=land(3,0).sub(land(-3,0)).div(6*CELL),gz=land(0,3).sub(land(0,-3)).div(6*CELL)
    // Where it ends at a wall its last corner stands inside the wall, as high as the snow before it. On the rim of a step that is the snow
    // below, so that it runs level into the stone.
    If(kind.lessThan(-.5).and(kind.greaterThan(-1.5)),()=>{
      const low=float(1e4).toVar(),top=float(-1e4).toVar()
      for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]] as const){
        const d=loadAt(snow as unknown as GpuTexture,cell.add(vec2(x,y))).x.toVar(),level=land(x,y).add(d).toVar()
        If(d.greaterThan(.0015),()=>{low.assign(min(low,level));top.assign(max(top,select(level.lessThan(here.add(d).add(.02)),level,-1e4)))})
      }
      const next=select(kind.lessThan(-1.1),low,top)
      If(abs(next).lessThan(1e3),()=>{lies.assign(next)})
    })
    lean.assign(vec2(clamp(gx,-.5,.5),clamp(gz,-.5,.5)))
    // The coarse part goes under the fine one, and both sink out of sight where the field ends.
    const rim=max(abs(p.x.sub(eye.x)),abs(p.y.sub(eye.y))),far=smoothstep(SPAN/2-9,SPAN/2-3,rim)
    facing.assign(far)
    place.assign(vec3(p.x,lies.sub(.012).sub(select(positionGeometry.y.greaterThan(1.5),.02,0)).sub(far.mul(.4)),p.y))
    return place
  })()
  const shape=Fn(()=>{
    const p=place.xz,h=CELL*.75,rise=vec2(deepAt(p.add(vec2(h,0))).x.sub(deepAt(p.sub(vec2(h,0))).x),deepAt(p.add(vec2(0,h))).x.sub(deepAt(p.sub(vec2(0,h))).x)).div(2*h).toVar()
    // The wind draws fine ribs across its way, and close by single clumps show.
    const near=smoothstep(26,5,length(place.sub(cameraPosition))),q=vec2(dot(p,blizzard.way),dot(p,vec2(blizzard.way.y.negate(),blizzard.way.x)).mul(.35)).toVar()
    const ribs=(grain(q,.075).xy.sub(.5).mul(.34)).add(grain(q,.21).zw.sub(.5).mul(.3).mul(smoothstep(40,12,length(place.sub(cameraPosition))))).add(grain(p,.022).zw.sub(.5).mul(.2).mul(near)).add(grain(p,.31).xy.sub(.5).mul(.22))
    return vec3(rise.add(lean).add(ribs.mul(deepAt(p).y.mul(-.5).add(1))),0)
  })()
  material.normalNode=normalize(cameraViewMatrix.mul(vec4(shape.x.negate(),1,shape.y.negate(),0)).xyz)
  material.colorNode=Fn(()=>{
    const p=place.xz,here=deepAt(p).toVar(),fine=grain(p,.03).x,broad=grain(p,1.1).y
    // It ends in crumbs, and not in a line.
    const ends=grain(p,.045).x.mul(.007).add(grain(p,.4).y.mul(.008)).add(grain(p,.009).z.mul(.013)).add(.001).toVar()
    Discard(here.x.lessThan(ends).or(inStrip(p)))
    // The street shines through where it is thin, wet and grey, so its end is no edge.
    const thin=smoothstep(.026,0,here.x.sub(ends)).toVar()
    const tone=vec3(...SNOW).mul(fine.mul(.05).add(broad.mul(.05)).add(.93)).toVar()
    // Little of the sky reaches the bottom of a track, and what does is blue.
    const by=(o:number)=>deepAt(p.add(vec2(o,0))).x.add(deepAt(p.sub(vec2(o,0))).x).add(deepAt(p.add(vec2(0,o))).x).add(deepAt(p.sub(vec2(0,o))).x).div(4).sub(here.x).max(0)
    const sunk=smoothstep(.004,.085,max(by(.16),by(.34).mul(.8))).toVar()
    // A closed sky lights a slope by how much of it that slope sees, and a wide hollow is dimmer than its rim. Without this the snow would be a blank sheet.
    const hollow=smoothstep(.008,.13,max(by(.8).mul(.9),by(1.9).mul(.7))).toVar(),tip=shape.xy.length(),side=dot(shape.xy,blizzard.way).clamp(-.6,.6)
    const soft=tip.mul(tip).add(1).inverseSqrt().oneMinus().mul(1.7).add(side.mul(.16)).add(hollow.mul(.3)).clamp(-.1,.62).toVar()
    tone.mulAssign(mix(vec3(1),vec3(.4,.47,.58),soft))
    // Wheels mix the dirt of the road into it. Between them low snow snakes along with the gusts.
    const brown=vec3(.33,.3,.275).mul(fine.mul(.5).add(broad.mul(.3)).add(.6)),off=p.sub(blizzard.gone.mul(1.15)),q=vec2(dot(off,blizzard.way).mul(.16),dot(off,vec2(blizzard.way.y.negate(),blizzard.way.x)).add(sin(dot(p,blizzard.way).mul(.9)).mul(.22)))
    const snakes=smoothstep(.56,.8,grain(q,.62).x.mul(.6).add(grain(q,2.3).y.mul(.4))).mul(blizzard.hard).mul(blizzard.gust.mul(.5).add(.3)).toVar()
    tone.assign(mix(tone,brown,smoothstep(.3,.95,here.y).mul(.78)))
    tone.assign(mix(tone,vec3(...SNOW),snakes.mul(.75)))
    tone.assign(mix(tone,tone.mul(vec3(.74,.75,.77)),here.y.mul(.3)).mul(mix(vec3(1),vec3(.42,.47,.56),sunk)))
    return mix(tone,vec3(.05,.054,.06),thin.mul(thin.mul(-.25).add(1.2)).min(.95))
  })()
  Object.assign(material,{name:'Snow of the storm',roughness:.93,metalness:0})

  /** The snow on the upper side of a step: one height cannot hang over an edge, so there a sheet of its own runs on past it and bends down. Everywhere
   * else it hides just below the rest. */
  const lip=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,place))
    snowFill(light,one,u)
    addLamplight(light,place,vec3(0,1,0))
  })
  const upon=varyingProperty('float','driftUpon'),bends=varyingProperty('vec2','driftBends')
  lip.positionNode=Fn(()=>{
    const cell=corners(one),p=cell.add(.5).mul(CELL).toVar(),ground=loadAt(lie as unknown as GpuTexture,cell).toVar(),edge=loadAt(steps as unknown as GpuTexture,cell).toVar()
    const here=ground.y.add(ground.z).toVar(),lies=here.add(loadAt(snow as unknown as GpuTexture,cell).x).sub(.02).toVar(),full=min(blizzard.deep.mul(.6),.12).mul(grain(p,.9).x.mul(.5).add(.75)).toVar()
    upon.assign(edge.x.mul(smoothstep(.006,.05,full)))
    bends.assign(edge.zw.mul(edge.x.oneMinus()).mul(1.6))
    If(edge.x.greaterThan(0),()=>{
      // As deep as what lies beside it, also at the foot of a fence.
      const beside=([[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]] as const).map(([x,y])=>loadAt(snow as unknown as GpuTexture,cell.add(vec2(x,y))).x).reduce<F>((a,b)=>max(a,b),float(0)).add(.004)
      const over=here.add(edge.y).add(mix(blizzard.deep.mul(-.55).sub(.04),max(full,min(beside,.3).mul(smoothstep(.55,.72,edge.x))),smoothstep(.22,.56,edge.x)))
      lies.assign(over)
    })
    place.assign(vec3(p.x,lies,p.y))
    return place
  })()
  lip.normalNode=normalize(cameraViewMatrix.mul(vec4(bends.x.add(grain(place.xz,.21).x.sub(.5).mul(.3)),1,bends.y.add(grain(place.xz,.21).y.sub(.5).mul(.3)),0)).xyz)
  lip.colorNode=Fn(()=>{
    const p=place.xz
    Discard(inStrip(p))
    Discard(upon.lessThan(grain(p,.7).x.mul(.13).add(grain(p,.12).y.mul(.05)).add(.28)))
    return vec3(...SNOW).mul(grain(p,.03).x.mul(.05).add(grain(p,1.1).y.mul(.05)).add(.93)).mul(mix(vec3(1),vec3(.62,.69,.79),smoothstep(.2,1.1,bends.length())))
  })()
  Object.assign(lip,{name:'Snow over an edge',roughness:.93,metalness:0,side:T.DoubleSide})

  /** Squares around the eye, fine ones close by and coarse ones beyond, with their gap in the second number of each corner. */
  function squares(whole=true){
    const place:number[]=[],index:number[]=[]
    const lay=(half:number,gap:number,hole:number)=>{
      const start=place.length/3,row=half*2+1
      for(let k=-half;k<=half;k++)for(let i=-half;i<=half;i++)place.push(i,gap,k)
      for(let k=-half;k<half;k++)for(let i=-half;i<half;i++){
        if(Math.max(Math.abs(i+.5),Math.abs(k+.5))<hole)continue
        const a=start+(k+half)*row+i+half
        index.push(a,a+row,a+1,a+1,a+row,a+row+1)
      }
    }
    lay(144,1,0)
    if(whole)lay(127,4,34)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(place,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(place.map((_,n)=>n%3===1?1:0),3))
    g.setIndex(index)
    return g
  }
  const mesh=new T.Mesh(squares(),steady(material))
  Object.assign(mesh,{name:'Kinokset',frustumCulled:false,matrixAutoUpdate:false,receiveShadow:true,visible:false})
  const edge=new T.Mesh(squares(false),steady(lip))
  Object.assign(edge,{name:'Lipat',frustumCulled:false,matrixAutoUpdate:false,receiveShadow:true})
  mesh.add(edge)
  let left=0,age=0,last=0,whole=false
  /** Who drove here before the eye came. */
  const earlier:Passer[]=[]
  return {
    mesh,
    /** The depth of the snow at a place, and how far it is pressed, for other shaders. */
    deepAt,groundAt,
    /** Whether it has counted all of its streets once. */
    get ready(){return whole&&known.value===1},
    /** Tracks of those who drove here before. They are pressed as soon as the street lies there. */
    tread(tracks:readonly Passer[]){earlier.push(...tracks)},
    /** Once a picture, before the scene. `ground` and `standing` are what the map from above shows, asked for only when it is drawn. */
    update(seconds:number,hurry:number,at_:{x:number;y:number;z:number},bodies:readonly Passer[],scenery:()=>{ground:readonly T.Object3D[];standing:readonly T.Object3D[]}){
      const on=blizzard.deep.value>.0005
      haste.value=hurry
      mesh.visible=on
      if(!on){known.value=0;last=0;return}
      const leap=!(seconds>=0&&seconds<5)||Math.hypot(at_.x-eye.value.x,at_.z-eye.value.y)>40
      if(leap){known.value=0;whole=false}
      age+=seconds>0?seconds:0
      left=leap?BEAT:left+seconds
      const moved=Math.hypot(at_.x-middle.value.x,at_.z-middle.value.y)>STEP||Math.abs(at_.y+UP-high.value)>12
      corner.value.set(Math.floor(at_.x/CELL)-SIDE/2,Math.floor(at_.z/CELL)-SIDE/2)
      // Streets arrive bit by bit, and whoever parked has gone.
      if(moved||leap||age>4||tops.some(map=>casters.due(map))){
        age=0
        middle.value.set(Math.round(at_.x/CELL)*CELL,Math.round(at_.z/CELL)*CELL)
        high.value=at_.y+UP
        above.position.set(middle.value.x,high.value,middle.value.y)
        above.lookAt(middle.value.x,high.value-1,middle.value.y)
        above.updateMatrixWorld()
        const {ground,standing}=scenery()
        for(const [i,shapes] of [ground,[...ground,...standing]].entries()){
          display.adopt(above)
          tops[i].setSize(SEEN,SEEN)
          casters.draw(tops[i],above,shapes,shapes)
        }
        // The first map can lack shapes whose shaders are still being built. What was counted without them counts for nothing.
        if(!whole){known.value=0;whole=tops.every(map=>casters.complete(map))}
        display.compute(look)
      }else if(corner.value.distanceTo(before.value)>.5)display.compute(look)
      const n=Math.min(MOST,Math.floor(left/BEAT+1e-4))
      if(left>MOST*BEAT)left=n*BEAT
      const old=n&&whole?earlier.splice(0,BODIES-Math.min(BODIES,bodies.length)):[],press=old.length?[...bodies,...old]:bodies
      count.value=Math.min(BODIES,press.length)
      for(let i=0;i<count.value;i++){
        const b=press[i]
        spots[i].set(b.x,b.z,b.tx,b.tz)
        forms[i].set(b.half,b.wide,b.speed,b.plough?-1:b.bulk)
      }
      adds.value=n?Math.max(0,blizzard.deep.value-last)/n:0
      if(n)last=blizzard.deep.value
      for(let i=0;i<n;i++){
        left-=BEAT
        display.compute(move)
        before.value.copy(corner.value)
        from.value=1-from.value
        known.value=1
      }
      eye.value.set(at_.x,at_.z)
      if(n)display.compute(show)
    },
    clear(){earlier.length=0;known.value=0;last=0;mesh.visible=false},
    dispose(){look.dispose();move.dispose();show.dispose();lie.dispose();steps.dispose();snow.dispose();for(const map of tops){map.dispose();map.depthTexture.dispose()}mesh.geometry.dispose();material.dispose();edge.geometry.dispose();lip.dispose();mesh.removeFromParent()},
  }
}
export type Drifts=ReturnType<typeof createDrifts>

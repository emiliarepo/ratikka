import * as T from 'three'
import {StorageTexture,type Node,type Texture as GpuTexture} from 'three/webgpu'
import {Discard,Fn,If,Loop,abs,cameraPosition,cameraViewMatrix,clamp,dot,float,floor,instanceIndex,instancedArray,int,ivec2,length,max,min,mix,normalize,positionGeometry,select,sign,smoothstep,step,texture,textureStore,uint,uvec2,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {DEPTH,blizzard} from '../blizzard.js'
import {listed} from '../dry.js'
import type {Display} from '../gpu/display.js'
import {SheenMaterial} from '../gpu/lit.js'
import {number,pair,steady} from '../gpu/nodes.js'
import {lightMap,pictureNode} from '../gpu/passes.js'
import {grit} from '../grit.js'
import {addLamplight} from '../lamplight.js'
import {SNOW} from '../materials.js'
import type {Casters} from '../optics/distance.js'
import {streetFill} from '../street-sky.js'
import {snowFill} from '../street-snow.js'
import type {SkyUniforms} from '../weather.js'
import {wind} from '../wind.js'
import type {Passer} from './air.js'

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
/** Bodies that press the snow at once. */
const BODIES=16
/** Metres from its middle to the wheels of a car and to the rails, half the width of a tyre and of a groove, and what stays below them. */
const TYRE=.76,RAIL=.5,TREAD=.15,GROOVE=.085,PRESSED=.03
/** Metres of snow that a tram and a car leave standing between their wheels. */
const BELLY=[.12,.17] as const
/** Half the width of a plough's blade, how much snow it leaves, and the width and the most height of the ridge beside it. */
const BLADE=1.35,LEFT=.018,RIDGE=.75,HIGHEST=.62

export function createDrifts(display:Display,casters:Pick<Casters,'draw'>,u:SkyUniforms){
  const tops=[lightMap(display),lightMap(display)],[floorMap,topMap]=tops,above=new T.OrthographicCamera(SPAN/2,-SPAN/2,SPAN/2,-SPAN/2,0,UP+DOWN)
  // A map of depth holds the far sides of things. This one looks in a mirror, east to the left, which turns them round, so it holds their tops.
  above.up.set(0,0,-1)
  for(const {depthTexture:d} of tops){d.compareFunction=null;d.minFilter=d.magFilter=T.NearestFilter}
  const middle=pair(1e6,1e6),high=number(),reversed=!!display.reversedDepthBuffer
  const picture=(name:string)=>Object.assign(new StorageTexture(SIDE,SIDE),{name,type:T.HalfFloatType,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false})
  /** How the ground and what stands on it receive snow: metres of lee, the height in two parts, and how hard the wind sweeps it, or -1 where none falls.
   * And the snow itself: its depth, and how far it is pressed. */
  const lie=picture('Lee of the street'),snow=picture('Snow of the storm')
  const from=number(),known=number(),corner=pair(),before=pair(1e6,1e6),count=number(),adds=number(),state=instancedArray(SIDE*SIDE*2,'vec2')
  const spots=Array.from({length:BODIES},()=>new T.Vector4()),forms=Array.from({length:BODIES},()=>new T.Vector4()),at=listed(spots),form=listed(forms)
  const wrap=(cell:V2)=>cell.sub(floor(cell.div(SIDE)).mul(SIDE)),index=(cell:V2,half:F)=>{const c=wrap(cell).toVar();return int(c.x.add(c.y.mul(SIDE)).add(half.mul(SIDE*SIDE)).add(.5))}
  const grain=(p:V2,metres:number)=>texture(grit).sample(p.div(metres*256)).level(float(0)) as unknown as V4
  const one=float(1)

  /** The height of a map from above at a place, and far below everything beside it. */
  const heightIn=(map:typeof floorMap)=>(p:V2)=>{
    const q=p.sub(middle).mul(vec2(-1,1)).div(SPAN).add(.5).toVar(),d=(pictureNode(map.depthTexture).load(ivec2(q.mul(SIDE).clamp(0,SIDE-1))) as unknown as V4).r.toVar(),down=reversed?one.sub(d):d
    return high.sub(down.mul(UP+DOWN))
  }
  const floorAt=heightIn(floorMap),topAt=heightIn(topMap)
  /** The place of a cell of the ring buffer. */
  const cellOf=()=>{
    const cell=vec2(float(instanceIndex.mod(uint(SIDE))),float(instanceIndex.div(uint(SIDE)))).toVar()
    return corner.add(wrap(cell.sub(corner))).toVar()
  }
  const look=Fn(()=>{
    const p=cellOf().add(.5).mul(CELL).toVar(),ground=floorAt(p).toVar(),own=topAt(p).sub(ground).toVar(),aside=vec2(wind.way.y.negate(),wind.way.x)
    const lee=float(0).toVar(),swept=float(0).toVar()
    /** Metres that something stands above the ground here. A single post keeps no wind off, so its sides count as well. */
    const stands=(q:V2)=>{
      const rise=(o:number)=>{const r=topAt(q.add(aside.mul(o))).sub(ground);return select(r.greaterThan(.16),min(r,2.4),0)}
      return rise(-.22).add(rise(0)).add(rise(.22)).div(3).toVar()
    }
    const far=float(.2).toVar()
    Loop(13,()=>{
      lee.assign(max(lee,stands(p.sub(wind.way.mul(far))).sub(far.mul(.21))))
      far.mulAssign(1.38)
    })
    // The wind digs a trough right before a wall and heaps the snow up a step further out.
    swept.assign(max(stands(p.add(wind.way.mul(.3))),stands(p.add(wind.way.mul(.62))).mul(.6)).min(1))
    const banked=stands(p.add(wind.way.mul(1.35))).min(1).mul(swept.oneMinus())
    lee.assign(max(lee,banked.mul(.42)))
    const coarse=floor(ground.mul(4)).div(4).toVar(),open=select(own.greaterThan(.3),0,1)
    textureStore(lie,uvec2(instanceIndex.mod(uint(SIDE)),instanceIndex.div(uint(SIDE))),vec4(lee,coarse,ground.sub(coarse),select(open.greaterThan(.5),swept,-1))).toStack()
  })().compute(SIDE*SIDE)
  look.setName('Lee of the street')

  const loadAt=(map:GpuTexture,cell:V2)=>texture(map).load(ivec2(wrap(cell).add(.5))) as unknown as V4
  /** What lies there after hours of the same storm, for ground that comes into view. */
  const settled=(p:V2,place:V4,deep:F)=>{
    const uneven=grain(p,5.3).x.mul(.5).add(grain(vec2(dot(p,wind.way),dot(p,vec2(wind.way.y.negate(),wind.way.x)).mul(.32)),.9).y.mul(.22)).add(.64)
    const lee=place.x,most=deep.mul(uneven).mul(place.w.max(0).mul(-.72).add(1)).add(lee.mul(.62).mul(smoothstep(0,DEPTH,deep).mul(1.2).min(1)))
    return select(place.w.lessThan(-.5),0,most) as F
  }
  const move=Fn(()=>{
    const cell=cellOf(),p=cell.add(.5).mul(CELL).toVar(),old=cell.sub(before).toVar(),kept=step(0,min(old.x,old.y)).mul(step(max(old.x,old.y),SIDE-.5)).mul(known).toVar()
    const place=loadAt(lie as unknown as GpuTexture,cell).toVar(),was=state.element(index(cell,from)).toVar(),deep=was.x.toVar(),pressed=was.y.toVar(),goal=settled(p,place,blizzard.deep).toVar()
    If(kept.lessThan(.5),()=>{deep.assign(goal);pressed.assign(0)}).Else(()=>{
      const next=(x:number,y:number)=>state.element(index(cell.add(vec2(x,y)),from)).x
      const [e,w,n,s]=[next(1,0),next(-1,0),next(0,1),next(0,-1)].map(v=>v.toVar()),mean=e.add(w).add(n).add(s).div(4).toVar()
      // It falls evenly, and the wind goes on until a place is as deep as its shelter lets it be. A track catches what drives along the ground.
      const missing=goal.sub(deep).toVar(),drives=blizzard.hard.mul(wind.strength).toVar()
      deep.addAssign(adds.mul(1.15).mul(step(0,place.w)))
      deep.addAssign(missing.mul(select(missing.greaterThan(0),.0016,.004)).mul(drives))
      deep.addAssign(max(mean.sub(deep),0).mul(.0025).mul(drives))
      // What stands steeper than powder can slides down.
      const slide=(v:F)=>{const d=v.sub(deep).toVar();return sign(d).mul(max(abs(d).sub(mix(1.05,2.6,pressed).mul(CELL)),0))}
      deep.addAssign(slide(e).add(slide(w)).add(slide(n)).add(slide(s)).mul(.16))
      pressed.mulAssign(one.sub(min(adds.mul(26).add(drives.mul(.002)),.2)))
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
            const wide=mix(TREAD,GROOVE,rail),wheel=smoothstep(wide.add(.07),wide,abs(out.sub(mix(TYRE,RAIL,rail)))).toVar(),stray=grain(p,1.7).x.sub(.5).mul(.05)
            deep.assign(mix(deep,min(deep,mix(PRESSED,.0,rail)),wheel))
            deep.assign(select(out.lessThan(shape.y.sub(.1)),min(deep,mix(BELLY[1],BELLY[0],rail).add(stray)),deep))
            pressed.assign(max(pressed,wheel.mul(.9)))
            // A tram pushes the rest out to both sides.
            const heap=out.sub(shape.y.sub(.05)).div(.42)
            deep.addAssign(smoothstep(0,.35,heap).mul(smoothstep(1,.4,heap)).mul(rail).mul(max(deep.sub(.05),0)).mul(.12).mul(step(deep,blizzard.deep.mul(1.7))))
          })
        })
      })
    })
    state.element(index(cell,from.oneMinus())).assign(vec2(clamp(deep,0,1.4),pressed))
  })().compute(SIDE*SIDE)
  move.setName('Snow of the storm')
  const show=Fn(()=>{
    textureStore(snow,uvec2(instanceIndex.mod(uint(SIDE)),instanceIndex.div(uint(SIDE))),vec4(state.element(int(instanceIndex).add(int(from.mul(SIDE*SIDE).add(.5)))),0,1)).toStack()
  })().compute(SIDE*SIDE)
  show.setName('Snow for the surface')

  const place=varyingProperty('vec3','driftAt'),lean=varyingProperty('vec2','driftLean')
  const deepAt=(p:V2)=>(texture(snow as unknown as GpuTexture,p.div(SPAN)).level(float(0)) as unknown as V4)
  const facing=varyingProperty('float','driftRim')
  const material=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,place))
    snowFill(light,one,u)
    addLamplight(light,place,vec3(0,1,0))
  })
  /** Corners of the surface: `gap` cells apart, on cells that keep their places while the eye moves. */
  const eye=pair(),corners=(gap:F)=>floor(eye.div(CELL).div(gap)).add(positionGeometry.xz).mul(gap).toVar()
  material.positionNode=Fn(()=>{
    const cell=corners(positionGeometry.y),p=cell.add(.5).mul(CELL).toVar(),land=(x:number,y:number)=>{const v=loadAt(lie as unknown as GpuTexture,cell.add(vec2(x,y))).toVar();return v.y.add(v.z)}
    const here=land(0,0).toVar(),deep=loadAt(snow as unknown as GpuTexture,cell).x.toVar(),gx=land(3,0).sub(land(-3,0)).div(6*CELL),gz=land(0,3).sub(land(0,-3)).div(6*CELL)
    lean.assign(vec2(clamp(gx,-.5,.5),clamp(gz,-.5,.5)))
    // The coarse part goes under the fine one, and both sink out of sight where the field ends.
    const rim=max(abs(p.x.sub(eye.x)),abs(p.y.sub(eye.y))),far=smoothstep(SPAN/2-9,SPAN/2-3,rim)
    facing.assign(far)
    place.assign(vec3(p.x,here.add(deep).sub(.012).sub(select(positionGeometry.y.greaterThan(1.5),.02,0)).sub(far.mul(.4)),p.y))
    return place
  })()
  const shape=Fn(()=>{
    const p=place.xz,h=CELL*.75,rise=vec2(deepAt(p.add(vec2(h,0))).x.sub(deepAt(p.sub(vec2(h,0))).x),deepAt(p.add(vec2(0,h))).x.sub(deepAt(p.sub(vec2(0,h))).x)).div(2*h).toVar()
    // The wind draws fine ribs across its way, and close by single clumps show.
    const near=smoothstep(26,5,length(place.sub(cameraPosition))),q=vec2(dot(p,wind.way),dot(p,vec2(wind.way.y.negate(),wind.way.x)).mul(.35)).toVar()
    const ribs=(grain(q,.075).xy.sub(.5).mul(.3)).add(grain(p,.022).zw.sub(.5).mul(.2).mul(near)).add(grain(p,.31).xy.sub(.5).mul(.22))
    return vec3(rise.add(lean).add(ribs.mul(deepAt(p).y.mul(-.5).add(1))),0)
  })()
  material.normalNode=normalize(cameraViewMatrix.mul(vec4(shape.x.negate(),1,shape.y.negate(),0)).xyz)
  material.colorNode=Fn(()=>{
    const p=place.xz,here=deepAt(p).toVar(),fine=grain(p,.03).x,broad=grain(p,1.1).y
    // It ends in crumbs, and not in a line.
    Discard(here.x.lessThan(grain(p,.045).x.mul(.02).add(grain(p,.4).y.mul(.018)).add(.004)))
    const tone=vec3(...SNOW).mul(fine.mul(.05).add(broad.mul(.05)).add(.93)).toVar()
    // Little of the sky reaches the bottom of a track, and what does is blue.
    const by=(o:number)=>deepAt(p.add(vec2(o,0))).x.add(deepAt(p.sub(vec2(o,0))).x).add(deepAt(p.add(vec2(0,o))).x).add(deepAt(p.sub(vec2(0,o))).x).div(4).sub(here.x).max(0)
    const sunk=smoothstep(.004,.085,max(by(.16),by(.34).mul(.8))).toVar()
    return mix(tone,tone.mul(vec3(.74,.75,.77)),here.y.mul(.75)).mul(mix(vec3(1),vec3(.42,.47,.56),sunk))
  })()
  Object.assign(material,{name:'Snow of the storm',roughness:.93,metalness:0})

  /** Squares around the eye, fine ones close by and coarse ones beyond, with their gap in the second number of each corner. */
  function squares(){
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
    lay(127,4,34)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(place,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(place.map((_,n)=>n%3===1?1:0),3))
    g.setIndex(index)
    return g
  }
  const mesh=new T.Mesh(squares(),steady(material))
  Object.assign(mesh,{name:'Kinokset',frustumCulled:false,matrixAutoUpdate:false,receiveShadow:true,visible:false})
  let left=0,age=0,last=0
  return {
    mesh,
    /** The depth of the snow at a place, and how far it is pressed, for other shaders. */
    deepAt,
    /** Once a picture, before the scene. `ground` and `standing` are what the map from above shows, asked for only when it is drawn. */
    update(seconds:number,at_:{x:number;y:number;z:number},bodies:readonly Passer[],scenery:()=>{ground:readonly T.Object3D[];standing:readonly T.Object3D[]}){
      const on=blizzard.deep.value>.0005
      mesh.visible=on
      if(!on){known.value=0;last=0;return}
      const leap=!(seconds>=0&&seconds<5)||Math.hypot(at_.x-eye.value.x,at_.z-eye.value.y)>40
      if(leap)known.value=0
      age+=seconds>0?seconds:0
      left=leap?BEAT:left+seconds
      const moved=Math.hypot(at_.x-middle.value.x,at_.z-middle.value.y)>STEP||Math.abs(at_.y+UP-high.value)>12
      corner.value.set(Math.floor(at_.x/CELL)-SIDE/2,Math.floor(at_.z/CELL)-SIDE/2)
      // Streets arrive bit by bit, and whoever parked has gone.
      if(moved||leap||age>4){
        age=0
        middle.value.set(Math.round(at_.x/CELL)*CELL,Math.round(at_.z/CELL)*CELL)
        high.value=at_.y+UP
        above.position.set(middle.value.x,high.value,middle.value.y)
        above.lookAt(middle.value.x,high.value-1,middle.value.y)
        above.updateMatrixWorld()
        const {ground,standing}=scenery()
        for(const [i,shapes] of [ground,[...ground,...standing]].entries()){
          display.adopt(above)
          tops[i].setSize(SIDE,SIDE)
          casters.draw(tops[i],above,shapes,shapes)
        }
        display.compute(look)
      }else if(corner.value.distanceTo(before.value)>.5)display.compute(look)
      const n=Math.min(MOST,Math.floor(left/BEAT+1e-4))
      if(left>MOST*BEAT)left=n*BEAT
      count.value=Math.min(BODIES,bodies.length)
      for(let i=0;i<count.value;i++){
        const b=bodies[i]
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
    clear(){known.value=0;last=0;mesh.visible=false},
    dispose(){look.dispose();move.dispose();show.dispose();lie.dispose();snow.dispose();for(const map of tops){map.dispose();map.depthTexture.dispose()}mesh.geometry.dispose();material.dispose();mesh.removeFromParent()},
  }
}
export type Drifts=ReturnType<typeof createDrifts>

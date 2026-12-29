import {HalfFloatType,LinearFilter,NoColorSpace,RGBAFormat,RepeatWrapping,Vector2,Vector3,type Data3DTexture} from 'three'
import {Storage3DTexture as Grid,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,clamp,dot,exp,float,floor,fract,globalId,hash,length,max,min,mix,normalize,smoothstep,sqrt,texture3D,textureStore,uint,uvec3,vec2,vec3,vec4} from 'three/tsl'
import {mix as between,smooth} from '../core/route.js'
import type {Display} from './gpu/display.js'
import {number,pair,triple} from './gpu/nodes.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Texels to a side of the picture of the sky, and how many pictures there are: two to show and one to draw. */
const ACROSS=1280,PICTURES=3
/** A new picture takes this many frames. */
const FRAMES=80
/** A picture that has moved far shows clouds from the wrong side. So one frame draws more of the next one when the clouds move
 * more than this many metres in it, up to so many times as much. */
const HURRY=.8,MOST=6
const GROUP=8,STEPS=96
/** Metres from the ground to the lowest clouds. */
const BASE=950
/** The earth falls away under far clouds. A little more than the real one does, so that they come down to the horizon sooner. */
const EARTH=1.6e6
/** Metres that the clouds move for every step of their clock. */
const PACE=9,ALONG=[.93,.37] as const
/** Cells to a side of the shapes that all clouds are cut from. */
const CELLS=96
const FAR=40000
/** Texels to a side of the map of cloud shadows, and the metres that it covers. */
const SHADE=256,WIDE=9000

/** Cloudiness moves this much at once only when the weather is another one. A slow turn moves far less in a frame. */
const LEAP=.02
/** How much of the sky the clouds cover. From a clear sky they come one by one, and they close without a step. */
export const coverOf=(cloud:number)=>cloud<.59?between(-.3,.49,smooth((cloud-.25)/.3)):
  cloud<.934?between(.49,.839,(cloud-.59)/.344):.26+cloud*.62

/** From 0 to 1 between two values. Under a sky with few clouds the lower one can pass the upper one, and then there is nothing. */
export const remap=(x:F,a:F|number,b:F|number)=>x.sub(a).div(max(float(b as F).sub(a),.001))
const lift=(x:F)=>clamp(x,0,1)
/** How far along a view of this slope the clouds reach a height. */
const reach=(up:F,height:F|number)=>{
  const bend=float(1).sub(up.mul(up)).div(2*EARTH)
  return float(height as F).mul(2).div(up.add(sqrt(up.mul(up).add(bend.mul(4).mul(height)))))
}
/** The upper half of all directions, folded into a square with the horizon along its edges. */
const fold=(d:V3):V2=>{const p=d.xz.div(abs(d.x).add(abs(d.y)).add(abs(d.z))).toVar();return vec2(p.x.add(p.y),p.x.sub(p.y)).mul(.5).add(.5)}
const unfold=(uv:V2):V3=>{const q=uv.mul(2).sub(1),x=q.x.add(q.y).mul(.5),z=q.x.sub(q.y).mul(.5);return normalize(vec3(x,float(1).sub(abs(x)).sub(abs(z)),z))}

/** Clouds with a body, for High. A walk through the air takes too long for every pixel of every frame, so a picture of the
 * whole sky is drawn bit by bit over 80 frames, and fades in while the next one is drawn. The sky moves each picture along with the
 * wind, so the drift is steady at any speed of the clock. A picture holds no colours, only how much sun and sky each cloud gets. */
export function createClouds(display:Display,u:SkyUniforms,banks:Data3DTexture){
  const grid=(size:readonly [number,number,number],name:string)=>{
    const map=new Grid(...size)
    return Object.assign(map,{name,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false,minFilter:LinearFilter,magFilter:LinearFilter})
  }
  const shapes=grid([CELLS,CELLS,CELLS],'Cloud shapes'),sky=Object.assign(grid([ACROSS,ACROSS,PICTURES],'Clouds'),{type:HalfFloatType})
  shapes.wrapS=shapes.wrapT=shapes.wrapR=RepeatWrapping
  const shadows=grid([SHADE,SHADE,PICTURES],'Cloud shadows')
  const read=(map:Data3DTexture)=>texture3D(map) as unknown as {sample(at:V3):{level(l:F):V4}}
  const coarse=read(banks),cut=read(shapes as unknown as Data3DTexture),kept=read(sky as unknown as Data3DTexture),fallen=read(shadows as unknown as Data3DTexture)

  /** Round lumps: one in the middle of a cell and zero between cells. It repeats after `n` cells. */
  const lumps=(p:V3,n:number,seed:number)=>{
    const q=p.mul(n).toVar(),cell=floor(q).toVar(),least=float(9).toVar()
    for(let i=0;i<27;i++){
      const at=vec3(i%3-1,Math.floor(i/3)%3-1,Math.floor(i/9)-1),c=fract(cell.add(at).add(n).div(n)).mul(n).add(.5).floor().toVar()
      const id=uint(c.x.add(c.y.mul(n)).add(c.z.mul(n*n))).mul(uint(3)).add(uint(seed)),spot=vec3(hash(id),hash(id.add(uint(1))),hash(id.add(uint(2))))
      const gap=cell.add(at).add(spot).sub(q)
      least.assign(min(least,dot(gap,gap)))
    }
    return float(1).sub(min(sqrt(least),1))
  }
  const carve=Fn(()=>{
    const p=vec3(globalId).add(.5).div(CELLS).toVar()
    const a=lumps(p,4,11).toVar(),b=lumps(p,8,7013).toVar(),c=lumps(p,16,31337).toVar(),d=lumps(p,28,90001).toVar()
    const soft=coarse.sample(p).level(float(0)).r,big=a.mul(.625).add(b.mul(.25)).add(c.mul(.125))
    textureStore(shapes,uvec3(globalId),vec4(lift(remap(soft,big.sub(1).mul(.55),1)),big,b.mul(.55).add(c.mul(.3)).add(d.mul(.15)),1)).toStack()
  })().compute([CELLS/GROUP,CELLS/GROUP,CELLS/4] as unknown as number,[GROUP,GROUP,4])
  carve.setName('Cloud shapes')

  // As they were when the picture that is being drawn was begun.
  const cover=number(),flat=number(),drift=pair(),sun=triple(),picture=number(),row=number()
  const thick=mix(1500,760,flat),dim=mix(-.022,-.011,flat)
  /** How dense the cloud is in a place that already moves with the wind, `f` of the way from the base to the top. `crisp`
   * also cuts the smallest curls, which light on its way through the cloud can do without. */
  const density=(p:V3,f:F,fine:F,crisp=false)=>{
    const region=coarse.sample(vec3(p.x.div(23000),.31,p.z.div(23000))).level(float(0)).r.sub(.5).toVar()
    const shape=cut.sample(p.div(3600)).level(float(0)).toVar()
    // Heaps have a flat base and round tops of different heights. A closed sky is one even sheet.
    const top=mix(clamp(region.mul(1.5).add(shape.g.mul(.9)).add(.12),.25,.95),.95,flat)
    const heap=smoothstep(0,.09,f).mul(float(1).sub(smoothstep(top.mul(.45),top,f)))
    const body=lift(remap(shape.r.mul(mix(heap,smoothstep(0,.12,f).mul(float(1).sub(smoothstep(.55,1,f))).mul(.5).add(.5),flat)),float(1).sub(cover).sub(region.mul(.9)),1)).toVar()
    const lump=(size:number)=>cut.sample(p.div(size)).level(float(0)).b
    const small=crisp?mix(lump(900),lump(290),.35):lump(900)
    const bite=mix(float(1).sub(small),small.oneMinus().mul(.6).add(.2),lift(f.mul(4))).mul(fine).mul(mix(.6,.24,flat))
    // Behind the lumps of a closed sky lies an even sheet, so that no blue shows between them.
    return max(lift(remap(body,bite,1)),smoothstep(.1,.3,f).mul(float(1).sub(smoothstep(.45,.65,f))).mul(flat).mul(.2))
  }
  const draw=Fn(()=>{
    const cell=vec2(float(globalId.x),float(globalId.y).add(row)).toVar(),d=unfold(cell.add(.5).div(ACROSS)).toVar()
    const from=reach(d.y,BASE).toVar(),to=min(reach(d.y,thick.add(BASE)),from.add(15000)).toVar(),step=to.sub(from).div(STEPS).toVar()
    const start=fract(fract(dot(cell,vec2(.06711056,.00583715))).mul(52.9829189)),bend=float(1).sub(d.y.mul(d.y)).div(2*EARTH)
    const left=float(1).toVar(),sunny=float(0).toVar(),airy=float(0).toVar(),away=float(0).toVar()
    // Small shapes far away are finer than a texel.
    const fine=float(1).sub(smoothstep(9000,26000,from)).toVar()
    Loop(STEPS,({i}:{i:Node<'int'>})=>{
      const t=from.add(step.mul(float(i).add(start))).toVar(),high=d.y.mul(t).add(bend.mul(t).mul(t)).sub(BASE).toVar()
      const p=vec3(d.x.mul(t).add(drift.x),high,d.z.mul(t).add(drift.y)).toVar(),f=high.div(thick).toVar(),here=density(p,f,fine,true).toVar()
      If(here.greaterThan(.004),()=>{
        const shade=float(0).toVar()
        let before=0
        for(const far of [55,150,310,590,1050]){
          const q=p.add(sun.mul((before+far)/2)).toVar()
          shade.addAssign(density(q,lift(q.y.div(thick)),fine).mul(far-before))
          before=far
        }
        // Light that has bounced around in the cloud gets deeper into it than light that comes straight.
        const lit=exp(shade.mul(dim)).mul(.66).add(exp(shade.mul(dim).mul(.2)).mul(.34)).mul(float(1).sub(exp(here.mul(-9)).mul(.35)))
        const part=float(1).sub(exp(here.mul(step).mul(-.05))).mul(left).toVar()
        sunny.addAssign(part.mul(lit))
        airy.addAssign(part.mul(lift(f.mul(.85).add(.25))))
        away.addAssign(part.mul(t.div(FAR)))
        left.subAssign(part)
      })
      If(left.lessThan(.012),()=>{Break()})
    })
    textureStore(sky,uvec3(uint(cell.x),uint(cell.y),uint(picture)),vec4(sunny,airy,away,left.oneMinus())).toStack()
  })().computeKernel([GROUP,GROUP,1])
  draw.setName('Clouds')

  // The sun that gets through the clouds to the ground, seen from above.
  const middle=pair()
  const cast=Fn(()=>{
    const cell=vec2(globalId.xy).toVar(),ground=cell.add(.5).div(SHADE).sub(.5).mul(WIDE).add(middle).toVar(),deep=float(0).toVar()
    Loop(16,({i}:{i:Node<'int'>})=>{
      const f=float(i).add(.5).div(16).toVar(),high=f.mul(thick).toVar(),way=high.add(BASE).div(sun.y)
      deep.addAssign(density(vec3(ground.x.add(sun.x.mul(way)),high,ground.y.add(sun.z.mul(way))),f,float(1)))
    })
    textureStore(shadows,uvec3(uint(cell.x),uint(cell.y),uint(picture)),vec4(vec3(exp(deep.mul(thick).div(sun.y.mul(16)).mul(-.012))),1)).toStack()
  })().compute([SHADE/GROUP,SHADE/GROUP,1] as unknown as number,[GROUP,GROUP,1])
  cast.setName('Cloud shadows')

  const on=number(),old=pair(),young=pair(),oldAt=number(),youngAt=number(),blend=number()
  /** Sun, light from the sky and distance, each times the share of the view that the clouds hide, and that share. */
  const look=(d:V3)=>{
    const t=reach(d.y,thick.mul(.3).add(BASE)).toVar(),p=d.xz.mul(t).toVar()
    const one=(shift:Node<'vec2'>,which:F)=>{
      const q=p.add(shift).toVar(),y=max(float(BASE).add(thick.mul(.3)).sub(dot(q,q).div(2*EARTH)),length(q).mul(.001))
      return kept.sample(vec3(fold(normalize(vec3(q.x,y,q.y))),which.add(.5).div(PICTURES))).level(float(0))
    }
    return mix(one(old,oldAt),one(young,youngAt),blend)
  }

  const oldFrom=pair(),youngFrom=pair(),shading=number()
  /** The share of the sun that the clouds let through to a place in the city. */
  const through=(p:V2)=>{
    const one=(from:Node<'vec2'>,which:F)=>{
      const uv=p.sub(from).div(WIDE).add(.5).toVar(),rim=min(uv,vec2(1).sub(uv)).toVar()
      return mix(1,fallen.sample(vec3(clamp(uv,0,1),which.add(.5).div(PICTURES))).level(float(0)).r,smoothstep(0,.05,min(rim.x,rim.y)))
    }
    return mix(one(oldFrom,oldAt),one(youngFrom,youngAt),blend)
  }

  const places=[new Vector2(),new Vector2(),new Vector2()],phases=[0,0,0],way=new Vector3()
  let carved=false,writing=2,frame=-1,was:number|undefined,phase=0
  function begin({x:east,z:south}:Vector3){
    const {x,y,z}=u.sunDir.value,cloud=u.cloud.value
    phases[writing]=phase
    sun.value.copy(way.set(x,Math.max(.23,y),z).normalize())
    cover.value=coverOf(cloud)
    flat.value=Math.min(1,Math.max(0,(cloud-.6)/.3))
    drift.value.set(ALONG[0],ALONG[1]).multiplyScalar(phase*PACE)
    middle.value.copy(places[writing].set(east,south)).add(drift.value)
    picture.value=writing
    frame=0
  }
  function rows(from:number,count:number){
    row.value=from
    display.compute(draw,[ACROSS/GROUP,count/GROUP,1])
  }
  /** Show the picture that is done and start on the next one. */
  function turn(){
    oldAt.value=youngAt.value
    youngAt.value=writing
    writing=3-oldAt.value-youngAt.value
  }
  /** `open` is how far the eye is under the open sky. */
  function update(eye:Vector3,open:number){
    on.value=u.film.value>0&&u.cloud.value>.25&&open>0?1:0
    shading.value=on.value*open
    if(!on.value){was=undefined;return}
    if(!carved){carved=true;display.compute(carve)}
    // When the wind goes back, what is on show stays where it is, and the next picture shows the old clouds.
    const back=Math.min(0,u.cloudPhase.value-phase),parts=Math.min(MOST,FRAMES-frame,Math.max(1,Math.ceil((u.cloudPhase.value-phase)*PACE/HURRY)))
    for(let i=0;i<PICTURES;i++)phases[i]+=back
    phase=u.cloudPhase.value
    const cloud=u.cloud.value,leap=was===undefined||Math.abs(cloud-was)>LEAP
    was=cloud
    if(leap){
      // Another weather, or the first picture of all. A sky that turns slowly goes from picture to picture.
      begin(eye)
      rows(0,ACROSS)
      display.compute(cast)
      youngAt.value=writing
      oldAt.value=writing
      writing=(writing+1)%PICTURES
      begin(eye)
    }else{
      rows(ACROSS/FRAMES*frame,ACROSS/FRAMES*parts)
      if((frame+=parts)===FRAMES){display.compute(cast);turn();begin(eye)}
    }
    blend.value=frame/FRAMES
    for(const [shift,at] of [[old,oldAt],[young,youngAt]] as const)shift.value.set(ALONG[0],ALONG[1]).multiplyScalar((phase-phases[at.value])*PACE)
    // A shadow goes with its cloud, against the shift by which the sky looks its cloud up.
    oldFrom.value.copy(places[oldAt.value]).sub(old.value)
    youngFrom.value.copy(places[youngAt.value]).sub(young.value)
  }
  return {on,shading,look,through,update,
    /** What is on show and what is being drawn. */
    now:{picture,oldAt,youngAt,blend,old,young},dispose(){for(const one of [shapes,sky,shadows,carve,draw,cast])one.dispose()}}
}
export type Clouds=ReturnType<typeof createClouds>
/** Metres that a value of one in the third channel stands for. */
export const CLOUD_FAR=FAR

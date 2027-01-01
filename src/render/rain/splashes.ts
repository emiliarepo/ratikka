import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cameraWorldMatrix,dot,exp,float,floor,fract,length,max,min,mix,mod,normalize,positionGeometry,screenSize,screenUV,select,sign,sin,smoothstep,step,texture,varying,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Lamplight} from '../gpu/lamplight.js'
import {glint} from '../glint.js'
import {MOST_BODIES,dryRooms,listed,within} from '../dry.js'
import {number} from '../gpu/nodes.js'
import type {Cabin} from '../optics/cinema.js'
import type {Cover} from '../optics/cover.js'
import {soaking} from './air.js'
import {stands} from '../water/seen.js'
import {HOLLOW,earthPool} from '../rainlight/shaders.js'
import {SUNKEN,hollowAt} from '../hollows.js'
import type {Over} from '../showers.js'
import type {Sky} from '../weather.js'
import type {RoadCar} from './cars.js'

type F=Node<'float'>
/** Drops that burst at once: on the tops of cars, on those of trams and buses, on roofs of shelters, stalls and low houses, on the ground before
 * the feet and on the ground further off. */
const CARS=5200,BODIES=4200,ROOFS=5600,FEET=9000,STREET=15000,TOPS=CARS+BODIES+ROOFS,ALL=TOPS+FEET+STREET
/** Metres across the squares around the eye in which those on the ground fall. */
const NEAR=11,FAR=52
/** Cars that have them, the metres around the eye with roofs, and metres to the last splash that can be told from the next. */
const MOST_CARS=26,ROUND=44,END=46
/** Half the length and half the width of what stands on wheels, the height of its roof, and that of its bonnet. */
const SHAPE:Readonly<Record<string,readonly [number,number,number,number]>>={car:[2.15,.8,1.46,.9],van:[2.6,.93,2.05,1.15],lorry:[4.6,1.15,3.1,2.3],bus:[5.9,1.2,3.05,3.05],artic:[8.6,1.2,3.05,3.05]}

/** Where a drop lands that falls at `part` of a square around the eye, `box` metres wide: the ground that the eye sees there. `ground` is about how
 * high that lies. W is 0 if something stands before it, or if what stands there is not level. The square moves with the eye and its places do not. */
export function landing(over:Over,part:Node<'vec2'>,box:F,ground:F){
  const flat=mod(part.mul(box).sub(cameraPosition.xz).add(box.mul(.5)),box).sub(box.mul(.5)).add(cameraPosition.xz).toVar(),p=vec3(flat.x,ground,flat.y).toVar(),out=vec4(0,-999,0,0).toVar()
  const at=()=>{const c=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p,1))).toVar();return {uv:c.xy.div(max(c.w,.05)).mul(.5).add(.5).toVar(),away:c.w}}
  const first=at(),inside=(uv:Node<'vec2'>)=>max(abs(uv.x.sub(.5)),abs(uv.y.sub(.5))).lessThan(.52)
  If(first.away.greaterThan(.5).and(inside(first.uv)),()=>{
    // The road rises and falls, so look again at the height that was found there.
    p.y.assign(cameraWorldMatrix.mul(vec4(over.eyeAt(first.uv),1)).y.clamp(ground.sub(3),ground.add(3)))
    const {uv}=at(),seen=cameraWorldMatrix.mul(vec4(over.eyeAt(uv),1)).xyz.toVar(),beside=cameraWorldMatrix.mul(vec4(over.eyeAt(uv.add(vec2(0,.003))),1)).xyz.sub(seen).toVar()
    out.assign(vec4(seen,step(length(seen.xz.sub(flat)),box.mul(.03).add(.12)).mul(step(abs(beside.y),length(beside.xz).mul(.3)))))
  })
  return out
}

/** What rain does on everything that is hard and level: each drop bursts into a crown a finger wide, and thousands of them stand as a pale fur
 * on roofs and bonnets. They lie over the picture like the rain, as none of them is there long enough for the pictures before to know it. */
export function createSplashes({u}:Pick<Sky,'u'>,over:Over,cover?:Cover,lamps?:Lamplight,holds?:Holds){
  let state=77123
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296),data=new Float32Array(ALL*4)
  for(let i=0;i<ALL;i++)data.set([rand(),rand(),rand(),i<CARS?i%MOST_CARS:i<CARS+BODIES?100+i%MOST_BODIES:i<TOPS?-1:i<TOPS+FEET?-2:-3],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-.12,0,1,-.12,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=ALL
  const cars=Array.from({length:MOST_CARS},()=>new T.Vector4(0,-999)),forms=Array.from({length:MOST_CARS},()=>new T.Vector4()),turns=Array.from({length:MOST_CARS},()=>new T.Vector4())
  const places=listed(cars),shapes=listed(forms),ways=listed(turns),rooms=dryRooms(),floors=listed(rooms.a),lengths=listed(rooms.b),bodies=number(),tm=number(),ground=number(),pour=number(),night=number(),one=float(1)
  const at=varying(positionGeometry.xy),lot=varyingProperty('vec3','splashLot'),age=varyingProperty('float','splashAge'),shown=varyingProperty('float','splashShown'),ahead=varyingProperty('float','splashAhead')
  const light=varyingProperty('vec3','splashLight'),material=new NodeMaterial()
  Object.assign(material,{name:'Splashes',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
  /** 0 below a tram, a bus or a car. */
  const open=(p:Node<'vec3'>)=>{
    const dry=within(floors,lengths,bodies,p).toVar()
    Loop(MOST_CARS,({i})=>{
      const body=places.element(i).toVar(),off=p.sub(body.xyz).toVar(),form=shapes.element(i),way=ways.element(i)
      If(abs(dot(off.xz,way.xy)).lessThan(form.x).and(abs(off.x.mul(way.y).sub(off.z.mul(way.x))).lessThan(form.y)).and(off.y.lessThan(form.z)).and(off.y.greaterThan(-1)),()=>{dry.assign(1);Break()})
    })
    return dry.oneMinus()
  }
  material.vertexNode=Fn(()=>{
    const seed=attribute<'vec4'>('seed','vec4'),place=vec4(2,2,2,1).toVar(),beat=tm.mul(seed.z.mul(1.4).add(2.3)).add(seed.x.mul(17)).toVar(),turn=floor(beat).toVar(),old=fract(beat).mul(3.1).toVar()
    // A drop has burst within a tenth of a second. The next one of this row falls somewhere else.
    If(old.lessThan(1).and(fract(seed.y.mul(91).add(turn.mul(.271))).lessThan(pour)),()=>{
      const own=fract(seed.xyz.mul(vec3(1,1,7.7)).add(turn.mul(vec3(.6180,.4142,.7321)))).toVar(),p=vec3(0,-999,0).toVar(),kind=seed.w,most=float(0).toVar()
      If(kind.greaterThan(99.5),()=>{
        const i=kind.sub(100)
        If(i.lessThan(bodies),()=>{
          const floorAt=floors.element(i.toInt() as unknown as Node<'int'>),way=lengths.element(i.toInt() as unknown as Node<'int'>).toVar(),half=length(way.xz).reciprocal().toVar(),along=way.xz.mul(half)
          const s=own.x.mul(2).sub(1).mul(half.sub(.5)).toVar(),d=own.y.mul(2).sub(1).mul(way.w.mul(half)).toVar()
          // The edges of a roof are round.
          p.assign(floorAt.xyz.add(vec3(along.x.mul(s).add(along.y.mul(d)),floorAt.w.add(way.y.mul(s).div(half)).sub(d.div(way.w.mul(half)).pow2().pow3().mul(.16)),along.y.mul(s).sub(along.x.mul(d)))))
          most.assign(1)
        })
      }).ElseIf(kind.greaterThan(-.5),()=>{
        const body=places.element(kind.toInt() as unknown as Node<'int'>).toVar()
        If(body.y.greaterThan(-900),()=>{
          const form=shapes.element(kind.toInt() as unknown as Node<'int'>).toVar(),way=ways.element(kind.toInt() as unknown as Node<'int'>).toVar(),s=own.x.mul(2).sub(1).toVar(),d=own.y.mul(2).sub(1).toVar()
          // The roof lies over the seats, with a bonnet before it and a boot behind it.
          const roof=smoothstep(-.86,-.52,s).mul(smoothstep(.2,.62,s).oneMinus()),high=mix(form.w.add(select(s.lessThan(0),.12,0)),form.z,roof).sub(d.pow2().pow3().mul(.12)).toVar()
          d.mulAssign(mix(1,.84,roof))
          p.assign(body.xyz.add(vec3(way.x.mul(s).mul(form.x).add(way.y.mul(d).mul(form.y)),high,way.y.mul(s).mul(form.x).sub(way.x.mul(d).mul(form.y)))))
          most.assign(body.w)
        })
      }).Else(()=>{
        If(kind.lessThan(-1.5),()=>{
          const box=select(kind.lessThan(-2.5),FAR,NEAR)
          const found=landing(over,own.xy,box,ground).toVar()
          p.assign(found.xyz)
          most.assign(found.w.mul(select(kind.lessThan(-2.5),smoothstep(NEAR*.3,NEAR*.5,length(p.xz.sub(cameraPosition.xz))),1)))
          If(most.greaterThan(0),()=>{most.mulAssign(open(p.add(vec3(0,.3,0))))})
        })
        if(cover)If(kind.greaterThan(-1.5),()=>{
          const flat=mod(own.xy.mul(ROUND).sub(cameraPosition.xz).add(ROUND/2),ROUND).sub(ROUND/2).add(cameraPosition.xz).toVar(),top=cover.top(flat).toVar(),rise=top.sub(cameraPosition.y)
          If(rise.greaterThan(-14).and(rise.lessThan(9)),()=>{
            p.assign(vec3(flat.x,top.add(.01),flat.y))
            most.assign(1)
          })
        })
      })
      const mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),z=mv.z.negate().toVar()
      If(most.greaterThan(0).and(z.greaterThan(.4)).and(z.lessThan(END)),()=>{
        if(cover)most.mulAssign(cover.open(p.add(vec3(0,.12,0))))
        // Large drops make tall crowns. One finer than a pixel keeps the size of it and gives up light.
        const heavy=own.z.mul(own.z).toVar(),size=heavy.mul(own.z).mul(.022).add(.007).toVar(),least=z.mul(.0011).toVar(),grown=max(1,least.div(size)).toVar()
        const wide=size.mul(old.sqrt().mul(.8).add(.35)).mul(grown).toVar(),tall=size.mul(old.mul(old.oneMinus()).mul(4).mul(.9).add(.35)).mul(1.5).mul(grown)
        mv.xyz.addAssign(cameraViewMatrix.mul(vec4(0,positionGeometry.y.mul(tall),0,0)).xyz)
        mv.x.addAssign(positionGeometry.x.mul(wide))
        lot.assign(own)
        age.assign(old)
        ahead.assign(z.sub(.05))
        shown.assign(most.mul(old.oneMinus()).mul(smoothstep(END*.6,END,z).oneMinus()).div(grown.pow(.8)).mul(heavy.mul(.5).add(.5)))
        light.assign(mix(u.skyMid,u.horizon,.3).mul(.85))
        if(lamps)If(night.greaterThan(.02),()=>{
          const lit=vec3(0).toVar(),sight=p.sub(cameraPosition).normalize().toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=delta.dot(delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(5)).mul(smoothstep(0,.98,delta.dot(sight).div(d.sqrt().max(.01))).mul(3).add(.7)).mul(select(glow.w.greaterThan(0),.05,1)))
          })
          light.addAssign(glint(lit.mul(1.7),.9).mul(night))
        })
        place.assign(cameraProjectionMatrix.mul(mv))
      })
    })
    return place
  })()
  material.fragmentNode=Fn(()=>{
    // A thin cup, clearest at its two sides, that opens and sinks. Half of the drops hardly make one and throw up a thread of water instead, with a bead on it.
    const x=at.x,y=at.y,jet=step(.55,lot.z),open=smoothstep(0,.35,age),tall=age.mul(age.oneMinus()).mul(4).mul(.42).add(.1).mul(jet.mul(-.6).add(1)).toVar()
    const rim=sin(x.mul(lot.x.mul(5).add(4)).add(lot.y.mul(40))).mul(.1).add(sin(x.mul(lot.z.mul(9).add(11)).add(lot.x.mul(40))).mul(.07)).add(1).mul(tall),side=open.mul(.3).add(.4).add(y.mul(.25)).toVar(),out=x.div(side).toVar()
    const cup=smoothstep(.8,1.08,abs(out)).oneMinus().mul(smoothstep(-.12,.12,y.sub(rim)).oneMinus()).mul(smoothstep(-.12,.02,y)).mul(out.mul(out).mul(.75).add(.2))
    const bead=(a:F,b:F,r:number)=>smoothstep(r*.2,r,length(vec2(x.sub(a),y.sub(b).mul(.6)))).oneMinus()
    const flown=age.mul(1.5).sub(age.mul(age).mul(.95)).add(.15).toVar(),lean=lot.x.sub(.5).mul(.5).mul(y)
    const thread=smoothstep(.03,.13,abs(x.sub(lean))).oneMinus().mul(smoothstep(-.1,0,y)).mul(smoothstep(flown.mul(.6),flown.mul(.95),y).oneMinus()).mul(.7).add(bead(lot.x.sub(.5).mul(.5).mul(flown),flown,.15))
    const thrown=bead(lot.x.mul(.5).add(.3),flown.mul(.8),.1).add(bead(lot.y.mul(-.6).sub(.2),flown.mul(lot.z.mul(.5).add(.4)),.09)).mul(.7)
    const water=min(1,mix(cup.add(thrown),cup.mul(.5).add(thread),jet)).toVar(),v=water.mul(shown).mul(over.clear(ahead)).mul(.85).toVar()
    v.lessThan(.002).discard()
    return vec4(light.mul(v),v.mul(.7))
  })()
  const reached=(p:Node<'vec3'>,own:F)=>cover?cover.open(p).mul(own):own
  const found=holds&&groundAround(holds),rings=createRings({u},over,{tm,pour,ground},found?.at,p=>reached(p,open(p)))
  // A car is shut, so its roof is all of it that rain can reach. A tram shows its floor and its seats.
  const specks=createSpecks({u},over,{tm,pour,night},p=>reached(p,within(floors,lengths,bodies,p).oneMinus()))
  const mesh=new T.Mesh(g,material),near:{car:RoadCar;d:number}[]=[]
  Object.assign(mesh,{name:'Splashes',frustumCulled:false,matrixAutoUpdate:false,visible:false})
  over.scene.add(specks.mesh,rings.mesh,mesh)
  return {
    mesh,
    /** `rain` runs from 0 to 1, and above that in a downpour. */
    update(time:number,rain:number,dark:number,eye:T.Vector3,street:number,vehicles:Iterable<T.Object3D>,traffic:Iterable<RoadCar>,cabin?:Cabin|null){
      mesh.visible=rings.mesh.visible=specks.mesh.visible=rain>.02
      if(!mesh.visible)return
      tm.value=time%4096
      pour.value=Math.min(1,.25+.6*rain)*Math.min(1,rain*4)
      night.value=dark
      ground.value=street
      found?.follow(eye.x,eye.z)
      bodies.value=rooms.collect(vehicles,eye,END,cabin)
      near.length=0
      for(const car of traffic){
        const d=(car.x-eye.x)**2+(car.z-eye.z)**2
        if(d<END*END&&SHAPE[car.type??'car'])near.push({car,d})
      }
      near.sort((a,b)=>a.d-b.d)
      for(let i=0;i<MOST_CARS;i++){
        const car=near[i]?.car
        if(!car){cars[i].y=-999;continue}
        const [half,wide,roof,bonnet]=SHAPE[car.type??'car']
        cars[i].set(car.x,car.y,car.z,1)
        forms[i].set(half,wide,roof,bonnet)
        turns[i].set(-Math.sin(car.yaw),-Math.cos(car.yaw),0,0)
      }
    },
    dispose(){g.dispose();material.dispose();mesh.removeFromParent();rings.dispose();specks.dispose();found?.dispose()}
  }
}

/** Metres to the last specks. */
const REACH=120
/** Hard rain covers a road with specks of white, far more of them than there are crowns. One drawing over the whole picture finds the ground in it and
 * the drops on that. A speck stands upright, so it covers more of the road the flatter one looks, and the end of a street turns pale. */
function createSpecks({u}:Pick<Sky,'u'>,over:Over,{tm,pour,night}:Record<'tm'|'pour'|'night',F>,open:(p:Node<'vec3'>)=>F){
  const g=new T.BufferGeometry(),material=new NodeMaterial(),grains=texture(u.grains.value)
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  Object.assign(material,{name:'Specks of rain',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexNode:vec4(positionGeometry.xy,0,1)})
  material.fragmentNode=Fn(()=>{
    const uv=vec2(screenUV.x,screenUV.y.oneMinus()).toVar(),p=cameraWorldMatrix.mul(vec4(over.eyeAt(uv),1)).xyz.toVar()
    const view=p.sub(cameraPosition).toVar(),far=length(view).toVar(),share=float(0).toVar()
    // Ask the space for the normal. The change of `p` from point to point runs away from the eye where a roof ends before the street, and every
    // edge of a car then counted as level ground and had a pale dotted line.
    // How flat one looks counts from the road and not from the horizon. A street that climbs was as white as the sky up to the height of the eye
    // and had none above it, with a line straight across. `rise` is below zero for a ceiling.
    If(far.lessThan(REACH),()=>{
      const lies=over.normalAt(uv).toVar(),level=lies.dot(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz).toVar(),rise=lies.dot(cameraViewMatrix.mul(vec4(view.div(far),0)).xyz).mul(sign(level)).negate().toVar()
      // How high the eye is above what they burst on. At the height of the eye, as on a hedge or the top of a wall, they are only white points.
      const above=smoothstep(.2,.55,rise.mul(far)).toVar()
      // A leaf that happens to lie level is no ground: around it nothing else does. The road beside a car or a wall goes on to one side only. Asked on both, it kept
      // a dark seam of steps five points wide around everything that stood on it.
      const next=(x:number,y:number)=>over.normalAt(uv.add(vec2(x,y).div(screenSize))).dot(lies)
      If(level.abs().greaterThan(.95).and(rise.greaterThan(.004)).and(above.greaterThan(0)).and(max(next(5,0),next(-5,0)).add(max(next(0,4),next(0,-4))).greaterThan(1.8)),()=>{
        const flat=length(view.xz).max(.1).toVar(),way=view.xz.div(flat).toVar(),pixel=far.mul(.0011).toVar()
        // Before the feet each one can be told from the next, and as many as further off would be a pattern.
        const few=smoothstep(3,11,far).mul(.25).add(.2).toVar()
        // Each sheet of squares lies at an angle of its own and most squares stay empty, or the drops would stand in rows.
        const seen=(size:number,angle:number)=>{
          const c=Math.cos(angle),s=Math.sin(angle),turned=(v:Node<'vec2'>)=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))),q=turned(p.xz).toVar(),ahead=turned(way).toVar()
          const turn=floor(tm.mul(12).add(angle)).toVar(),cell=floor(q.div(size)).toVar()
          const lot=(grains.sample(cell.add(turn.mul(vec2(37,91))).add(.5).add(size*311).div(256)).level(float(0)) as unknown as Node<'vec4'>).toVar(),odd=fract(lot.mul(vec4(7.3,5.9,8.7,6.1))).toVar()
          const off=q.sub(cell.add(lot.xy.mul(.7).add(.15)).mul(size)).toVar(),high=dot(off,ahead).mul(rise).toVar(),aside=off.x.mul(ahead.y).sub(off.y.mul(ahead.x)).toVar()
          // A thread no longer than a finger is wide, and what it throws to both sides. Most are faint, and a few catch the light.
          const least=odd.z.mul(.0022).add(.0016).toVar(),bright=odd.y.pow(3).mul(.85).add(.15)
          // One that is a single point of the picture would be a hard white dot. It is spread over three, and as much fainter.
          const bead=(x:F|number,y:F|number,part:number)=>{
            const own=least.mul(part),wide=max(own,pixel.mul(1.7)).toVar()
            return smoothstep(0,1,length(vec2(aside.sub(x),high.sub(y).mul(.7))).div(wide)).oneMinus().mul(own.div(wide).pow(1.3))
          }
          const spot=bead(0,.003,1.25).add(bead(odd.x.mul(.016).add(.004),odd.w.mul(.013),.7)).add(bead(odd.w.mul(-.015).sub(.003),odd.x.mul(.015),.6))
          // A square narrower than a few points of the picture has the mean of all its specks.
          const mean=1.6e-5/size**2,fine=smoothstep(.12,.4,pixel.div(rise.max(.02)).div(size))
          return mix(spot.mul(bright).mul(step(odd.z,pour.mul(few))),pour.mul(mean).div(rise.max(.02)),fine)
        }
        share.assign(seen(.083,.4).add(seen(.127,1.3)).add(seen(.061,2.3)).min(1).mul(above).mul(smoothstep(REACH*.5,REACH,far).oneMinus()))
        If(share.greaterThan(.003),()=>{share.mulAssign(open(p.add(vec3(0,.25,0))))})
      })
    })
    share.lessThan(.003).discard()
    const v=share.mul(mix(.62,.16,night))
    return vec4(mix(u.skyMid,u.horizon,.3).mul(v),v.mul(.6))
  })()
  const mesh=new T.Mesh(g,material)
  Object.assign(mesh,{name:'Specks of rain',frustumCulled:false,matrixAutoUpdate:false,visible:false,renderOrder:-3})
  return {mesh,dispose(){g.dispose();material.dispose();mesh.removeFromParent()}}
}

/** What rain finds at a place: 1 is hard, 0 drinks it, and .5 is trodden earth, which has a few puddles. */
export type Holds=(x:number,z:number)=>number
/** Points to the metre and along the side of the square of ground around the eye that is looked up for the rings. */
const FINE=4,SIDE=64
/** Keeps what the ground is around the eye. A place keeps its point while the eye moves, so each picture looks up only what is new. */
function groundAround(holds:Holds){
  const data=new Uint8Array(SIDE*SIDE),seen=new Int32Array(SIDE*SIDE*2).fill(0x7fffffff),map=new T.DataTexture(data,SIDE,SIDE,T.RedFormat),wrap=(v:number)=>(v%SIDE+SIDE)%SIDE
  map.wrapS=map.wrapT=T.RepeatWrapping
  let lastI=NaN,lastK=NaN
  return {
    at:(p:Node<'vec2'>)=>texture(map,floor(p.mul(FINE)).add(.5).div(SIDE)).level(float(0)).r as unknown as F,
    follow(x:number,z:number){
      const i=Math.floor(x*FINE),k=Math.floor(z*FINE)
      if(i===lastI&&k===lastK)return
      lastI=i;lastK=k
      for(let b=k-SIDE/2;b<k+SIDE/2;b++)for(let a=i-SIDE/2;a<i+SIDE/2;a++){
        const n=wrap(b)*SIDE+wrap(a)
        if(seen[2*n]===a&&seen[2*n+1]===b)continue
        seen[2*n]=a;seen[2*n+1]=b
        data[n]=Math.round(holds((a+.5)/FINE,(b+.5)/FINE)*255)
      }
      map.needsUpdate=true
    },
    dispose(){map.dispose()}
  }
}

/** Rings at once, metres across the square around the eye that they fall in, and the widest one, in metres. */
const RINGS=9000,SQUARE=13,WIDEST=.15
/** The rings that drops leave where water stands. A ring is a lens that lies on the road: it moves what the water mirrors, and shows nothing of its own. */
function createRings({u}:Pick<Sky,'u'>,over:Over,{tm,pour,ground}:Record<'tm'|'pour'|'ground',F>,holdsAt:((p:Node<'vec2'>)=>F)|undefined,open:(p:Node<'vec3'>)=>F){
  let state=5519
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296),g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:RINGS*3},rand),3))
  g.instanceCount=RINGS
  const at=varying(positionGeometry.xy),old=varyingProperty('float','ringOld'),span=varyingProperty('float','ringSpan'),shown=varyingProperty('float','ringShown'),ahead=varyingProperty('float','ringAhead')
  const material=new NodeMaterial(),grains=texture(u.grains.value),grain=(p:Node<'vec2'>)=>grains.sample(p.div(256)).level(float(0)) as unknown as Node<'vec4'>
  Object.assign(material,{name:'Rings',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
  material.vertexNode=Fn(()=>{
    const seed=attribute<'vec3'>('seed','vec3'),place=vec4(2,2,2,1).toVar(),beat=tm.mul(seed.z.mul(.5).add(1.7)).add(seed.x.mul(17)).toVar(),turn=floor(beat).toVar()
    If(fract(seed.y.mul(91).add(turn.mul(.271))).lessThan(pour),()=>{
      const own=fract(seed.mul(vec3(1,1,7.7)).add(turn.mul(vec3(.6180,.4142,.7321)))).toVar(),found=landing(over,own.xy,float(SQUARE),ground).toVar(),p=found.xyz.toVar(),range=length(p.sub(cameraPosition)).toVar()
      // Water stands in the hollows of the road, where the ground has its puddles. Elsewhere a film of it is only thick enough in hard rain,
      // and on a dry street there is none at all.
      const deep=smoothstep(.36,.62,grain(hollowAt(p.xz).mul(SUNKEN)).x.mul(.72).add(grain(p.xz.mul(.049)).x.mul(.28))).mul(.85).add(.15)
      const most=found.w.mul(smoothstep(SQUARE*.36,SQUARE*.5,range).oneMinus()).mul(deep).mul(smoothstep(.35,.7,soaking)).toVar()
      if(holdsAt){
        // Grass and sand drink the rain, and on paving the water itself has rings. These lie in the puddles of trodden earth.
        const held=holdsAt(p.xz).toVar(),pool=smoothstep(.0,.02,earthPool(grain(hollowAt(p.xz).mul(SUNKEN)).x,grain(p.xz.mul(HOLLOW)).x))
        most.mulAssign(select(held.greaterThan(.75),stands.oneMinus(),select(held.greaterThan(.25),pool,0)))
      }
      If(most.greaterThan(.01),()=>{
        most.mulAssign(open(p.add(vec3(0,.3,0))))
        const size=own.z.mul(.6).add(.4).mul(WIDEST),mv=cameraViewMatrix.mul(vec4(p.add(vec3(positionGeometry.x.mul(size),.004,positionGeometry.y.mul(size))),1)).toVar()
        old.assign(fract(beat))
        span.assign(size)
        shown.assign(most)
        ahead.assign(mv.z.negate())
        place.assign(cameraProjectionMatrix.mul(mv))
      })
    })
    return place
  })()
  material.fragmentNode=Fn(()=>{
    const r=length(at).toVar(),front=old.mul(.86).add(.05).toVar(),off=r.sub(front).mul(span).toVar()
    r.greaterThan(1).discard()
    // Three crests a finger apart run out together, and the first is the highest.
    const packet=off.mul(off).mul(-9000).exp().add(off.add(.013).mul(off.add(.013)).mul(-9000).exp().mul(.6)),wave=sin(off.mul(480)).mul(packet).mul(old.oneMinus().pow(1.4)).mul(smoothstep(0,.05,old)).mul(shown).toVar()
    const uv=vec2(screenUV.x,screenUV.y.oneMinus()).toVar(),out=at.div(max(r,.01)).toVar(),turned=cameraViewMatrix.mul(vec4(out.x,0,out.y,0)).xyz
    const seen=over.eyeAt(uv).toVar(),flat=smoothstep(.05,.12,abs(seen.z.negate().sub(ahead)).mul(abs(normalize(seen).dot(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)).add(.05))).oneMinus()
    // A slope towards the eye shows what lies lower in the mirror, and one away from it the sky.
    const lean=vec2(turned.x,turned.z.negate()).mul(wave).toVar(),image=over.picture(uv.add(lean.mul(vec2(.018,.05))).clamp(.001,.999)).toVar()
    const glint=max(0,lean.y).mul(.16),cover=min(1,abs(wave).mul(5)).mul(flat).toVar()
    cover.lessThan(.01).discard()
    return vec4(image.mul(lean.y.mul(.5).add(1)).add(u.skyMid.mul(glint)).mul(cover),cover)
  })()
  const mesh=new T.Mesh(g,material)
  Object.assign(mesh,{name:'Rings',frustumCulled:false,matrixAutoUpdate:false,visible:false,renderOrder:-2})
  return {mesh,dispose(){g.dispose();material.dispose();mesh.removeFromParent()}}
}

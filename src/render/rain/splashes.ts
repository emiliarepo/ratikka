import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,floor,fract,length,max,min,mix,mod,positionGeometry,renderGroup,select,sin,smoothstep,step,uniformArray,varying,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {StreetVehicle} from '../../life/people/index.js'
import type {Lamplight} from '../gpu/lamplight.js'
import {MOST_BODIES,dryRooms} from '../dry.js'
import {number} from '../gpu/nodes.js'
import type {Cabin} from '../optics/cinema.js'
import type {Cover} from '../optics/cover.js'
import type {Over} from '../showers.js'
import type {Sky} from '../weather.js'

type F=Node<'float'>
/** Drops that burst at once: on the tops of cars, on those of trams and buses, and on roofs of shelters, stalls and low houses. */
const CARS=5200,BODIES=4200,ROOFS=5600,ALL=CARS+BODIES+ROOFS
/** Cars that have them, the metres around the eye with roofs, and metres to the last splash that can be told from the next. */
const MOST_CARS=26,ROUND=44,END=46
/** Half the length and half the width of what stands on wheels, the height of its roof, and that of its bonnet. */
const SHAPE:Readonly<Record<string,readonly [number,number,number,number]>>={car:[2.15,.8,1.46,.9],van:[2.6,.93,2.05,1.15],lorry:[4.6,1.15,3.1,2.3],bus:[5.9,1.2,3.05,3.05],artic:[8.6,1.2,3.05,3.05]}

/** What rain does on everything that is hard and level: each drop bursts into a crown a finger wide, and thousands of them stand as a pale fur
 * on roofs and bonnets. They lie over the picture like the rain, as none of them is there long enough for the pictures before to know it. */
export function createSplashes({u}:Pick<Sky,'u'>,over:Over,cover?:Cover,lamps?:Lamplight){
  let state=77123
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296),data=new Float32Array(ALL*4)
  for(let i=0;i<ALL;i++)data.set([rand(),rand(),rand(),i<CARS?i%MOST_CARS:i<CARS+BODIES?100+i%MOST_BODIES:-1],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-.12,0,1,-.12,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=ALL
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const cars=Array.from({length:MOST_CARS},()=>new T.Vector4(0,-999)),forms=Array.from({length:MOST_CARS},()=>new T.Vector4()),turns=Array.from({length:MOST_CARS},()=>new T.Vector4())
  const places=list(cars),shapes=list(forms),ways=list(turns),rooms=dryRooms(),floors=list(rooms.a),lengths=list(rooms.b),bodies=number(),tm=number(),pour=number(),night=number(),one=float(1)
  const at=varying(positionGeometry.xy),lot=varyingProperty('vec3','splashLot'),age=varyingProperty('float','splashAge'),shown=varyingProperty('float','splashShown'),ahead=varyingProperty('float','splashAhead')
  const light=varyingProperty('vec3','splashLight'),material=new NodeMaterial()
  Object.assign(material,{name:'Splashes',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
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
          p.assign(floorAt.xyz.add(vec3(along.x.mul(s).add(along.y.mul(d)),floorAt.w.add(way.y.mul(s).div(half)).sub(d.div(way.w.mul(half)).pow(6).mul(.16)),along.y.mul(s).sub(along.x.mul(d)))))
          most.assign(1)
        })
      }).ElseIf(kind.greaterThan(-.5),()=>{
        const body=places.element(kind.toInt() as unknown as Node<'int'>).toVar()
        If(body.y.greaterThan(-900),()=>{
          const form=shapes.element(kind.toInt() as unknown as Node<'int'>).toVar(),way=ways.element(kind.toInt() as unknown as Node<'int'>).toVar(),s=own.x.mul(2).sub(1).toVar(),d=own.y.mul(2).sub(1).toVar()
          // The roof lies over the seats, with a bonnet before it and a boot behind it.
          const roof=smoothstep(-.86,-.52,s).mul(smoothstep(.62,.2,s)),high=mix(form.w.add(select(s.lessThan(0),.12,0)),form.z,roof).sub(d.pow(6).mul(.12)).toVar()
          d.mulAssign(mix(1,.84,roof))
          p.assign(body.xyz.add(vec3(way.x.mul(s).mul(form.x).add(way.y.mul(d).mul(form.y)),high,way.y.mul(s).mul(form.x).sub(way.x.mul(d).mul(form.y)))))
          most.assign(body.w)
        })
      }).Else(()=>{
        if(cover){
          const flat=mod(own.xy.mul(ROUND).sub(cameraPosition.xz).add(ROUND/2),ROUND).sub(ROUND/2).add(cameraPosition.xz).toVar(),top=cover.top(flat).toVar(),rise=top.sub(cameraPosition.y)
          If(rise.greaterThan(-14).and(rise.lessThan(9)),()=>{
            p.assign(vec3(flat.x,top.add(.01),flat.y))
            most.assign(1)
          })
        }
      })
      const mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),z=mv.z.negate().toVar()
      If(most.greaterThan(0).and(z.greaterThan(.4)).and(z.lessThan(END)),()=>{
        if(cover)most.mulAssign(cover.open(p.add(vec3(0,.12,0))))
        // Large drops make tall crowns. One finer than a pixel keeps the size of it and gives up light.
        const heavy=own.z.mul(own.z).toVar(),size=heavy.mul(.036).add(.012).toVar(),least=z.mul(.0011).toVar(),grown=max(1,least.div(size)).toVar()
        const wide=size.mul(old.sqrt().mul(.8).add(.35)).mul(grown).toVar(),tall=size.mul(old.mul(old.oneMinus()).mul(4).mul(.9).add(.35)).mul(1.5).mul(grown)
        mv.xyz.addAssign(cameraViewMatrix.mul(vec4(0,positionGeometry.y.mul(tall),0,0)).xyz)
        mv.x.addAssign(positionGeometry.x.mul(wide))
        lot.assign(own)
        age.assign(old)
        ahead.assign(z.sub(.05))
        shown.assign(most.mul(old.oneMinus()).mul(smoothstep(END,END*.6,z)).div(grown.pow(.8)).mul(heavy.mul(.5).add(.5)))
        light.assign(mix(u.skyMid,u.horizon,.3).mul(1.02))
        if(lamps)If(night.greaterThan(.02),()=>{
          const lit=vec3(0).toVar(),sight=p.sub(cameraPosition).normalize().toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=delta.dot(delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(5)).mul(smoothstep(0,.98,delta.dot(sight).div(d.sqrt().max(.01))).mul(3).add(.7)).mul(select(glow.w.greaterThan(0),.05,1)))
          })
          light.addAssign(lit.mul(night).mul(2.4))
        })
        place.assign(cameraProjectionMatrix.mul(mv))
      })
    })
    return place
  })()
  material.fragmentNode=Fn(()=>{
    // A sheet with a torn rim, brightest at its two sides, and three beads that fly on.
    const x=at.x,y=at.y,rim=sin(x.mul(lot.x.mul(4).add(3)).add(lot.y.mul(40))).mul(.24).add(sin(x.mul(lot.z.mul(7).add(8)).add(lot.x.mul(40))).mul(.16)).add(.5).mul(age.mul(-.4).add(1)).toVar()
    const lean=abs(x).sub(y.mul(.32)).toVar(),wall=smoothstep(.72,.5,lean).mul(smoothstep(.1,-.08,y.sub(rim))).mul(smoothstep(-.12,.02,y)),sheet=x.mul(x).mul(.9).add(smoothstep(0,.6,y).mul(.35)).add(.3)
    const bead=(a:F,b:F,r:number)=>smoothstep(r,r*.3,length(vec2(x.sub(a),y.sub(b)).mul(vec2(1,.75))))
    const flown=age.mul(1.35).sub(age.mul(age).mul(.8)).add(.3).toVar(),beads=bead(lot.x.mul(.5).add(.3),flown,.13).add(bead(lot.y.mul(-.6).sub(.2),flown.mul(lot.z.mul(.4).add(.6)),.11)).add(bead(lot.z.sub(.5).mul(.7),flown.mul(.95),.09))
    const water=min(1,wall.mul(sheet).add(beads.mul(.9))).toVar(),v=water.mul(shown).mul(over.clear(ahead)).mul(.8).toVar()
    v.lessThan(.002).discard()
    return vec4(light.mul(v),v.mul(.7))
  })()
  const mesh=new T.Mesh(g,material),near:{car:StreetVehicle;d:number}[]=[]
  Object.assign(mesh,{name:'Splashes',frustumCulled:false,matrixAutoUpdate:false,visible:false})
  over.scene.add(mesh)
  return {
    mesh,
    /** `rain` runs from 0 to 1, and above that in a downpour. */
    update(time:number,rain:number,dark:number,eye:T.Vector3,vehicles:Iterable<T.Object3D>,street:Iterable<StreetVehicle>,cabin?:Cabin|null){
      mesh.visible=rain>.02
      if(!mesh.visible)return
      tm.value=time%4096
      pour.value=Math.min(1,.25+.6*rain)*Math.min(1,rain*4)
      night.value=dark
      bodies.value=rooms.collect(vehicles,eye,END,cabin)
      near.length=0
      for(const car of street){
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
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()}
  }
}

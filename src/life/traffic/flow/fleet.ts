import {spreadOut} from '../../../render/gpu/spread.js'
import {driverFigure} from '../../people/crowd.js'
import {smallCrowd} from '../../people/budget.js'
import {bones,gazing,UNIT} from '../../people/body/clay.js'
import {EYES,headPivot} from '../../people/body/head.js'
import {lookOf} from '../../people/body/look.js'
import {passengerLoad} from '../../../vehicles/saloon/layout.js'
import type {Lamp} from '../../../render/optics/lamps.js'
import type {Glide} from '../../people/glide.js'
import {modelled} from '../../../render/models.js'
import {glideInstances} from '../../people/kit.js'
import * as T from 'three'
import {turningWheels} from './turning.js'
import {bodyOf,colourOf,SCULPTS,sculptOf,sizesOf,carLights,carWheels,coachGlass,coachwork,coachworks,driverPlace,separateDriver,type Lamps,type Wheels} from '../../../vehicles/cars/coachwork.js'
import * as round from '../../../vehicles/cars/heavy.js'
import {contactShade} from '../../../render/dress.js'
import {headlit} from '../../../render/overcast.js'
import {driverReach,initialLevel} from '../../../render/levels.js'
import {Hull,chassis,grey,lightCar,rubber,white,type P} from '../../../vehicles/cars/hull.js'
import {register} from '../../../vehicles/cars/plates.js'
import {paintwork,roofSnow,windscreen} from '../../../vehicles/cars/paintwork.js'
import {enamel,pane as sculptedPane,snowCap} from '../../../vehicles/cars/enamel.js'
import {FINEST,LINGER,rearEdge,roofLoad,sculpted} from '../../../vehicles/cars/sculpted.js'
import {seed} from '../../people/kit.js'
import {tint} from '../../people/vehicles.js'
import {DIPS} from '../../../render/gpu/beam.js'
import {createPairs} from './pairs.js'
import {PIN} from '../hitch.js'
import type {FlowCar,Make} from './index.js'
import {CLOSE,blinker,rolling,type Rolling} from './rolling.js'
import type {Underfoot} from './underfoot.js'

/** How strong both dipped lamps of a car are together on High and Ultra, and how many metres from the eye the last of their light lies. */
const DIPPED=120,SEEN=130
// Windows of the light shapes look as the see-through ones do from far away, so that nobody sees one change into the other.
const glass=0x5d717c
function van(near:boolean){
  const h=new Hull(),w=1.01
  h.side([[-2.62,.25,.93],[-2.67,.69,w-.01],[2.67,.69,w-.01],[2.62,.25,.95]],rubber)
  h.side([[-2.65,.69,w-.02],[-2.52,1.04,w-.02],[-2.1,1.15,w-.03],[2.64,1.15,w-.03],[2.66,.69,w-.02]],white)
  h.side([[-2.12,1.14,w-.06],[-1.5,2.08,.84],[2.5,2.1,.86],[2.62,1.14,w-.06]],white,[glass])
  if(!near)return h.geometry()
  for(const s of [-1,1]){
    const f:P[]=[[-1.95,1.18,.955],[-1.42,1.86,.9],[-.62,1.86,.9],[-.62,1.18,.955]]
    h.face((s>0?f:f.reverse()).map(([z,y,x])=>[s*(x+.02),y,z] as const),glass)
  }
  for(const z of [-1.65,1.6])h.wheel(z,w+.005,.35)
  h.box(-2.69,-2.55,.35,.55,.6,rubber)
  return h.geometry()
}
function cab(h:Hull,z:number,w:number,roof:number){
  h.side([[z+.04,.45,w-.03],[z,1.5,w-.02],[z+.12,roof-.35,w-.08],[z+.5,roof,w-.14],[z+2.05,roof,w-.1],[z+2.05,.45,w-.03]],white,[white,glass])
  for(const s of [-1,1]){
    const f:P[]=[[z+.22,1.55,w],[z+.3,roof-.6,w-.04],[z+1.2,roof-.6,w-.04],[z+1.2,1.55,w]]
    h.face((s>0?f:f.reverse()).map(([q,y,x])=>[s*(x+.012),y,q] as const),glass)
  }
}
// Corner rails, a band along the side and the seam of the rear doors.
function boxTrim(h:Hull,z0:number,z1:number,y0:number,y1:number,w:number){
  for(const s of [-1,1]){
    const f=(a:number,b:number,c:number,d:number,color:number)=>{
      const q:P[]=[[s*(w+.012),a,c],[s*(w+.012),b,c],[s*(w+.012),b,d],[s*(w+.012),a,d]]
      h.face(s>0?q:q.reverse(),color)
    }
    f(y0,y0+.12,z0,z1,grey);f(y1-.12,y1,z0,z1,grey)
    f(y0+.75,y0+1.3,z0+.5,z1-.5,0xdfe2e2)
  }
  const back=(x0:number,x1:number,a:number,b:number,color:number)=>h.face([[x0,a,z1+.012],[x1,a,z1+.012],[x1,b,z1+.012],[x0,b,z1+.012]],color)
  back(-w,w,y1-.14,y1,grey);back(-w,-w+.12,y0,y1,grey);back(w-.12,w,y0,y1,grey);back(-.03,.03,y0,y1,chassis)
  back(-w,w,y0-.35,y0-.2,0xb7322a)
}
function lorry(near:boolean){
  const h=new Hull(),w=1.24
  cab(h,-4.7,w,2.95)
  h.box(-2.5,4.68,1.05,3.55,1.27,white)
  h.box(-4.6,4.6,.45,1.04,.95,chassis)
  if(near){boxTrim(h,-2.5,4.68,1.05,3.55,1.27);for(const z of [-3.4,2.1,3.35])h.wheel(z,w,.5)}
  return h.geometry()
}
function artic(near:boolean){
  const h=new Hull(),w=1.25
  h.box(-5.35,8.18,1.1,3.95,1.275,white)
  h.box(2.8,8,.5,1.08,1,chassis)
  if(near){boxTrim(h,-5.35,8.18,1.1,3.95,1.275);for(const z of [3.9,5.2,6.5])h.wheel(z,w,.5)}
  return h.geometry()
}
// The tractor turns about the pin of the trailer, so that lies at its middle.
function tractor(near:boolean){
  const h=new Hull(),w=1.25,o=PIN
  cab(h,o-8.2,w,3.35)
  h.box(o-8.1,1.2,.45,1.08,1,chassis)
  if(near){for(const z of [o-6.9,o-4])h.wheel(z,w,.5)}
  return h.geometry()
}
function bus(near:boolean){
  const h=new Hull(),w=1.26
  h.side([[-5.95,.3,w-.04],[-6,1.12,w],[-5.9,2.44,w-.03],[-5.88,2.78,w-.04],[-5.7,3,w-.1],[5.75,3,w-.1],[5.9,2.44,w-.03],[5.96,1.12,w],[5.95,.3,w-.04]],white,
    [white,glass,rubber,white,white,white,glass])
  for(const s of [-1,1]){
    const f:P[]=[[-5.8,1.1,w],[-5.75,2.6,w-.03],[5.6,2.6,w-.03],[5.6,1.1,w]]
    h.face((s>0?f:f.reverse()).map(([q,y,x])=>[s*(x+.012),y,q] as const),glass)
  }
  if(near){
    // What shows of the round body from far away: the destination, the doors on the right, the light band, the bumper and the grille.
    h.face([[.7,2.57,-5.93],[-.7,2.57,-5.93],[-.7,2.67,-5.93],[.7,2.67,-5.93]],0xa8782a)
    for(const z of [-5,-.3,4.35])h.face([[w+.06,.34,z+.63],[w+.06,.34,z-.63],[w+.045,2.46,z-.63],[w+.045,2.46,z+.63]],rubber)
    for(const s of [-1,1]){
      const f:P[]=[[-5.4,.885,w],[-5.4,.975,w],[5.4,.975,w],[5.4,.885,w]]
      h.face((s>0?f:f.reverse()).map(([q,y,x])=>[s*(x+.012),y,q] as const),0xe4edf0)
    }
    h.face([[.75,.37,-6],[-.75,.37,-6],[-.75,.5,-6],[.75,.5,-6]],rubber)
    h.face([[-.81,.59,6],[.81,.59,6],[.81,1.05,6],[-.81,1.05,6]],rubber)
    for(const z of [-3.28,2.95])h.wheel(z,w+.005,.51)
    h.box(-2.5,3.6,2.99,3.2,.85,0xd9dddd)
  }
  return h.geometry()
}
const liveries=[0xf1f1ee,0xe9e7e0,0xd8dadb,0xf3f3f1,0x3d5f8c,0xd98a45,0x55786a,0xa1493f,0xc9ced1,0x5a6067]

export type FleetCar=Pick<FlowCar,'id'|'x'|'y'|'z'|'yaw'|'speed'> & {type?:string;pitch?:number;bend?:number;braking?:boolean;signal?:number;d:number;tilt?:number;lean?:number;bob?:number;look?:Look}
/** The body, the paint and the chance of a car that keeps the looks it had in its bay. Nobody sits in one that is `off`. */
export interface Look {shape:number;paint:number;h:number;off?:boolean}
/** What `signal` says when the lamps of both sides flash. */
export const HAZARD=2
// The order of the shapes below. Cars come first.
const CARS=coachworks.length,VAN=CARS,LORRY=CARS+1,TRAILER=CARS+2,BUS=CARS+3,TRACTOR=CARS+4
const shapes:Readonly<Record<Exclude<Make,'car'>,number>>={van:VAN,lorry:LORRY,artic:TRAILER,bus:BUS}
const pulled=round.tractorWheels(PIN)
const axles:readonly Wheels[]=[...coachworks.map(carWheels),round.VAN,round.LORRY,round.TRAILER,round.BUS,pulled]
const lights=[...coachworks.map(carLights),round.lamps.van,round.lamps.lorry,round.lamps.artic,round.lamps.bus]
/** Where the plain bodies have their third brake lamp. */
const topLamps=coachworks.map(({roof,back})=>[roof-.05,back+.1] as const)
const gloomy:readonly round.Shade[]=[...coachworks.map(({w,l}):round.Shade=>[w+.06,-l,l]),round.shades.van,round.shades.lorry,round.shades.artic,round.shades.bus,round.tractorShade(PIN)]
/** The same for the sculpted bodies, which stand on larger wheels. */
const stands:readonly Wheels[]=Array.from({length:SCULPTS},(_,i)=>carWheels(sizesOf(i)))
const span=({axles}:Wheels)=>axles[axles.length-1]-axles[0]

/** The sculpted body without an engine. */
const ELECTRIC=7
/** Three writes the number of places of a crowd into its shader. All crowds of a material have the same number, or a body
 * would wait for a shader of its own while its wheels are drawn. */
const PLACES=32
/** Lamps of a sculpted car shine in its own bowls up to here. Beyond, their glare is larger than their glass. */
const BOWLS=30
/** One car in so many carries snow on its roof in winter. */
const LOADED=8
/** This much further away than the round bodies start, their parts are made ready. */
const AHEAD=1.5

/** One rigid head about the eyes. Retain the iris, lids, brows, glasses
 * and hair, leaving the jacket and hands to the car's own mesh. */
function motorist(id:number){
  const look=lookOf(id,'summer',{driving:true,proportions:true})
  const form=driverFigure(look)
  if(!form)return
  const {skin,position,normal,color,index,vertices}=form
  const remap=new Int16Array(vertices).fill(-1),p:number[]=[],n:number[]=[],c:number[]=[],uv:number[]=[],tri:number[]=[]
  for(let i=0;i<vertices;i++){
    const j=i*4,bone=skin[j]
    if(bone!==bones.head&&bone!==bones.neck&&bone!==gazing.eyes&&bone!==gazing.lids)continue
    remap[i]=p.length/3
    for(let k=0;k<3;k++){
      const v=(position[j+k]/UNIT-headPivot[k])/look.head
      p.push(k===1?v-EYES:v)
      n.push(normal[j+k]/127)
      c.push((color[j+k]/255)**2)
    }
    uv.push(-2,0)
  }
  for(let i=0;i<index.length;i+=3){
    const a=remap[index[i]],b=remap[index[i+1]],c=remap[index[i+2]]
    if(a>=0&&b>=0&&c>=0)tri.push(a,b,c)
  }
  const g=new T.BufferGeometry()
  for(const [name,data] of [['position',p],['normal',n],['color',c]] as const)g.setAttribute(name,new T.Float32BufferAttribute(data,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri)
  return g
}

/** `able` says whether all of these can be drawn in this picture. A car that lacks a part keeps its light shape, and one
 * that lacks that too is not there yet. */
export function createFleet(glide?:Glide,able:(parts:readonly T.Mesh[])=>boolean=()=>true,street?:Underfoot){
  const group=new T.Group()
  group.name='Regional traffic'
  const paint=paintwork()
  const glow=new T.MeshBasicMaterial({toneMapped:false,side:T.DoubleSide})
  const ink=new T.Color(),plain=new T.Color(0xffffff),smoke=new T.Color(0x577483),amber=new T.Color(),red=new T.Color(0xff301e)
  const carPane=windscreen(.72),pane=windscreen(.6,false),busPane=windscreen(.88,false),panes=new Set<T.Material>([carPane,pane,busPane])
  function crowd(geometry:T.BufferGeometry,material:T.Material,name:string,shade=false,places=PLACES,lamps=false){
    const meshes:T.InstancedMesh[]=[],owners:number[][]=[]
    let count=0
    function more(){
      let own=geometry
      if(lamps){
        // The lists of the shape are shared by all. Only the state of the lamps belongs to these cars.
        own=new T.BufferGeometry().setIndex(geometry.index)
        for(const [name,list] of Object.entries(geometry.attributes))own.setAttribute(name,list)
        own.setAttribute('lit',new T.InstancedBufferAttribute(new Float32Array(places*4),4).setUsage(T.DynamicDrawUsage))
      }
      const m=new T.InstancedMesh(own,material,places)
      m.name=name;m.count=0;m.frustumCulled=false;m.matrixAutoUpdate=false;m.castShadow=shade
      // Before the panes in front of it.
      if(name==='far side')m.renderOrder=-1
      m.receiveShadow=material===paint||!initialLevel.compact&&panes.has(material)
      spreadOut(m,1)
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(places*3),3).setUsage(T.DynamicDrawUsage)
      group.add(m)
      meshes.push(m)
      owners.push([])
      return m
    }
    more()
    return {
      /** All of them are drawn alike, so one speaks for the others. */
      first:meshes[0],
      reset(){count=0;for(const m of meshes)m.count=0},
      // Yaw, pitch and lean, written straight into the instance buffer.
      add(x:number,y:number,z:number,yaw:number,pitch:number,sx:number,sy:number,color:T.Color,sz=1,lean=0,offset?:T.Matrix4,lit?:readonly number[]){
        const k=Math.floor(count++/places),mesh=meshes[k]??more(),own=mesh.count
        owners[k][mesh.count]=glide?.slot??-1
        const m=mesh.instanceMatrix.array,o=mesh.count*16,s=Math.sin(yaw),c=Math.cos(yaw),p=Math.sin(pitch),q=Math.cos(pitch),a=Math.sin(lean),b=Math.cos(lean)
        m[o]=(c*b+s*p*a)*sx;m[o+1]=q*a*sx;m[o+2]=(c*p*a-s*b)*sx;m[o+3]=0
        m[o+4]=(s*p*b-c*a)*sy;m[o+5]=q*b*sy;m[o+6]=(c*p*b+s*a)*sy;m[o+7]=0
        m[o+8]=s*q*sz;m[o+9]=-p*sz;m[o+10]=c*q*sz;m[o+11]=0
        m[o+12]=x;m[o+13]=y;m[o+14]=z;m[o+15]=1
        if(offset)driver!.at.fromArray(m,o).multiply(offset).toArray(m,o)
        if(lit)mesh.geometry.attributes.lit.array.set(lit,mesh.count*4)
        color.toArray(mesh.instanceColor!.array,mesh.count++*3)
        return {mesh,own}
      },
      flush(){
        for(let i=0;i<meshes.length;i++){
          const mesh=meshes[i]
          mesh.visible=mesh.count>0
          if(mesh.visible){
            const im=mesh.instanceMatrix,ic=mesh.instanceColor!
            im.clearUpdateRanges()
            im.addUpdateRange(0,mesh.count*im.itemSize)
            im.needsUpdate=true
            ic.clearUpdateRanges()
            ic.addUpdateRange(0,mesh.count*ic.itemSize)
            ic.needsUpdate=true
            if(lamps){
              const lit=mesh.geometry.attributes.lit as T.InstancedBufferAttribute
              lit.clearUpdateRanges()
              lit.addUpdateRange(0,mesh.count*4)
              lit.needsUpdate=true
            }
          }
        }
      },
      step(){if(glide)meshes.forEach((mesh,k)=>glideInstances(mesh,owners[k],glide))},
      dispose(){for(const mesh of meshes)mesh.dispose();geometry.dispose()},
    }
  }
  const builds:[string,(near:boolean)=>T.BufferGeometry][]=[
    ...coachworks.map((s,i):[string,(near:boolean)=>T.BufferGeometry]=>['car '+i,near=>lightCar(s,near,undefined,false)]),
    ['van',van],['lorry',lorry],['artic',artic],['bus',bus],['tractor',tractor]]
  const models=builds.map(([name,build])=>[crowd(build(true),paint,name),crowd(build(false),paint,name+' far')] as const)
  const light=crowd(new T.PlaneGeometry(.3,.17),glow,'lamps',false,512)
  // The few that drive past close by have round bodies.
  const fine=[...coachworks.map((s,i)=>crowd(coachwork(s,true),paint,'car '+i+' close',true)),
    ...([[round.van,'van'],[round.lorry,'lorry'],[round.trailer,'trailer'],[round.bus,'bus'],[()=>round.tractor(PIN),'tractor']] as const)
      .map(([build,name])=>crowd(build(),paint,name+' close',true))]
  // By shape, as above. A trailer has no windows.
  const windows=new Map(([...coachworks.map((s,i):[number,()=>T.BufferGeometry]=>[i,()=>coachGlass(s)]),
    [VAN,round.vanGlass],[LORRY,round.lorryGlass],[BUS,round.busGlass],[TRACTOR,()=>round.tractorGlass(PIN)]] satisfies [number,()=>T.BufferGeometry][])
    .map(([shape,build])=>[shape,crowd(build(),shape<CARS?carPane:shape===BUS?busPane:pane,'windows')]))

  const turning=initialLevel.passes===3?turningWheels(group):undefined
  const rims=[false,true].map(steel=>crowd(round.wheel(steel?round.LORRY.r:round.VAN.r,steel),paint,(steel?'steel':'alloy')+' wheels',true))
  // Lacquer would mirror the sky and the street lamps here, so the dark road under a body is plain.
  const gloom=contactShade(1.32)
  // On Ultra optics/bodies.ts knows what a car hides from the road.
  const boxed=initialLevel.passes===3
  const patch=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  patch.setAttribute('color',new T.Float32BufferAttribute([0,0,.85,1,0,.85,0,1,.85,1,1,.85],3))
  // Further away the open space under a body is all in the dark.
  const dark=new T.MeshBasicMaterial({color:0x0b0c0e}),[under,underFar]=([[gloom,'dark road'],[dark,'dark road far']] as const)
    .map(([material,name])=>crowd(material===gloom?patch:new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),material,name))
  function shade([w,from,to]:round.Shade,at:{x:number;y:number;z:number},yaw:number,pitch:number,close:boolean){
    const l=(from+to)/2,h=close?.03:.05,width=close?2*w+1.42:2*w-.12
    ;(close?under:underFar).add(at.x+Math.sin(yaw)*l,at.y+h-Math.sin(pitch)*l,at.z+Math.cos(yaw)*l,yaw,pitch,width,1,plain,to-from+(close?1.38:0))
  }
  // A bus has its own light inside: hardly to be seen by day, and warm at night.
  const inside=new T.MeshBasicMaterial({vertexColors:true}),warmth=new T.Color()
  const saloon=crowd(round.saloon(),inside,'saloon'),panels=crowd(round.litWindows(),inside,'lit windows')
  const riders=[3,7,13].map(n=>crowd(round.riders(n,id=>lookOf(id,'autumn')),inside,'riders'))
  // At night the far side of the saloon hides the dark street behind it.
  const mist=new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,transparent:true,opacity:0,depthWrite:false}),backdrop=crowd(round.litWindows(),mist,'far side')
  const all:Pick<ReturnType<typeof crowd>,'reset'|'flush'|'step'|'dispose'>[]=[...models.flat(),...fine,...rims,...windows.values(),under,underFar,saloon,...riders,panels,backdrop,light],near=rolling(street)
  // Prepare only the faces and car shapes that actually come within
  // reach. Until both parts can draw, keep the complete simpler car.
  const reachHead=driverReach()
  const driver=reachHead?{
    faces:new Map<number,ReturnType<typeof crowd>>(),cabs:new Map<number,ReturnType<typeof crowd>>(),
    at:new T.Matrix4(),local:new T.Matrix4(),angle:new T.Euler(),size:new T.Vector3(),
  }:undefined
  const driverIds=[108,144,184,291] as const
  const driverPair:[T.Mesh,T.Mesh]=[fine[0].first,fine[0].first]
  function driven(shape:number,h:number,a:FleetCar,up:number,tilt:number,lean:number,place?:ReturnType<typeof driverPlace>){
    // A sculpted car brings its own driver and only needs the face.
    const headOnly=!!place
    if(!driver||smallCrowd())return false
    const {faces,cabs,angle,local,size}=driver,id=driverIds[h%4]
    let face=faces.get(id),car=cabs.get(shape)
    if(!face){
      const geometry=motorist(id)
      if(!geometry)return false
      face=crowd(geometry,paint,'driver '+id)
      faces.set(id,face);all.push(face)
    }
    if(!car&&!headOnly){
      car=crowd(separateDriver(fine[shape].first.geometry),paint,'car '+shape+' close cabin',true)
      cabs.set(shape,car);all.push(car)
    }
    driverPair[0]=headOnly?face.first:car!.first;driverPair[1]=face.first
    if(!able(driverPair))return false
    const {x,y,z,h:height}=driverPlace(coachworks[shape])
    // Glance beside the lane, with a different rhythm in each car.
    const phase=h%53
    angle.set(.024*Math.sin(1.73*now+phase),.09*Math.sin(1.29*now+phase),0,'YXZ')
    local.makeRotationFromEuler(angle).scale(size.set(1,height/.143,1)).setPosition(x,y,z)
    if(!headOnly)car?.add(a.x,up,a.z,a.yaw,tilt,1,1,ink,1,lean)
    face.add(a.x,up,a.z,a.yaw,tilt,1,1,plain,1,lean,local)
    return true
  }
  const windowByShape:(ReturnType<typeof crowd>|undefined)[]=Array.from({length:TRACTOR+1},(_,s)=>windows.get(s))
  const roundParts:T.Mesh[][]=Array.from({length:TRACTOR+1},(_,s)=>{
    const list:T.Mesh[]=[fine[s].first]
    const w=windowByShape[s]
    if(w)list.push(w.first)
    list.push(rims[+axles[s].steel].first)
    if(s===BUS)list.push(saloon.first)
    return list
  })
  const lightParts:[T.Mesh[],T.Mesh[]][]=models.map(([nearModel,farModel])=>[[nearModel.first],[farModel.first]])
  /** Whether all of a round body can be drawn, or a light one. Asked once for each shape in a picture. */
  const answers=new Int8Array((TRACTOR+1)*3).fill(-1)
  function whole(shape:number,level?:0|1){
    const idx=shape*3+(level===undefined?2:level)
    let answer=answers[idx]
    if(answer<0)answers[idx]=answer=able(level===undefined?roundParts[shape]:lightParts[shape][level])?1:0
    return answer===1
  }
  function wholeAll(shape:number,artic:boolean,level?:0|1){
    const first=whole(shape,level)
    return artic?whole(TRACTOR,level)&&first:first
  }
  type Crowd=ReturnType<typeof crowd>
  const fresh=new Map<number,{body:Crowd;glass:Crowd;wheel:Crowd;head?:Crowd;meshes:T.Mesh[]}>(),sculptAnswers=new Map<number,boolean>()
  /** The sculpted body of a car, if all of it can be drawn. Its crowds are made when the first of them comes near. */
  function sculpt(shape:number,h:number,close:NonNullable<ReturnType<typeof near.advance>>,d:number){
    const own=sculptOf(shape,h),made=sculpted(own)
    if(!made)return
    close.finest=d<(FINEST*(close.finest?LINGER:1))**2
    for(const level of close.finest?[0,1]:[1]){
      const key=own*2+level,name='car '+own+(level?' street':' near')
      if(!fresh.has(key)){
        const parts={body:crowd(made.driven[level],enamel('driving'),name,true,PLACES,true),glass:crowd(made.glass[level],sculptedPane(),name+' glass'),
          wheel:crowd(made.wheel[level],enamel('part'),name+' wheels',true),...level?{}:{head:crowd(made.head,enamel('part'),name+' head')}}
        const crowds=Object.values(parts)
        fresh.set(key,{...parts,meshes:crowds.map(part=>part.first)})
        all.push(...crowds)
      }
      const parts=fresh.get(key)!
      let answer=sculptAnswers.get(key)
      if(answer===undefined)sculptAnswers.set(key,answer=able(parts.meshes))
      if(answer)return parts
    }
  }
  const loads=new Map<number,Crowd>()
  /** Now and then somebody has only scraped the glass and drives off with the night's snow on the roof. */
  function loaded(own:number,a:FleetCar,y:number,tilt:number,lean:number){
    let load=loads.get(own)
    if(!load){
      const shape=roofLoad(own)
      if(!shape)return
      loads.set(own,load=crowd(shape,snowCap(),'car '+own+' roof snow',true))
      all.push(load)
    }
    if(able([load.first]))load.add(a.x,y,a.z,a.yaw,tilt,1,1,ink,1,lean)
  }
  /** The wheels of a body that stands at a place, after so many metres. The first two steer. */
  function roll({axles,x,r,steel}:Wheels,at:{x:number;y:number;z:number},yaw:number,pitch:number,metres:number,steer:number,own?:Crowd,id=-1){
    const s=Math.sin(yaw),c=Math.cos(yaw),p=Math.sin(pitch),q=Math.cos(pitch)
    // A sculpted wheel already has the size of its car.
    const size=own?1:r/(steel?round.LORRY:round.VAN).r,rim=own??rims[+steel],first=axles[0]
    for(let i=0;i<axles.length;i++){
      const z=axles[i],along=p*r+q*z,turn=z===first?steer:0,by=at.y+q*r-p*z
      const left=rim.add(at.x-c*x+s*along,by,at.z+s*x+c*along,yaw+Math.PI+turn,metres/r-pitch,size,size,plain,size)
      const right=rim.add(at.x+c*x+s*along,by,at.z-s*x+c*along,yaw+turn,pitch-metres/r,size,size,plain,size)
      if(turning&&id>=0){
        turning.note(id*32+i*2,left.mesh,left.own)
        turning.note(id*32+i*2+1,right.mesh,right.own)
      }
    }
  }
  // By day only the line of daylight at the top of a headlamp is lit. The rest is glass with a bowl behind it.
  let slim=1
  function putLamp(x:number,y:number,z:number,yaw:number,pitch:number,dir:number,lean:number,s:number,c:number,turn:number,
    side:number,w:number,l:number,h:number,sx:number,sy:number,color:T.Color){
    light.add(x-s*l*dir+c*(w*side-lean*h),y+h+Math.sin(pitch)*l*dir+lean*w*side,z-c*l*dir-s*(w*side-lean*h),yaw-side*dir*turn,0,sx,sy,color)
  }
  /** Lamps at one end of a round body. They look a little to the side. */
  function lamp([h,w,l,turn,wide,high]:Lamps,x:number,y:number,z:number,yaw:number,pitch:number,dir:number,glare:number,signal:number,blur=-1,lean=0){
    // On a light shape they lie flat on its ends, and grow to one patch each.
    if(blur>=0){turn=0;l+=.06;wide+=(1-wide)*blur;high+=(1-high)*blur}
    const s=Math.sin(yaw),c=Math.cos(yaw),sx=wide*glare,sy=high*glare*(dir>0?slim:1)
    for(let side=-1;side<=1;side+=2){
      putLamp(x,y,z,yaw,pitch,dir,lean,s,c,turn,side,w,l,h,sx,sy,ink)
      if(side!==signal&&signal!==HAZARD)continue
      // The indicator is the outer end of a wide lamp, and the foot of a tall one. None is under 5 cm high, or the day would hide it.
      const out=wide>.6?.3*wide*.36:0
      putLamp(x,y,z,yaw,pitch,dir,lean,s,c,turn,side,
        w+out*Math.cos(turn)+.02*Math.sin(turn),l-out*Math.sin(turn)+.02*Math.cos(turn),
        out?h:h-.17*high*.3,out?wide*.4:wide*1.1,out?Math.max(high*1.2,.5):Math.max(high*.36,.3),amber)
    }
  }
  /** The third brake light of a car, over its rear window. */
  function third(a:{x:number;z:number;yaw:number},y:number,[up,back]:readonly [number,number],pitch:number,size:number){
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    light.add(a.x+s*back,y+up-Math.sin(pitch)*back,a.z+c*back,a.yaw,0,1.3*size,.16*size,ink)
  }
  function drawBody(shape:number,h:number,a:FleetCar,x:number,y:number,z:number,yaw:number,tilt:number,lean:number,close:boolean,level:0|1){
    const separate=close&&driver&&!a.look?.off&&shape<CARS&&a.d<=reachHead*reachHead&&driven(shape,h,a,y,tilt,lean)
    if(!separate)(close?fine[shape]:models[shape][level]).add(x,y,z,yaw,tilt,1,1,ink,1,lean)
    if(close)windowByShape[shape]?.add(x,y,z,yaw,tilt,1,1,smoke,1,lean)
  }
  const rollInput:Rolling={id:0,x:0,z:0,yaw:0,speed:0,d:0},pinPos={x:0,y:0,z:0},lenses=[0,0,0,0]
  const pools:Lamp[]=[],pairs=initialLevel.passes>1&&!initialLevel.compact?createPairs():undefined
  let count=0,now=0,reach=CLOSE
  return {
    group,pools,
    get count(){return count},
    /** `within` is how many metres away the round bodies start. */
    reset(time=0,within=CLOSE){for(let i=0;i<all.length;i++)all[i].reset();turning?.reset();answers.fill(-1);sculptAnswers.clear();pools.length=0;count=0;pairs?.begin(time);now=time;reach=within},
    add(car:FleetCar,eye:{x:number;y:number;z:number},dark:number){
      const off=car.look?.off??false,night=off?0:dark
      const a=glide?.place('car',car)??car
      const type:Make=a.type==='van'||a.type==='lorry'||a.type==='artic'||a.type==='bus'?a.type:'car',h=car.look?.h??seed(a.id+311),pitch=a.pitch??0
      const artic=type==='artic',shape=type==='car'?car.look?.shape??bodyOf(h>>>9):shapes[type],bend=a.bend??0,wheels=artic?pulled:axles[shape]
      ink.set(type==='car'?car.look?.paint??colourOf(h):type==='lorry'||artic?liveries[h%liveries.length]:tint(h,type))
      register(ink,h,(type==='car'&&modelled()?stands[sculptOf(shape,h)]:axles[shape]).axles)
      const level:0|1=a.d<150*150?0:1
      const ready=a.d<(reach*AHEAD)**2&&wholeAll(shape,artic)
      rollInput.id=a.id;rollInput.x=car.x;rollInput.z=car.z;rollInput.yaw=car.yaw+bend;rollInput.speed=car.speed;rollInput.d=a.d;rollInput.braking=car.braking
      // Half the cars and most of what is heavy still have bulbs. An electric car has none.
      const bulb=(h>>>13&3)<(type==='car'?2:3)&&sculptOf(shape,h)!==ELECTRIC
      const state=near.advance(rollInput,span(wheels),now,reach,type,bulb)
      const close=ready?state:undefined
      if(!close&&!wholeAll(shape,artic,level))return
      // The body swings on its springs. The wheels and the shade stay on the road, and a trailer only leans.
      const lean=close?.lean??0,dive=close?.dive??0,tilt=pitch+(artic?0:dive),bob=close?.bob??0,y=a.y+bob
      // The pictures before are looked up where the body really was.
      car.tilt=tilt
      car.lean=lean
      car.bob=bob
      const shone=headlit(night),litLens=T.MathUtils.smoothstep(shone,.04,.45)
      const amberAt=a.signal?blinker(now*1.5+(h&15)/16,bulb):0,signal=amberAt>.02?a.signal!:0,stop=state?.stop??(a.braking?1:0)
      amber.setHex(0xff9a1c).multiplyScalar(3*amberAt)
      const best=close&&type==='car'?sculpt(shape,h,close,a.d):undefined
      if(best){
        lenses[0]=lenses[1]=litLens;lenses[2]=stop;lenses[3]=a.signal===HAZARD?HAZARD+amberAt:signal*amberAt
        best.body.add(a.x,y,a.z,a.yaw,tilt,1,1,ink,1,lean,undefined,lenses)
        best.glass.add(a.x,y,a.z,a.yaw,tilt,1,1,ink,1,lean)
        if(best.head&&!off&&!(driver&&a.d<=reachHead*reachHead&&driven(shape,h,a,y,tilt,lean,sculpted(sculptOf(shape,h))?.face)))best.head.add(a.x,y,a.z,a.yaw,tilt,1,1,plain,1,lean)
        if(roofSnow.value>.5&&!car.look&&(h>>>16)%LOADED===0)loaded(sculptOf(shape,h),a,y,tilt,lean)
      }else drawBody(shape,h,a,a.x,y,a.z,a.yaw,tilt,lean,!!close,level)
      if(close){
        roll(best?stands[sculptOf(shape,h)]:axles[shape],a,a.yaw,pitch,close.metres,artic?0:close.steer,best?.wheel,a.id)
      }
      if(!level&&!(boxed&&close))shade(gloomy[shape],a,a.yaw,pitch,!!close)
      if(type==='bus'){
        const lit=T.MathUtils.smoothstep(night,.12,.4)
        if(close){
          warmth.setRGB(.61+1.5*lit,.62+1.25*lit,.64+.9*lit)
          saloon.add(a.x,y,a.z,a.yaw,tilt,1,1,warmth,1,lean)
          riders[passengerLoad(now)].add(a.x,y,a.z,a.yaw,tilt,1,1,warmth,1,lean)
          mist.opacity=.8*lit
          if(lit)backdrop.add(a.x,y,a.z,a.yaw,tilt,.93,1,warmth.setScalar(.62),1,lean)
        }else if(lit>.5)panels.add(a.x,a.y,a.z,a.yaw,pitch,1,1,warmth.setScalar(.24*lit))
      }
      count++
      // Only the end turned to the viewer has lamps worth drawing.
      const s0=Math.sin(a.yaw),c0=Math.cos(a.yaw)
      let s=s0,c=c0,x=a.x,z=a.z
      const front=(eye.x-x)*-s+(eye.z-z)*-c>0
      if(artic){
        const px=a.x-s*PIN,pz=a.z-c*PIN
        pinPos.x=px;pinPos.y=a.y+Math.sin(pitch)*PIN;pinPos.z=pz
        drawBody(TRACTOR,h,a,px,pinPos.y+bob,pz,a.yaw+bend,tilt+dive,lean,!!close,level)
        if(close){
          roll(pulled,pinPos,a.yaw+bend,pitch,close.metres,close.steer)
        }
        if(!level&&!(boxed&&close))shade(gloomy[TRACTOR],pinPos,a.yaw+bend,pitch,!!close)
        // The headlights turn with the tractor, the tail lights stay on the trailer.
        if(front||close){
          s=Math.sin(a.yaw+bend);c=Math.cos(a.yaw+bend)
          x=px+s*PIN;z=pz+c*PIN
        }
      }
      // Use the lamp positions of the drawn body, including a turning
      // tractor. A pair of dipped beams merges on the road ahead.
      if(night>.04&&a.d<(pairs?SEEN:58)**2){
        const {front:[h,width,length],back:[red,tail,rear]}=lights[shape]
        const far=Math.sqrt(a.d),power=night*(1-T.MathUtils.smoothstep(a.d,35**2,58**2))
        const f=a.yaw+bend,rise=Math.sin(pitch)
        const u=Math.sin(f),v=Math.cos(f)
        const nose=artic?length-PIN:length
        const base=artic?PIN:0
        const fx=a.x-s0*base-u*nose,fz=a.z-c0*base-v*nose
        const heading=Math.atan2(-u,-v),fy=a.y+h+rise*length,fp=power*5
        if(pairs){
          const two=pairs.of(a.id,a.d),all=night*DIPPED*(1-T.MathUtils.smoothstep(far,SEEN*.6,SEEN))
          if(two>0)for(const side of [-width,width])pools.push([fx+v*side,fy,fz-u*side,DIPS,all*two/2,.92,.95,1,heading,undefined,rise])
          if(two<1)pools.push([fx,fy,fz,DIPS,all*(1-two),.92,.95,1,heading,undefined,rise])
        }else{
          pools.push([fx-v*width,fy,fz+u*width,29,fp,.92,.95,1,heading])
          pools.push([fx+v*width,fy,fz-u*width,29,fp,.92,.95,1,heading])
        }
        // The body hides the rear lenses and their reflections from the front.
        const seen=T.MathUtils.smoothstep((eye.x-a.x)*s0+(eye.z-a.z)*c0,-rear,rear)
        if(seen>0&&power>0){
          const rx=a.x+s0*rear,ry=a.y+red-rise*rear,rz=a.z+c0*rear
          const rr=4+2*stop,rp=power*seen*((pairs?.5:.26)+(pairs?.7:.94)*stop)
          pools.push([rx-c0*tail,ry,rz+s0*tail,rr,rp,1,.039,.012])
          pools.push([rx+c0*tail,ry,rz-s0*tail,rr,rp,1,.039,.012])
        }
      }
      // A lens occupies a fraction of a pixel. Give it enough radiance
      // to survive the resolve before the film pass spreads its glow.
      const dull=shone<=.04&&stop<.02,asleep=Math.max(.04,1-dark)
      slim=.3+.7*litLens
      if(best&&a.d<BOWLS*BOWLS){
        ink.set(0xff301e).multiplyScalar((1+6*litLens)*stop)
        if(stop>.02)third(a,y,rearEdge(sculptOf(shape,h)),tilt,1)
        return
      }
      if(close){
        const {front,back}=lights[shape],glare=night>.34?1.15:1
        ink.set(night>.34?0xfff3cf:0xe3edf1).multiplyScalar(off?asleep:1+11*litLens)
        lamp(front,x,y,z,a.yaw+bend,tilt+(artic?dive:0),1,glare,signal,-1,lean)
        ink.set(night>.34?0xc01a14:0x7a1518).lerp(red,stop).multiplyScalar(off?asleep:1+6*litLens)
        if(!dull||signal)lamp(back,a.x,y,a.z,a.yaw,tilt,-1,glare,signal,-1,lean)
        if(stop>.02&&type==='car'){
          ink.copy(red).multiplyScalar((1+6*litLens)*stop)
          third(a,y,best?rearEdge(sculptOf(shape,h)):topLamps[shape],tilt,1)
        }
        return
      }
      const dir=front?1:-1,far=Math.sqrt(a.d)
      if(!front&&night<.3&&!a.braking&&far>120)return
      ink.set(front?night>.34?0xfff3cf:0xe3edf1:a.braking?0xff301e:night>.34?0xc01a14:0x7a1518)
      ink.multiplyScalar(off?asleep:1+(front?11:6)*litLens)
      // A lamp glares at a distance where its glass alone would be too small to see. It starts as large as on the round body.
      const size=night>.34?Math.max(1.15,far/(reach-8)):Math.max(1,far/300),spec=lights[shape][front?'front':'back'],lit=a.yaw+(front?bend:0),blur=Math.min(1,Math.max(0,(far-reach)/90))
      if(far>420){
        const l=spec[2]+.06
        light.add(x-s*l*dir,a.y+spec[0]+Math.sin(pitch)*l*dir,z-c*l*dir,lit,0,size*1.5,size*1.2,ink)
      }else lamp(spec,x,a.y,z,lit,pitch,dir,size,a.signal===HAZARD?signal:0,blur)
      if(!front&&a.braking&&type==='car'&&blur<1)third(a,a.y,topLamps[shape],pitch,1-blur)
    },
    flush(){for(let i=0;i<all.length;i++)all[i].flush();near.finish();pairs?.finish()},
    /** The second half of a step, in the frame after an update. */
    step(){for(let i=0;i<all.length;i++)all[i].step()},
    dispose(){turning?.dispose();for(const m of all)m.dispose();glow.dispose();pane.dispose();busPane.dispose();carPane.dispose();inside.dispose();mist.dispose();gloom.dispose();dark.dispose();group.clear()},
  }
}

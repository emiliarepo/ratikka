import {BufferGeometry,Color,Float32BufferAttribute,Matrix4,Mesh,Uint8BufferAttribute,Vector3,type Object3D} from 'three'
import {attribute,cameraPosition,float,max,mix,mx_noise_float,normalGeometry,positionGeometry,positionWorld,smoothstep,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {fitting} from '../../render/lamplight.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {xyz,type Batch,type LinePose} from '../../render/mesh.js'
import {replace,type Model} from '../../render/models.js'
import {carRain,roofSnow} from '../../vehicles/cars/paintwork.js'

/** Simple shapes that a model will replace, and what comes in their place. */
export interface Fine {simple:Batch;stands:Stand[]}

/** A part of scripts/models/furniture.py and where its foot stands. `paint` is the colour of what the part calls `paint`. */
export interface Stand {part:string;at:Matrix4;paint?:number}
/** `bare` is what shows where an edge has lost its colour. `shine` runs from dull to polished. */
interface Finish {color:number;shine:number;metal?:number;bare?:number}

const zinc={color:0x9aa1a1,shine:.55,metal:.4}
const finishes:Readonly<Record<string,Finish>>={
  paint:{color:0x2b4a42,shine:.6,bare:0x8a8d8b},lid:{color:0x25403a,shine:.66,bare:0x8a8d8b},iron:{color:0x2a2d2d,shine:.38,bare:0x5b5a56},
  drum:{color:0x161a1a,shine:.3},bag:{color:0x5a6164,shine:.8},paper:{color:0xd9d6cc,shine:.35},card:{color:0x9b7a55,shine:.15},
  black:{color:0x17191a,shine:.55},hole:{color:0x070808,shine:0},plate:{color:0x1d5a86,shine:.72},white:{color:0xe6e5de,shine:.6},
  zinc,steel:{color:0xb9bdbc,shine:.7,metal:.6},rubber:{color:0x141617,shine:.3},glass:{color:0x0d1214,shine:.95},
  pole:{color:0x2c3d46,shine:.6,bare:0x8a8d8b},mast:{color:0x4a585a,shine:.46,bare:0x7c7d79},alu:{color:0x959b9b,shine:.5,metal:.25},'signal-yellow':{color:0xd0a01c,shine:.6,bare:0x9a9688},
  'lens-red':{color:0x43100c,shine:.93},'lens-amber':{color:0x4a300c,shine:.93},'lens-green':{color:0x0c3328,shine:.93},
  'sticker-red':{color:0xb23a2c,shine:.5},'sticker-white':{color:0xdedbd0,shine:.42},'sticker-black':{color:0x1d1c20,shine:.45},'sticker-yellow':{color:0xd9ab2a,shine:.5},
}

type F=Node<'float'>
/** Red, green and blue with how open the point is, and then shine, metal, wear and height over the foot. */
const ink=attribute<'vec4'>('ink','vec4'),make=attribute<'vec4'>('make','vec4')

let shared:SheenMaterial|undefined
/** One material for all of it, so a tile draws its furniture at once. */
function furnished(){
  if(shared)return shared
  const p=positionGeometry,shine=make.x,metal=make.y,wear=make.z,height=make.w,open=ink.w
  const near=smoothstep(6,14,positionWorld.distance(cameraPosition)).oneMinus().toVar()
  const blotch=mx_noise_float(p.mul(23)).toVar(),fine=mx_noise_float(p.mul(210)).mul(near).toVar()
  // Keys and buckles leave long thin marks. Each noise is stretched along its own way.
  const mark=(a:Node<'vec3'>):F=>smoothstep(.6,.72,mx_noise_float(a))
  const scratches=max(mark(p.mul(vec3(300,17,300)).add(blotch.mul(2))),mark(vec3(p.x.add(p.y).mul(210),p.y.sub(p.x).mul(13),p.z.mul(40)))).mul(near).mul(shine).toVar()
  const up=normalGeometry.y.toVar(),sky=smoothstep(.55,.9,up).mul(smoothstep(.5,.85,open)).toVar()
  const bare=smoothstep(.42,.75,wear.add(blotch.mul(.4)).add(fine.mul(.2))).toVar()
  const grime=smoothstep(.3,0,height.add(blotch.mul(.13))).mul(.55).add(open.oneMinus().mul(.4)).add(blotch.mul(.1)).clamp(0,.8).toVar()
  // Water stands in drops on what faces the sky and runs down in trails elsewhere.
  const trail=smoothstep(.1,.5,mx_noise_float(p.mul(vec3(44,3,44)))).mul(.6)
  const drops=smoothstep(.05,.16,mx_noise_float(p.mul(95))).mul(near).toVar()
  const film=mix(trail.mul(smoothstep(.35,.8,open)),float(1),sky).mul(carRain).toVar()
  const snow=smoothstep(.62,.86,up.add(blotch.mul(.16))).mul(smoothstep(.45,.75,open)).mul(roofSnow).toVar()
  const base=mix(ink.rgb.pow(2.2),vec3(.33,.34,.335),max(bare,scratches.mul(.45))).toVar()
  const dirty=mix(base.mul(blotch.mul(.14).add(1)),vec3(.075,.066,.055),grime)
  const colour=mix(dirty.mul(film.mul(-.36).add(1)),vec3(.82,.85,.9),snow).mul(mix(float(.42),float(1),open))
  const dull=mix(shine.oneMinus().add(grime.mul(.35)).add(fine.mul(.12)),float(.42),max(bare,scratches).mul(.8)).clamp(.08,1)
  const material=new SheenMaterial(fitting)
  material.colorNode=colour
  material.roughnessNode=mix(mix(dull,mix(float(.05),float(.16),drops),film),float(.9),snow)
  material.metalnessNode=max(metal,bare.mul(.75)).mul(grime.oneMinus()).mul(snow.oneMinus())
  steady(material,roofSnow,carRain)
  return shared=material
}

const spot=new Vector3(),dye=new Color()
/** All stands as one shape, or nothing if the model lacks one of them. */
export function gathered({materials,parts}:Model,stands:readonly Stand[]){
  const own=stands.map(s=>parts.get(s.part)?.[0]),points=own.reduce((n,s)=>n+(s?.open.length??0),0),corners=own.reduce((n,s)=>n+(s?.index.length??0),0)
  const position=new Float32Array(3*points),normal=new Float32Array(3*points),inks=new Uint8Array(4*points),makes=new Uint8Array(4*points),index=new Uint32Array(corners)
  let first=0,corner=0
  for(const [k,shape] of own.entries()){
    if(!shape)return
    const {at,paint}=stands[k]
    const chips:[number[],Finish][]=[]
    for(const name of materials){
      const finish=finishes[name] as Finish|undefined
      if(!finish)return
      dye.setHex(name==='paint'&&paint!==undefined?paint:finish.color).convertLinearToSRGB()
      chips.push([[255*dye.r,255*dye.g,255*dye.b],finish])
    }
    for(let i=0;i<shape.open.length;i++){
      const [rgb,finish]=chips[shape.material[i]],j=first+i
      spot.fromArray(shape.position,3*i).applyMatrix4(at).toArray(position,3*j)
      spot.fromArray(shape.normal,3*i).transformDirection(at).toArray(normal,3*j)
      inks.set([...rgb,shape.open[i]],4*j)
      makes.set([255*finish.shine,255*(finish.metal??0),finish.bare===undefined?0:shape.wear[i],255*Math.min(1,Math.max(0,shape.position[3*i+1]/1.3))],4*j)
    }
    for(let i=0;i<shape.index.length;i++)index[corner+i]=first+shape.index[i]
    first+=shape.open.length
    corner+=shape.index.length
  }
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(position,3)).setAttribute('normal',new Float32BufferAttribute(normal,3))
    .setAttribute('ink',new Uint8BufferAttribute(inks,4,true)).setAttribute('make',new Uint8BufferAttribute(makes,4,true))
  geometry.setIndex([...index])
  return geometry
}

/** Upright on the ground, with +Z towards those who read it and +X to their right. */
export function upright(p:LinePose,x=0,y=0,z=0){
  const [a,b,c]=xyz(p,x,y,z),[u,,v]=xyz({...p,x:0,y:0,z:0},-1),[s,,t]=xyz({...p,x:0,y:0,z:0},0,0,1)
  return new Matrix4().set(u,0,s,a,0,1,0,b,v,0,t,c,0,0,0,1)
}

/** Put the modelled furniture of a tile in the place of its simple shapes, once the model is here. */
export function furnish(simple:Object3D,stands:readonly Stand[]){
  const release:unknown=simple.userData.dispose,leave=replace(simple,'furniture',model=>{
    const geometry=gathered(model,stands)
    if(!geometry)return
    const mesh=new Mesh(geometry,furnished())
    mesh.name='street furniture'
    mesh.castShadow=true
    mesh.receiveShadow=true
    // A stop stands still, and so do the places of all its parts.
    mesh.matrixWorld.copy(simple.matrixWorld)
    mesh.matrixAutoUpdate=simple.matrixAutoUpdate
    mesh.matrixWorldAutoUpdate=simple.matrixWorldAutoUpdate
    mesh.userData.dispose=()=>geometry.dispose()
    return mesh
  })
  simple.userData.dispose=()=>{
    leave()
    if(typeof release==='function')release()
  }
}

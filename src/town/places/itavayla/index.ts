import {Box3,Color,DoubleSide,DynamicDrawUsage,InstancedMesh,Matrix4,MeshBasicMaterial,MeshPhongMaterial,Sphere,Vector3} from 'three'
import {Batch,group,linePose,type Point} from '../../../render/mesh.js'
import {frame,type Junatie} from '../junatie/surface.js'
import {course,type Lane} from './course.js'
import {onMains} from '../../../render/dress.js'

const palette=[0xecebe6,0x405467,0x973528,0x29323a,0xacb0b4,0x1d5266,0x777677,0x344a6a,
  0xe7e2da,0xb49571,0xf6f5ef,0x242427,0x38504a,0xbfc6ce,0x8c1f24,0x62697c]
const count=81
const origin=linePose(0,0,0,0)
const white=0xffffff,black=0x171b21

// Front is local +X. Keep trim and lamps separate so instance paint
// leaves tyres, windscreens, number plates and light colours intact.
function vehicle(wagon:boolean){
  const paint=new Batch(),trim=new Batch(),lamp=new Batch()
  function ring(back:number,front:number,w:number,y:number):Point[]{
    return [[back,y,w-.14],[back+.16,y,w],[front-.16,y,w],[front,y,w-.14],
      [front,y,.14-w],[front-.16,y,-w],[back+.16,y,-w],[back,y,.14-w]]
  }
  function loft(batch:Batch,a:Point[],b:Point[],color:number){
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      batch.quad(a[i],a[j],b[j],b[i],color)
    }
  }
  const rear=wagon?-1.98:-1.55,top=wagon?1.57:1.43
  const sill=ring(-2.11,2.1,.82,.19),belt=ring(-2.2,2.2,.92,.72)
  const hood=ring(-2.12,2.06,.87,.91)
  loft(paint,sill,belt,white)
  loft(paint,belt,hood,0xe6e6e6)
  paint.axis(origin,0,.89,0,1.58,.04,4.14,white)
  trim.axis(origin,0,.22,0,1.6,.1,4.11,black)
  loft(trim,ring(rear,1.3,.86,.91),ring(rear+.35,.54,.69,top-.05),0x2b4051)
  paint.axis(origin,0,top-.04,(rear+.89)/2,1.35,.085,.54-rear-.35,white)
  for(const s of [-1,1]){
    paint.beam([1.23,.9,s*.795],[.47,top-.05,s*.63],.075,.07,white)
    paint.beam([rear+.1,.9,s*.79],[rear+.43,top-.05,s*.63],.115,.11,white)
    trim.beam([-.34,.9,s*.86],[-.34,top-.05,s*.69],.094,.035,black)
    trim.axis(origin,s*.94,.98,1,.21,.103,.15,black)
    for(const x of [-1.4,1.39]){
      for(let j=0;j<10;j++){
        const point=(k:number,r:number,z:number):Point=>[x+r*Math.cos(k*Math.PI/5),.33+r*Math.sin(k*Math.PI/5),s*z]
        trim.quad(point(j,.33,.79),point(j+1,.33,.79),point(j+1,.33,.943),point(j,.33,.943),black)
        trim.quad(point(j,.33,.943),point(j+1,.33,.943),point(j+1,.195,.943),point(j,.195,.943),black)
        trim.quad(point(j,.195,.943),point(j+1,.195,.943),point(j+1,.03,.943),point(j,.03,.943),0xaab0b5)
      }
    }
    trim.axis(origin,0,.48,s*2.166,.46,.106,.067,0xdedfdc)
    lamp.axis(origin,s*.609,.69,2.19,.345,.115,.064,0xfff5dc)
    lamp.axis(origin,s*.61,.71,-2.19,.342,.143,.064,0xff2010)
  }
  trim.axis(origin,0,.59,2.184,.68,.122,.043,black)
  return [paint,trim,lamp] as const
}

export function createItavayla(model:Junatie|undefined){
  if(!model)return
  const root=group('Itäväylä')
  root.position.set(frame.x,0,frame.z)
  root.rotation.y=-frame.angle
  const {sample,duration}=course(model)
  const box=new Box3(),probe=new Vector3()
  for(let t=0;t<duration;t+=2)for(const lane of [0,1,2] as const){
    const p=sample(t,lane)
    box.expandByPoint(probe.set(p.u,p.y,p.v))
  }
  box.expandByScalar(5)
  const bounds=box.getBoundingSphere(new Sphere())
  const enamel=new MeshPhongMaterial({vertexColors:true,side:DoubleSide,shininess:35})
  const lights=onMains(new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
  const sets=[false,true].map(wagon=>vehicle(wagon).map((batch,i)=>{
    const mat=i===2?lights:enamel
    const mesh=new InstancedMesh(batch.mesh(mat,'car')!.geometry,mat,count)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.boundingSphere=bounds
    mesh.castShadow=i===0
    mesh.receiveShadow=i!==2
    root.add(mesh)
    return mesh
  }))
  const cars=Array.from({length:count},(_,i)=>{
    const variant=i%5===1||i%7===2?1:0
    const lane:Lane=i%7===0?2:i%3===0?0:i%3===1?1:2
    const offset=(i+.17*Math.sin(i*1.711))*duration/count
    return {variant,lane,offset,color:new Color(palette[(i*11+Math.floor(i/7))%palette.length])}
  })
  const matrix=new Matrix4(),forward=new Vector3(),right=new Vector3(),up=new Vector3()
  function update(clock:number,night:number,eye:{x:number,z:number}){
    root.visible=Math.hypot(eye.x-frame.x,eye.z-frame.z)<2200
    if(!root.visible)return
    lights.color.setScalar(.78+night*2.9)
    for(const set of sets)for(const mesh of set)mesh.count=0
    for(const car of cars){
      const t=clock+car.offset,p=sample(t,car.lane)
      const a=sample(t-.1,car.lane),b=sample(t+.1,car.lane)
      forward.set(b.u-a.u,b.y-a.y,b.v-a.v).normalize()
      right.set(-forward.z,0,forward.x).normalize()
      up.crossVectors(right,forward)
      matrix.makeBasis(forward,up,right).scale(scale[car.variant]).setPosition(p.u,p.y+.006,p.v)
      const set=sets[car.variant]
      set[0].setColorAt(set[0].count,car.color)
      for(const mesh of set)mesh.setMatrixAt(mesh.count++,matrix)
    }
    for(const set of sets)for(const mesh of set){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
  root.userData.dispose=()=>{
    for(const set of sets)for(const mesh of set){mesh.dispose();mesh.geometry.dispose()}
    lights.dispose()
    enamel.dispose()
  }
  return {group:root,update}
}
const scale=[new Vector3(1,1,1),new Vector3(1.075,1,1.04)]

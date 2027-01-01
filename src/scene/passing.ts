import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,float,instanceIndex,int,positionGeometry,renderGroup,uniformArray,varying,vec3,vec4} from 'three/tsl'
import {passenger} from '../life/people/portraits.js'
import {number} from '../render/gpu/nodes.js'
import {mains} from '../render/mains.js'
import {initialLevel} from '../render/levels.js'
import {passingGlass} from '../vehicles/artic/shader.js'
import {places} from '../vehicles/artic/seat.js'
import {PANEL} from '../vehicles/artic/polish.js'
import * as short from '../vehicles/x34/interior.js'
import * as long from '../vehicles/saloon/layout.js'
import {PANE} from '../vehicles/saloon/glass.js'
import * as valmet from '../vehicles/valmet/interior.js'

type Stock='x34'|'x54'|'valmet'
type Car={group:T.Group;stock:string;seats:readonly unknown[];sections:readonly {group:T.Group;length:number}[]}
const limit=2

/** Keep the body and its shadow in a single draw at a distance. Only
 * separate the transparent triangles when looking through the car.
 * The door leaves and the body already share their vertex buffers. */
function openWindows(root:T.Group){
  const panes=new Map<T.Material,NonNullable<ReturnType<typeof passingGlass>>>()
  const switches:Array<(amount:number)=>void>=[]
  const shapes:T.Mesh[]=[]
  root.traverse(o=>{if(o instanceof T.Mesh&&o.geometry.attributes.surfaceId)shapes.push(o)})
  for(const mesh of shapes){
    const original=mesh.geometry,ids=original.attributes.surfaceId,index=original.index
    if(!index)continue
    const {start,count}=original.drawRange,end=Math.min(start+count,index.count)
    const windows:number[]=[],opaque:number[]=[]
    for(let i=start;i<end;i+=3){
      const a=index.getX(i)
      const list=ids.getX(a)%PANEL===PANE?windows:opaque
      list.push(a,index.getX(i+1),index.getX(i+2))
    }
    if(!windows.length)continue
    if(Array.isArray(mesh.material))continue
    let material=panes.get(mesh.material)
    if(!material){
      material=passingGlass(mesh.material)
      if(!material)continue
      panes.set(mesh.material,material)
      mesh.material.addEventListener('dispose',material.dispose.bind(material))
    }
    const part=(indices:number[])=>{
      const g=new T.BufferGeometry()
      for(const name in original.attributes)g.setAttribute(name,original.attributes[name])
      g.boundingBox=original.boundingBox
      g.boundingSphere=original.boundingSphere
      return g.setIndex(indices)
    }
    const body=part(opaque),pane=new T.Mesh(part(windows),material)
    pane.name='Passing tram windows'
    mesh.userData.seating=mesh.parent?.userData.seating
    mesh.add(pane)
    original.addEventListener('dispose',()=>body.dispose())
    switches.push(amount=>{
      mesh.geometry=amount>0?body:original
      pane.visible=amount>0
    })
  }
  return (amount:number)=>{
    for(const material of panes.values())material.through=amount
    for(const turn of switches)turn(amount)
  }
}

/** One articulated mesh per type, instanced once for each passing car.
 * Local positions stay in metres of their section. The small matrix
 * palette moves the room with the springs, including on tight curves. */
function saloon(stock:Stock){
  const artic=stock==='x54',old=stock==='valmet',layout=old?valmet:artic?long:short
  const p:number[]=[],colours:number[]=[],parts:number[]=[],index:number[]=[]
  let section=0
  const rgb=new T.Color()
  function vertex(x:number,y:number,z:number,shade:number,lamp=0){
    p.push(x,y,z)
    colours.push(rgb.r*shade,rgb.g*shade,rgb.b*shade,lamp)
    parts.push(section)
  }
  // Rounded rectangular sections of a cushion, a rail or a lamp.
  function solid(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,round=0,lamp=0,rake=0){
    rgb.setHex(colour)
    const start=parts.length
    const corners=round?8:4
    for(const sign of [-1,1]){
      const r=Math.min(w/2,d/2,round)
      for(let j=0;j<corners;j++){
        const side=round?j>>1:j,sx=side<2?1:-1,sz=side===1||side===2?1:-1
        const edge=side%2===j%2
        vertex(x+sx*(w/2-(edge?r:0)),y+sign*h/2,z+sign*rake+sz*(d/2-(edge?0:r)),sign>0?1:.61,lamp)
      }
    }
    for(let j=0;j<corners;j++){
      const a=start+j,b=start+(j+1)%corners
      index.push(a,a+corners,b,b,a+corners,b+corners)
      if(j>0&&j<corners-1)index.push(start,a,b,start+corners,b+corners,a+corners)
    }
  }
  function rider(slot:number,sit:boolean,x:number,y:number,z:number,facing:number){
    const {points,color,index:triangles}=passenger(slot,sit),start=parts.length
    for(let i=0;i<points.length/3;i++){
      const u=points[3*i],v=points[3*i+1],w=points[3*i+2]
      rgb.setRGB((color[4*i]/255)**2,(color[4*i+1]/255)**2,(color[4*i+2]/255)**2)
      vertex(x+facing*u,y+v,z+facing*w,.72+.25*Math.min(1,v))
    }
    for(const i of triangles)index.push(start+i)
  }
  const ceiling=old?2.975:artic?2.66:2.645,steel=0x9ca6a8
  function post(x:number,z:number){
    solid(x,1.825,z,.036,1.91,.036,0x939998,.013)
    solid(x,2.13,z,.057,.14,.057,0xc8862a,.018)
  }
  for(const [i,length] of layout.lengths.entries()){
    section=i
    const skip=i===0||artic&&i===layout.lengths.length-1?1.79:0
    const centre=i===0?skip/2:-skip/2,span=length-skip-.04
    if(old){
      const floor=i===1?.39:.91
      solid(0,floor-.026,centre,2.16,.05,span,0x333738)
      if(i===1)for(const sign of [-1,1]){
        for(const [step,edge] of [1.53,1.79,2.05].entries()){
          const run=length/2-edge
          solid(0,.47+step*.173,sign*(edge+run/2),2.16,.173,run,0x44464a)
        }
      }
      for(let z=centre-span/2+.68;z<centre+span/2;z+=1.36)
        solid(0,ceiling-.047,z,.132,.054,1.27,0xffeed9,0,1)
      for(const x of [-.188,.59])solid(x,2.743,centre,.034,.034,span,steel)
    }else solid(0,.334,centre,2.24,.05,span,0x44464a)
    solid(0,ceiling,centre,2.24,.06,span,0xb8bbba)
    if(skip)solid(0,1.42,centre+(i===0?-1:1)*span/2,2.23,2.12,.04,0x36393e)
    if(old)continue
    for(const s of [-1,1]){
      solid(s*.52,ceiling-.044,centre,.115,.033,span-.1,0xefe9d8,0,1)
      solid(s*.412,2.35,centre,.034,.034,span,steel)
      solid(s*1.096,ceiling-.11,centre,.122,.18,span,0xbac0c3)
    }
  }
  for(const [i,seat] of layout.seats.entries()){
    const {z,facing}=seat
    section=seat.section
    const at=z-layout.centres[section]
    if(old){
      const {x,floor:y,fold}=valmet.seats[i],green=0x0b5546
      if(fold){
        solid(x-.067,y+.64,at,.074,.52,.396,green,.031)
        continue
      }
      solid(x,y+.2,at,.075,.4,.075,steel)
      solid(x,y+.415,at,.4,.07,.39,green,.03)
      solid(x,y+.68,at+facing*.23,.392,.52,.04,steel,.019,0,facing*.019)
      solid(x,y+.70,at+facing*.182,.38,.51,.063,green,.03,0,facing*.019)
      solid(x,y+1.008,at+facing*.244,.4,.032,.036,0x0f6a56,.015)
      for(const sign of [-1,1])solid(x+sign*.182,y+.956,at+facing*.244,.031,.117,.034,green,.015)
      if(section!==1&&i%6===1)for(const rail of [-.188,.59])post(rail,at+.255)
      if(long.occupied(109,i))rider((i*3+section)%8,true,x,y,at,facing)
      continue
    }
    const y=artic?.36:short.seats[i].floor
    const aisle=Math.abs(seat.x)<.8
    const x=aisle?seat.x:Math.sign(seat.x)*(artic?places[1][0]:.885)
    const w=artic&&!aisle?.32:.36,cloth=artic?0xe29b38:0x59626d,cap=artic?cloth:0x8a3035
    if(y>.4)solid(x,.535,at,.424,.36,.78,0x535456)
    solid(x,y+.175,at,.28,.35,.32,0x41494b,.05)
    solid(x,y+.427,at-facing*.04,w,.09,.41,cap,.042)
    solid(x,y+.72,at+facing*.213,w+.02,.67,.064,0x41494b,.031,0,facing*.038)
    solid(x,y+.748,at+facing*.167,w,.61,.077,cloth,.035,0,facing*.036)
    if(artic){
      for(const side of [-1,1])solid(x+side*.061,1.46,at+facing*.25,.019,.118,.019,steel)
      solid(x,1.552,at+facing*.294,.29,.145,.05,0x41494b,.024)
      solid(x,1.552,at+facing*.238,.30,.15,.087,cloth,.042)
    }else{
      solid(x,y+1.17,at+facing*.233,.275,.27,.112,cap,.055,0,facing*.016)
      solid(x,y+.75,at+facing*.25,.324,.535,.021,cloth,.01,0,facing*.031)
    }
    if(long.occupied(artic?638:402,i))rider((i*3+section)%8,true,x,y,at,facing)
  }
  for(const [i,door] of layout.doors.entries()){
    section=door.section
    const at=door.z-layout.centres[section],side=door.side
    if(old){
      for(const sign of [-1,1])post(.59,at+sign*(door.width/2+.045))
      if(i!==0)rider((i+2)%8,false,.07,section===1?.39:.91,at+.18,1)
      continue
    }
    for(const sign of [-1,1]){
      const z=at+sign*(door.width/2+.065),x=side*.593
      solid(x,1.355,z,.036,1.99,.036,steel,.011)
      solid(x,1.408,z,.06,.113,.065,0xe3aa31,.012)
      solid(x-side*.03,1.408,z,.016,.047,.043,0xba2821,.007)
    }
    if(side===1&&door.width>1)rider((i+2)%8,false,.054,.36,at+.39,section%2?1:-1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('shade',new T.Float32BufferAttribute(colours,4))
  geometry.setAttribute('part',new T.Uint8BufferAttribute(parts,1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const matrices=Array.from({length:layout.lengths.length*limit},()=>new T.Matrix4())
  const transforms=uniformArray(matrices,'mat4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'mat4'>}
  const matrix=transforms.element(int(instanceIndex).mul(layout.lengths.length).add(int(attribute<'float'>('part','float'))))
  const material=new MeshBasicNodeMaterial({side:T.DoubleSide})
  material.positionNode=matrix.mul(vec4(positionGeometry,1)).xyz
  const shade=attribute<'vec4'>('shade','vec4'),normal=attribute<'vec3'>('normal','vec3')
  const night=number(),power=night.mul(mains.wire)
  const light=normal.y.mul(.25).add(normal.x.abs().mul(.12)).add(.74)
  material.colorNode=varying(shade.rgb.mul(light)).mul(float(1).sub(night.mul(.97)).add(power.mul(vec3(1.13,1.06,.94))))
    .add(varying(shade.w).mul(power).mul(vec3(3.2,2.95,2.6)))
  const mesh=new T.InstancedMesh(geometry,material,limit)
  mesh.name='Passing saloon '+stock
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.count=0
  return {mesh,add(car:Car,dusk:number){
    night.value=dusk
    const start=mesh.count++*car.sections.length
    for(const [i,{group}] of car.sections.entries()){
      group.updateWorldMatrix(true,false)
      matrices[start+i].copy(group.matrixWorld)
    }
  }}
}

export class PassingRooms{
  private readonly rooms=new Map<Stock,ReturnType<typeof saloon>>()
  private readonly panes=new WeakMap<Car,ReturnType<typeof openWindows>>()
  private readonly active=new Set<Car>()
  constructor(private parent:T.Group){}
  /** Make the shared buffers while the fleet loads, before meeting the
   * first tram on the street. Other routes may need another type later. */
  prepare(stock:Stock){
    if(!initialLevel.deep||this.rooms.has(stock))return
    const room=saloon(stock)
    this.parent.add(room.mesh)
    this.rooms.set(stock,room)
  }
  update(cars:readonly {train:Car;dist:number}[],eye:T.Vector3,night:number){
    if(!initialLevel.deep)return
    for(const {mesh} of this.rooms.values()){mesh.count=0;mesh.visible=false}
    const near:{train:Car;stock:Stock;distance:number}[]=[]
    for(const {train,dist} of cars){
      const stock=train.stock
      if(dist>42**2||train.seats.length||stock!=='x54'&&stock!=='x34'&&stock!=='valmet')continue
      let distance=Infinity
      for(const {group,length} of train.sections){
        const {x,y,z}=group.position,dx=eye.x-x,dz=eye.z-z
        const c=Math.cos(group.rotation.y),s=Math.sin(group.rotation.y)
        distance=Math.min(distance,Math.hypot(dx*c-dz*s,eye.y-y-1.6,Math.max(0,Math.abs(dx*s+dz*c)-length/2)))
      }
      if(distance<20)near.push({train,stock,distance})
    }
    near.sort((a,b)=>a.distance-b.distance)
    // When three cars meet, fade the contested place before distance
    // order changes. A car above the eye on a bridge counts its height too.
    const end=Math.min(18,near[limit]?.distance??18)
    const chosen=near.slice(0,limit).filter(item=>item.distance<end)
    for(const train of this.active)if(!chosen.some(item=>item.train===train)){
      this.panes.get(train)?.(0)
      this.active.delete(train)
    }
    for(const {train,stock,distance} of chosen){
      this.prepare(stock)
      const room=this.rooms.get(stock)!
      room.add(train,night)
      room.mesh.visible=true
      let windows=this.panes.get(train)
      if(!windows){windows=openWindows(train.group);this.panes.set(train,windows)}
      windows(1-T.MathUtils.smoothstep(distance,Math.min(10,end-1.5),end))
      this.active.add(train)
    }
  }
}

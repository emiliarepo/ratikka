import {Float32BufferAttribute,PlaneGeometry,InstancedMesh,Matrix4,type Group,type Material} from 'three'
import {contactShade} from '../../render/dress.js'
import {pavementBudget} from '../../render/levels.js'
import type {Solid} from '../../town/ground/solids.js'
import {cellKey,localSurface,type Ground} from '../../town/ground/spatial.js'
import {stations,occupied} from '../../travel/city-bikes.js'
import {bikeFrame,cityKit} from './bike.js'
import {type ShapeKit,shape,V,sides} from './kit.js'

const yellow=0xffc400,ink=0x202c32,silver=0xadb4b5

function cityBike(kit:ShapeKit){
  const {rod,box,tube,ball}=kit
  bikeFrame(kit,yellow)
  for(const z of [-.54,.57]){
    tube(ink,0,.344,z,.32,.024,20)
    tube(silver,0,.344,z,.29,.01,18)
    for(let i=0;i<5;i++){
      const y=.29*Math.cos(i*Math.PI/5),d=.29*Math.sin(i*Math.PI/5)
      rod(silver,new V(0,.344+y,z+d),new V(0,.344-y,z-d),.003,.003,3)
    }
  }
  rod(silver,new V(0,.74,.15),new V(0,.87,.19),.018)
  ball(ink,0,.87,.17,.097,.04,.14)
  rod(ink,new V(0,.9,-.372),new V(0,1.04,-.338),.017)
  box(ink,0,1.04,-.338,.61,.037,.04)
  for(const side of sides)box(ink,side*.11,.31,.03,.105,.032,.08)
  cityKit(kit)
}

export function createRacks(group:Group,material:Material,ground:Ground){
  const pitch=.75
  // Allocate for the busiest neighbourhood once. Each dock shares the same two meshes.
  const span=2*Math.max(pavementBudget.full.reach,pavementBudget.compact.reach)
  const limit=Math.max(...stations.map(a=>stations.reduce((sum,b)=>
    sum+((a.x-b.x)**2+(a.z-b.z)**2<=span**2?b.docks:0),0)))
  const bike=new InstancedMesh(shape(cityBike),material,limit)
  const dock=new InstancedMesh(shape(({box})=>{
    box(ink,0,.07,-.69,pitch,.14,.21)
    box(silver,0,.35,-.69,.105,.62,.11)
    box(yellow,0,.66,-.69,.145,.12,.15)
  }),material,limit)
  bike.name='City bikes'
  dock.name='City bike docks'
  const plane=new PlaneGeometry(1,1).rotateX(-Math.PI/2)
  plane.setAttribute('color',new Float32BufferAttribute([0,0,.54,1,0,.54,0,1,.54,1,1,.54],3))
  const shade=new InstancedMesh(plane,contactShade(),limit*2)
  shade.name='City bike contact shadows'
  bike.receiveShadow=dock.receiveShadow=true
  group.add(bike,dock,shade)
  const matrix=new Matrix4(),rotation=new Matrix4()
  return (eye:{x:number;z:number},reach:number,bodies:Solid[],compact:boolean,out=true)=>{
    bike.count=dock.count=shade.count=0
    bike.castShadow=dock.castShadow=!compact
    for(const station of stations){
      const {x,z,yaw,docks}=station
      if((x-eye.x)**2+(z-eye.z)**2>reach**2)continue
      const c=Math.cos(yaw),s=Math.sin(yaw)
      rotation.makeRotationY(yaw)
      for(let i=0;i<docks;i++){
        const d=(i-(docks-1)/2)*pitch
        const u=x+d*c,v=z-d*s
        const tile=ground.tiles.get(cellKey(u,v))
        if(!tile)continue
        const surface=ground.surface(u,v,localSurface(tile,u,v).y)
        if(surface.blocked||surface.id===255)continue
        const y=surface.y
        // Match the fall across the pavement at the two wheels. The rack sits at the front.
        const front=ground.surface(u-.69*s,v-.69*c,y).y
        const rise=(ground.surface(u+.69*s,v+.69*c,y).y-front)/1.38
        matrix.copy(rotation).setPosition(u,front,v)
        dock.setMatrixAt(dock.count++,matrix)
        matrix.makeScale(1.45,1,.6).premultiply(rotation).setPosition(u-.69*s,front+.025,v-.69*c)
        shade.setMatrixAt(shade.count++,matrix)
        // In winter the bikes are in store and only the racks stand here.
        if(out&&occupied(station,i)){
          bike.setMatrixAt(bike.count++,matrix.copy(rotation).setPosition(u,y,v))
          matrix.makeScale(1.1,1,2.52).premultiply(rotation).setPosition(u,y+.025,v)
          matrix.elements[9]=rise*2.52
          shade.setMatrixAt(shade.count++,matrix)
          bodies.push({x:u,y,z:v,r:.27,dx:.68*s,dz:.68*c})
        }else bodies.push({x:u-.69*s,y,z:v-.69*c,r:.16,dx:.3*c,dz:-.3*s})
      }
    }
    for(const mesh of [bike,dock,shade]){
      mesh.visible=mesh.count>0
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()}
    }
  }
}

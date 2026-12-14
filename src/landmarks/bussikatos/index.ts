import * as T from 'three'
import {frame, type Point3} from './frame.js'
import {clock} from './clock.js'
import {services} from './signs.js'

// The long shelter is absent from the building register. Keep RATU 327.
export const replacedIds: string[]=[]
const angle=.052,c=Math.cos(angle),s=Math.sin(angle)
const steel=0x394744,edge=0x738685,dark=0x263230,alloy=0xadb9b3
const axis=-148.2, north=-163.2, pitch=71.5/11

export function createBussikatos(){
  const group=new T.Group()
  group.name='Elielinaukio · bussiterminaali'
  group.position.set(-200,0,-100)
  group.rotation.y=angle
  const g=frame(group),{beam,box,quad,glass,print,lamp}=g
  const obstacles: [x: number,z: number,halfWidth: number,halfDepth: number][]=[]
  function foot(x: number,z: number,w: number,d: number){obstacles.push([x,z,w/2,d/2])}
  function post(x: number,z: number,y: number,top: number,w: number){
    beam([x,y-.15,z],[x,top,z],w,w,steel)
    box(x,y+.09,z,w+.09,.22,w+.09,dark)
    foot(x,z,w+.09,w+.09)
  }

  // Twin mast frames carry a shallow, cable-stayed glass roof. The last
  // half bay stops just short of Vltava's north wall.
  for(const side of [-1,1]){
    for(const [offset,w,h,y,col] of [[3.05,.13,.19,7.76,dark],[.10,.14,.23,7.61,steel],
      [1.71,.045,.06,7.76,alloy]]){
      box(axis+offset*side,y,north+35.75,w,h,71.5,col)
    }
    for(let i=0;i<66;i++){
      const z=north+i*pitch/6,b=z+pitch/6,x=axis+side*3.03
      quad([axis,7.76,z],[x,7.83,z],[x,7.83,b],[axis,7.76,b],
        i%3===0?0x97ced1:0xadd7d9,glass)
      beam([axis,7.71,z],[x,7.78,z],.059,.09,edge)
    }
    for(let i=0;i<11;i++){
      const z=north+(i+.5)*pitch
      box(axis+side*.6,7.49,z,.135,.11,3.8,steel)
      lamp(axis+side*.6,7.43,z,3.66)
    }
  }
  for(let i=0;i<=11;i++){
    const z=north+pitch*i
    box(axis,7.61,z,6.14,.18,.13,steel)
    if(i===11)continue
    for(const side of [-1,1]){
      const x=axis+side*.41,u=axis+side*2.96
      post(x,z,i===0?4.06:4.15,8.78,.139)
      box(x,8.75,z,.16,.08,.16,edge)
      beam([x,8.57,z],[u,7.85,z],.046,.046,alloy)
      beam([x,7.25,z],[axis+side*1.52,7.54,z],.084,.078,edge)
    }
  }
  const tick=clock(group,g,axis+1.25,7.02,north+4*pitch)
  // Two-sided route directories and short glazed windbreaks. Leave both
  // long walking lanes and the perpendicular through gaps unobstructed.
  for(let i=1;i<11;i+=2){
    const z=north+(i+.5)*pitch
    foot(axis,z,.17,4.52)
    for(const dz of [-2.2,0,2.2])post(axis,z+dz,4.14,6.66,.08)
    for(const y of [4.38,5.23,6.62])box(axis,y,z,.09,.07,4.44,edge)
    quad([axis,4.39,z-2.2],[axis,4.39,z+2.2],[axis,6.6,z+2.2],[axis,6.6,z-2.2],0x7dbbbc,glass)
    for(const side of [-1,1]){
      const x=axis+side*.4
      for(let j=0;j<4;j++)box(x+(j-1.5)*.117,4.61,z,.103,.071,2.48,0xa57450)
      for(const dz of [-.96,.96])box(x,4.34,z+dz,.39,.5,.097,steel)
      foot(x,z,.47,2.48)
    }
  }
  for(const z of [north+2*pitch,north+8*pitch]){
    box(axis,5.41,z,2.32,2.63,.32,steel)
    foot(axis,z,2.32,.32)
    for(const side of [-1,1]){
      print(axis,6.25,z+side*.165,2.18,.54,side,[5,774,1000,246])
      for(let j=-1;j<=1;j++){
        box(axis+j*.71,5.26,z+side*.17,.68,1.34,.04,dark)
        print(axis+j*.71,5.26,z+side*.194,.62,1.25,side,[1292+(j+1)*240,779,224,236])
      }
    }
  }

  // Heights sampled from the compiled surface at stop poles, inner and
  // outer corners of the serrated curb, in south-to-north order.
  const levels=[[4.14,4.05,4.01,3.94],[4.08,4.02,3.98,3.91],[4.11,4.02,3.98,3.91],
    [4.09,4.02,3.95,3.88],[4.12,4.04,3.99,3.86],[4.13,4.07,4.01,3.89],
    [4.12,4.04,4.02,3.94],[4.15,4.05,4.03,3.96],[4.08,4.08,4.05,4.01]]
  function stop(i: number,x: number,y: number,z: number){
    const u=i%4*512,v=Math.floor(i/4)*256
    post(x,z,y,y+3.46,.091)
    box(x+.35,y+3.12,z,.75,.84,.098,steel)
    box(x+.35,y+2.44,z,.94,.37,.22,dark)
    box(x,y+1.51,z,.42,.71,.13,edge)
    for(const side of [-1,1]){
      print(x+.35,y+3.12,z+side*.053,.71,.8,side,[u+5,v+5,202,229])
      if(services[i].length){
        print(x+.35,y+2.44,z+side*.115,.9,.32,side,[u+218,v+4,289,94])
        print(x,y+1.51,z+side*.07,.39,.67,side,[u+225,v+108,275,127])
      }
    }
    foot(x,z,.42,.13)
  }
  stop(0,-151.26,3.81,-56.2)
  stop(10,-178.61,3.89,-79.75)
  levels.forEach(([y,a,b,d],i)=>{
    const z=-109.7-6.7*i
    stop(i+1,-144.18,y,z)
    const inner: Point3=[-141.8,a+.018,z+2.1],corner: Point3=[-139.7,b+.018,z]
    beam(inner,corner,.32,.11,0xcac7b9)
    beam(corner,[-136,d+.018,z+3.55],.32,.11,0xb7b5ab)
    if(i){
      const tip: Point3=[-134.85,d+.021,z+9.1]
      const prev: Point3=[-136,levels[i-1][3]+.018,z+10.25]
      beam(inner,tip,.32,.11,0xd1cfc3)
      beam(tip,[-135.25,prev[1],z+10.12],.32,.11,0xb7b5ab)
      beam([-135.25,prev[1],z+10.12],prev,.32,.11,0xb7b5ab)
    }
  })
  const panels=g.finish()
  function update({night=0,time=0,hour=time/3600}: {night?: number; time?: number; hour?: number}){
    panels.color.setScalar(.85+night*.44)
    tick(hour)
  }
  update({})
  function blocks(x: number,z: number){
    const dx=x+200,dz=z+100,u=c*dx-s*dz,v=s*dx+c*dz
    if(u< -180||u> -142||v< -165||v> -55)return false
    return obstacles.some(([a,b,w,d])=>
      Math.max(0,Math.abs(a-u)-w)**2+Math.max(0,Math.abs(b-v)-d)**2<.32**2)
  }
  function dispose(){
    group.removeFromParent()
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      const geometry: unknown=mesh.geometry, material: unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material){
        if('map' in material && material.map instanceof T.Texture)material.map.dispose()
        material.dispose()
      }
    }
  }
  return {group,update,blocks,dispose}
}

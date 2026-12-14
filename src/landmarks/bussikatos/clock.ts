import * as T from 'three'
import type {frame, Point3} from './frame.js'

export function clock(group: T.Group,{quad,glow,box}: Pick<ReturnType<typeof frame>,'quad'|'glow'|'box'>,x: number,y: number,z: number){
  const ink=0x172327,r=.4
  box(x,y+.51,z,.07,.29,.085,ink)
  for(const s of [-1,1]){
    function p(i: number,radius: number,d: number): Point3{
      const a=i*Math.PI/30
      return [x+s*radius*Math.sin(a),y+radius*Math.cos(a),z+s*d]
    }
    for(let i=0;i<60;i++){
      quad(p(i,r,0),p(i,r,.096),p(i+1,r,.096),p(i+1,r,0),ink)
      quad(p(i,r,.096),p(i,.354,.096),p(i+1,.354,.096),p(i+1,r,.096),0x445252)
      if(i%2===0)glow(p(i,.354,.096),p(i,0,.096),p(i+2,.354,.096),p(i+1,.354,.096))
      const w=i%5?.08:.36,b=i%5?.313:.267
      quad(p(i-w,.34,.1),p(i-w,b,.1),p(i+w,b,.1),p(i+w,.34,.1),ink)
    }
  }
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(4*6*3),3)
  geo.setAttribute('position',pos)
  geo.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),.5)
  const hands=new T.Mesh(geo,new T.MeshBasicMaterial({color:ink,side:T.DoubleSide}))
  hands.name='Eliel · viisarit'
  group.add(hands)
  let last: number | undefined
  return (hour: number)=>{
    const minute=Math.floor(hour*60)
    if(last===minute)return
    last=minute
    let i=0
    for(const s of [-1,1])for(const [period,w,length,d] of [[720,.021,.214,.108],[60,.012,.31,.112]]){
      const a=minute*2*Math.PI/period,c=Math.cos(a),t=Math.sin(a)
      for(const [u,v] of [[-w,-.046],[w,-.046],[w,length],[w,length],[-w,length],[-w,-.046]])
        pos.setXYZ(i++,x+s*(u*c+v*t),y+v*c-u*t,z+s*d)
    }
    pos.needsUpdate=true
  }
}

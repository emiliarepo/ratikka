import {Matrix4,Mesh,Sphere,type BufferAttribute,type InterleavedBufferAttribute,type Material,type Object3D} from 'three'
import type {Place} from '../clearance.js'

/** The space that the eye needs in a window, to each side and up and down, and how thick the wall around it can be. */
const ROOM=.17,DEEP=3.4
const clear=(m:Material)=>m.transparent&&(m.opacity<1||!m.depthWrite)||!m.visible

/** Everything of a vehicle that stands around an eye at the height of the eye, as lines seen from above. */
export function around(car:Object3D,eye:Place):Float32Array{
  const lines:number[]=[],matrix=new Matrix4(),ball=new Sphere(),heights=[-ROOM,0,ROOM]
  car.updateWorldMatrix(true,true)
  car.traverseVisible(part=>{
    if(!(part instanceof Mesh))return
    const {geometry,material}=part as Mesh,at=geometry.getAttribute('position') as BufferAttribute|InterleavedBufferAttribute|undefined
    if(!at)return
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    const {center,radius}=ball.copy(geometry.boundingSphere!).applyMatrix4(part.matrixWorld)
    if(Math.hypot(center.x-eye.x,center.z-eye.z)>radius+DEEP*Math.SQRT2)return
    const {index,groups}=geometry,e=matrix.copy(part.matrixWorld).elements,count=index?index.count:at.count
    const spans=Array.isArray(material)?groups.map(g=>({start:g.start,end:Math.min(count,g.start+g.count),own:material[g.materialIndex??0]})):[{start:0,end:count,own:material}]
    const p=new Float64Array(9)
    for(const {start,end,own} of spans){
      if(!own||clear(own))continue
      for(let i=start;i+2<end;i+=3){
        for(let k=0;k<3;k++){
          const v=index?index.getX(i+k):i+k,x=at.getX(v),y=at.getY(v),z=at.getZ(v)
          p[3*k]=e[0]*x+e[4]*y+e[8]*z+e[12]-eye.x
          p[3*k+1]=e[1]*x+e[5]*y+e[9]*z+e[13]-eye.y
          p[3*k+2]=e[2]*x+e[6]*y+e[10]*z+e[14]-eye.z
        }
        if(Math.min(p[0],p[3],p[6])>DEEP||Math.max(p[0],p[3],p[6])<-DEEP||Math.min(p[2],p[5],p[8])>DEEP||Math.max(p[2],p[5],p[8])<-DEEP)continue
        for(const h of heights){
          const cut:number[]=[]
          for(let a=0;a<9;a+=3){
            const b=(a+3)%9,u=p[a+1]-h,v=p[b+1]-h
            if(u<0===v<0)continue
            const t=u/(u-v)
            cut.push(p[a]+(p[b]-p[a])*t,p[a+2]+(p[b+2]-p[a+2])*t)
          }
          if(cut.length===4)lines.push(...cut)
        }
      }
    }
  })
  return new Float32Array(lines)
}

/** How far from the eye the last of these lines is that a straight way out in this direction would hit, or 0 if there is none. */
export function blocked(lines:Float32Array,dx:number,dz:number){
  let last=0
  for(let i=0;i<lines.length;i+=4){
    const a=lines[i]*dz-lines[i+1]*dx,b=lines[i+2]*dz-lines[i+3]*dx
    if(a>ROOM&&b>ROOM||a<-ROOM&&b<-ROOM)continue
    const u=lines[i]*dx+lines[i+1]*dz,v=lines[i+2]*dx+lines[i+3]*dz
    // Where the line enters and leaves the way, which is as wide as the eye needs.
    const from=a===b?0:Math.min(1,Math.max(0,Math.min((ROOM-a)/(b-a),(-ROOM-a)/(b-a)))),to=a===b?1:Math.min(1,Math.max(0,Math.max((ROOM-a)/(b-a),(-ROOM-a)/(b-a))))
    last=Math.max(last,u+(v-u)*from,u+(v-u)*to)
  }
  return last>.02?last:0
}
/** How many of them. A pillar at the edge is better than a wall. */
export function weight(lines:Float32Array,dx:number,dz:number){
  let sum=0
  for(let i=0;i<lines.length;i+=4){
    const x=(lines[i]+lines[i+2])/2,z=(lines[i+1]+lines[i+3])/2
    if(x*dx+z*dz>0&&Math.abs(x*dz-z*dx)<ROOM)sum+=Math.hypot(lines[i+2]-lines[i],lines[i+3]-lines[i+1])
  }
  return sum
}

// Local X/Z plans, absolute N2000 elevations. All wall lengths are in metres.
import {cityGlass} from '../../buildings/glass.js'
import {ShapeUtils,Vector2} from 'three'
import {Batch,group,paint,type Point} from '../../../render/mesh.js'

export type Plan=readonly [number,number]
export class Fabric extends Batch{
  triangle(a:Point,b:Point,c:Point,color:number){
    const j=this.p.length/3
    for(const p of [a,b,c])this.vertex(p,color)
    this.i.push(j,j+1,j+2)
  }
  block(x0:number,x1:number,z0:number,z1:number,base:number,top:number,color:number){
    this.axis({x:0,z:0,y:0,tx:0,tz:-1},(x0+x1)/2,(base+top)/2,-(z0+z1)/2,
      x1-x0,top-base,z1-z0,color)
  }
  cap(ring:readonly Plan[],y:number,color:number){
    const pts=ring.map(([x,z])=>new Vector2(x,z))
    const at=(i:number):Point=>[ring[i][0],y,ring[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(pts,[]))this.triangle(at(a),at(b),at(c),color)
  }
  rect(l:number,r:number,b:number,t:number,z:number,color:number){
    this.quad([l,b,z],[r,b,z],[r,t,z],[l,t,z],color)
  }
  roof(x0:number,x1:number,z0:number,z1:number,eaves:number,ridge:number,hip:number,color:number,gable=color){
    const a:Point=[x0,eaves,z0],b:Point=[x1,eaves,z0],c:Point=[x1,eaves,z1],d:Point=[x0,eaves,z1]
    const n:Point=[(x0+x1)/2,ridge,z0+hip],s:Point=[(x0+x1)/2,ridge,z1-hip]
    this.quad(a,n,s,d,color)
    this.quad(b,c,s,n,color)
    this.triangle(a,b,n,gable)
    this.triangle(d,c,s,gable)
  }
}

// Positive offsets are to the left when following an edge on a north-up map.
export function edge(a:Plan,b:Plan){
  const length=Math.hypot(b[0]-a[0],b[1]-a[1])
  const u=(b[0]-a[0])/length,v=(b[1]-a[1])/length
  function p(d:number,y:number,offset=0):Point{
    return [a[0]+u*d+v*offset,y,a[1]+v*d-u*offset]
  }
  function panel(m:Fabric,start:number,end:number,base:number,top:number,c:number,offset=0){
    m.quad(p(start,base,offset),p(end,base,offset),p(end,top,offset),p(start,top,offset),c)
  }
  return {length,p,panel}
}

export function civic(name:string,x:number,z:number,dx:number,dz:number,quality:number,
                      draw:(shell:Fabric,lit:Fabric,detail:boolean)=>void,
                      finish?:(stone:ReturnType<typeof paint>)=>void){
  const root=group(name),shell=new Fabric(),lit=new Fabric()
  root.position.set(x,0,z)
  root.rotation.y=-Math.atan2(dz,dx)
  draw(shell,lit,quality>0)
  const stone=paint(),glass=cityGlass(paint())
  if(quality>0)finish?.(stone)
  shell.add(root,stone,name+' · julkisivu',true)
  lit.add(root,glass,name+' · lasit')
  function update(night:number){
    stone.emissive.setHex(0xa6c0ed).multiplyScalar(.039*night)
    glass.emissive.setHex(0xffbf79).multiplyScalar(.37*night)
  }
  function dispose(){
    root.removeFromParent()
    root.userData.dispose()
    stone.dispose()
    glass.dispose()
  }
  return {group:root,update,dispose}
}

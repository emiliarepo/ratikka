import {BufferGeometry,Float32BufferAttribute,type Matrix4} from 'three'
import {sides,transform,V,type Part} from '../people/kit.js'
import {wildlife} from '../wildlife/models.js'

/** A plain ten-litre bucket that hangs from the middle of its handle. */
export const bucketPart=(part:Part,count:number)=>part(count,({rod,tube})=>{
  rod(0x2f9e5b,new V(0,-.33,0),new V(0,-.09,0),.1,.14,14)
  rod(0x1f6f40,new V(0,-.1,0),new V(0,-.085,0),.128,.128,14)
  for(const s of [-1,1]){
    rod(0xb9c3ca,new V(s*.14,-.1,0),new V(s*.1,-.02,0),.006)
    rod(0xb9c3ca,new V(s*.1,-.02,0),new V(0,0,0),.006)
  }
  tube(0x2f9e5b,0,-.09,0,.14,.01,14)
})

export interface Flight {
  /** 0 on the ground, 1 in the air. */
  fly?:number
  /** 0 to 1: how far the beak has gone down to the ground. */
  peck?:number
  /** Seconds of walking, for the legs. Leave out when it stands. */
  walk?:number
  clock:number
}
/** One of the city's own birds, acting on cue. It faces negative z. */
export function bird(part:Part,species:'pigeon'|'seagull',size=1){
  const joints=new Map(wildlife[species].rig().parts.map(p=>[p.name,p]))
  const joint=(name:string)=>{
    const p=joints.get(name)
    if(!p)throw Error(`A ${species} has no ${name}`)
    return p
  }
  const solid=(...names:[string,number,number,number][])=>part(1,({add})=>{for(const [name,...at] of names)add(joint(name).geometry,undefined,...at)})
  const [,neck,front]=joint('head').pivot,[hip,high,back]=joint('legR').pivot,[wide,root,fore]=joint('flightR').pivot
  const trunk=solid(['body',0,0,0])
  const folded=solid(['wingL',...joint('wingL').pivot],['wingR',...joint('wingR').pivot])
  const head=solid(['head',0,0,0],['face',...joint('face').pivot])
  const leg=solid(['legR',0,0,0],['footR',...joint('footR').pivot])
  const wings=[solid(['flightL',0,0,0]),solid(['flightR',0,0,0])]
  return (parent:Matrix4,x:number,y:number,z:number,yaw:number,{fly=0,peck=0,walk,clock}:Flight)=>{
    // The models look the other way.
    const at=transform(transform(parent,x,y,z,0,yaw+Math.PI),0,0,0,0,0,0,size,size,size)
    const trot=walk===undefined?0:Math.sin(walk*11)
    // Lean over the feet.
    const hull=transform(transform(at,0,high,back,.6*peck),0,-high,-back)
    trunk(hull)
    head(hull,undefined,0,neck,front+Math.abs(trot)*.012,fly?.3:1.2*peck)
    for(const s of sides)leg(at,undefined,s*hip,high,back,fly?1.39:.5*s*trot)
    if(!fly){folded(hull);return}
    const wave=Math.sin(clock*(species==='seagull'?13:26)),flap=(.11+wave*(species==='seagull'?.54:.87))*fly
    for(const [i,s] of sides.entries())wings[i](hull,undefined,s*wide,root,fore,.1*Math.cos(clock*13),0,s*flap)
  }
}

/** An open canoe, 4.6 m long, the right way up with its keel at y 0. */
export function canoe(part:Part){
  const top=(v:number)=>.37+.15*Math.abs(v)**3
  const wide=(v:number)=>.42*(1-Math.abs(v)**2.6)
  const hull=(inset:number,flip:boolean)=>{
    const pos:number[]=[],idx:number[]=[],n=14,m=8
    for(let i=0;i<=n;i++)for(let k=0;k<=m;k++){
      const v=i/n*2-1,u=k/m*2-1,low=.12*v**4+inset
      pos.push(Math.max(0,wide(v)-inset)*Math.sin(u*Math.PI/2),low+(top(v)-low)*Math.abs(u)**2.6,v*(2.3-inset))
      if(i&&k){
        const a=i*(m+1)+k,b=a-1,c=a-m-1,d=c-1
        idx.push(...flip?[a,b,c,b,d,c]:[a,c,b,b,c,d])
      }
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  return part(1,({add,box,rod})=>{
    add(hull(0,true),0xb23a2e)
    add(hull(.012,false),0xd9b684)
    for(const s of sides)for(let i=0;i<12;i++){
      const a=i/6-1,b=(i+1)/6-1
      rod(0x8a5a34,new V(s*wide(a),top(a),a*2.3),new V(s*wide(b),top(b),b*2.3),.014,.014,5)
    }
    for(const z of [-.95,0,.95])box(0x8a5a34,0,z?.38:.33,z,2*wide(z/2.3)-.04,.02,z?.16:.05)
  },'paint')
}

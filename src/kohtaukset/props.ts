import {BufferGeometry,Float32BufferAttribute,type Matrix4} from 'three'
import {sides,transform,V,type Part} from '../life/kit.js'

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

export interface Plumage {body:number;back:number;tip:number;beak:number;legs:number;size:number}
export const pigeon:Plumage={body:0x8992aa,back:0x6f7a92,tip:0x39404f,beak:0xefaa60,legs:0xcb624b,size:1}
export const gull:Plumage={body:0xf6f7f5,back:0x9caab9,tip:0x23272d,beak:0xf2bd26,legs:0xd99585,size:1.75}
/** A bird that faces negative z. Wings fold at flap 0 and beat with the clock above it. */
export function bird(part:Part,{body,back,tip,beak,legs,size}:Plumage){
  const trunk=part(1,({ball,box})=>{
    for(const s of sides){
      box(legs,s*.03,.03,0,.012,.07,.012)
      box(legs,s*.03,.005,-.02,.03,.01,.05)
    }
    ball(body,0,.12,0,.07,.07,.13,.2)
    ball(back,0,.145,.03,.062,.052,.115,.2)
    box(tip,0,.105,.17,.07,.014,.1,.15)
    ball(body,0,.2,-.09,.036,.07,.04,-.25)
    ball(body,0,.26,-.105,.042,.04,.045)
    box(beak,0,.252,-.16,.018,.018,.05)
    for(const s of sides)ball(0x22262c,s*.036,.268,-.12,.007,.008,.007)
  })
  const wing=part(2,({box})=>{
    box(back,.1,0,0,.2,.014,.11)
    box(tip,.235,0,.015,.1,.012,.08,0,-.25)
  })
  return (parent:Matrix4,x:number,y:number,z:number,yaw:number,flap:number,clock:number,pitch=0)=>{
    const at=transform(transform(parent,x,y,z,0,yaw),0,0,0,pitch,0,0,size,size,size)
    trunk(at)
    for(const s of sides){
      const beat=flap*(.75*Math.sin(clock*22)+.15)
      if(flap>.02)wing(at,undefined,s*.045,.155,-.02,0,s<0?Math.PI:0,beat,Math.max(.4,flap),1,1)
      else wing(transform(at,s*.064,.15,-.07,0,-1.5+s*.05),undefined,0,0,0,-s*1.2,0,-.1,.85,1,1)
    }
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
    for(const z of [-1.05,0,1.05])box(0x8a5a34,0,.33,z,2*wide(z/2.3)-.04,.02,z?.16:.05)
  },'paint')
}

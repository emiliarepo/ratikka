import {finite,list,numbers,record} from '../../core/rc.js'
import {type Batch,type Point,xyz} from '../../render/mesh.js'

function row(value:unknown,n:number){
  if(!numbers(value)||value.length!==n)throw new Error('Bad Ilmala coordinates')
  return value
}
function point(value:unknown):Point{
  const [x,y,z]=row(value,3)
  return [x,y,z]
}

function wall(m:Batch,edge:unknown,base:number,top:number,colour:number){
  const [x,z,b,d,door]=row(edge,5)
  const length=Math.hypot(b-x,d-z),height=top-base
  if(length<.01)return
  const p={x,y:base,z,tx:(b-x)/length,tz:(d-z)/length}
  function strip(start:number,end:number,low:number,high:number,width:number,ink:number){
    m.axis(p,0,(low+high)/2,(start+end)/2,width,high-low,end-start,ink)
  }
  const sill=door?Math.min(height-.55,door-base+7):-1.4
  strip(0,length,sill,height,.16,colour)
  strip(0,length,height-.35,height+.12,.31,0x59666a)
  if(door){
    strip(0,length,sill,sill+.35,.36,0x384548)
    if(height-sill>2&&length>1){
      strip(.18,length-.18,sill+.4,sill+1.6,.24,0x667981)
      for(let j=1;j<=3;j++)strip(.18,length-.18,sill+.4+j*.3,sill+.44+j*.3,.29,0xced1ca)
    }
    strip(0,length,sill+.06,sill+.16,.39,0xf5bd50)
    for(const a of [0,length])strip(a-.09,a+.09,-.6,sill,.34,0x485357)
    return
  }
  strip(0,length,-1.45,1,.23,0x848786)
  const bays=Math.ceil(length/6)
  for(let i=0;i<bays;i++){
    const a=length*i/bays,b=length*(i+1)/bays
    strip(a,a+.12,1,height-.35,.25,0xa7aaa6)
    if(b-a<2)continue
    strip(a+.32,b-.24,3.8,5.75,.19,0x435762)
    strip(a+.32,b-.24,5.42,5.72,.21,0x869fa8)
    for(let j=1;j<4;j++){
      const u=a+(b-a)*j/4
      strip(u,u+.06,3.8,5.75,.22,0xc3c7c1)
    }
  }
}

function path(m:Batch,points:Point[],fence:boolean){
  for(let i=1;i<points.length;i++){
    const [x,y,z]=points[i-1],[u,v,w]=points[i]
    const len=Math.hypot(u-x,w-z)
    if(len<.01)continue
    const a={x,y,z,tx:(u-x)/len,tz:(w-z)/len},b={...a,x:u,y:v,z:w}
    if(fence){
      m.axis(a,0,.98,0,.075,2.24,.075,0x565e5e)
      for(const h of [.3,1,1.9])m.quad(xyz(a,0,h),xyz(b,0,h),xyz(b,0,h+.05),xyz(a,0,h+.05),0x6d7777)
    }else m.stripe(a,b,-1.55,1.55,.045,0x858583)
  }
}

export function depot(value:unknown,register:(points:Point[],draw:(m:Batch)=>void)=>void){
  const shells=new Set<string>(),roofs=new Set<string>()
  if(value===undefined)return {shells,roofs}
  if(!record(value)||!list(value.halls)||!list(value.paths))throw new Error('Bad Ilmala scene')
  for(const h of value.halls){
    if(!record(h)||typeof h.id!=='string'||!finite(h.base)||!finite(h.top)||!list(h.vents)||!list(h.roof)||!list(h.walls))
      throw new Error('Bad Ilmala workshop')
    shells.add(h.id)
    const {walls,vents,roof,base,top}=h
    const points:Point[]=[]
    for(const edge of walls){
      if(!numbers(edge))throw new Error('Bad Ilmala wall')
      points.push([edge[0],base,edge[1]],[edge[2],base,edge[3]])
      if(edge[4])roofs.add(h.id)
    }
    for(const face of roof){
      const [x,z,b,d,e,f]=row(face,6)
      points.push([x,top,z],[b,top,d],[e,top,f])
    }
    for(const vent of vents){
      const [x,z]=row(vent,4)
      points.push([x,top,z])
    }
    register(points,m=>{
      const colour=h.name==='Pendohalli'?0x9c5043:h.name==='Talli'?0xb8b6a9:0xc2cac8
      for(const edge of walls){
        wall(m,edge,base,top,colour)
      }
      for(const vent of vents){
        const [x,z,tx,tz]=row(vent,4),p={x,y:top,z,tx,tz}
        m.axis(p,0,.36,0,2.1,.72,4.6,0x505c60)
        m.axis(p,0,.79,0,2.35,.17,4.8,0xc0c6c3)
        for(const u of [-1.4,1.4])m.axis(p,0,.94,u,1.2,.15,1.2,0x646d6e)
      }
      for(const face of roof){
        const [x,z,b,d,e,f]=row(face,6),y=top
        m.quad([x,y,z],[b,y,d],[e,y,f],[e,y,f],0x71797b)
      }
    })
  }
  for(const p of value.paths){
    if(!record(p)||!list(p.points)||typeof p.fence!=='boolean')throw new Error('Bad Ilmala path')
    const points=p.points.map(point),fence=p.fence
    register(points,m=>path(m,points,fence))
  }
  return {shells,roofs}
}

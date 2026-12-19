import {Batch,type Point} from '../stations/frame.js'
import type {PlatformInterior} from '../stations/interior.js'

const navy=0x101324,pale=0xfff8ea,bronze=0xad9973
export function square({frame:{world,length,half},group,solid,block,maps,high}:PlatformInterior,x:number,z:number){
  const floor=new Batch(world,maps.floor,undefined,([a,,b])=>[(a-x)/2.4,(b-z)/2.4])
  const falloff=(d:number,s:number)=>Math.exp(-(d*d)/(s*s))
  const glow=([a,,b]:Point)=>{
    const dx=a-x,dz=b-z,d=Math.hypot(dx,dz),v=half(a)-Math.abs(b)
    const lamp=falloff(v-1.6,1.96)+.62*falloff(v-4.1,.94)
    const piazza=falloff(dx,9)
    const glass=falloff(dx+8.8,2.4)*falloff(Math.abs(dz)-5,2.8)
    const glint=falloff(Math.abs(dz)-.95,.38)+.56*falloff(Math.abs(dz)-2.5,.4)
    const light=.395+(.39+.11*Math.cos(a*2.1))*lamp+piazza*(.32+.076*Math.cos(b*2.5))+
      .03*Math.cos(b+a)+glass*.42+glint*falloff(dx+6.6,4)*.36
    return light*(1-.64*falloff(Math.max(0,d-1.23),.31))*(1-.58*falloff(v-4.8,.65)*(1-piazza))
  }
  const cuts=[0,...Array.from({length:Math.floor(length/2)},(_,i)=>2*i+1).filter(u=>Math.abs(u-x)>4.4),
    ...Array.from({length:29},(_,i)=>x+(i-14)*.3),length].sort((a,b)=>a-b)
  const rim=[0,.58,.82,.893,1.36,2.4,3.8,4.42,4.83,5.7]
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i],dx=Math.abs((a+b)/2-x)
    const row=(u:number)=>[...rim.map(v=>v-half(u)),...Array.from({length:21},(_,j)=>z+(j-10)*.3),
      ...rim.map(v=>half(u)-v).reverse()]
    const l=row(a),r=row(b)
    for(let j=1;j<l.length;j++){
      const p:Point=[a,0,l[j-1]],q:Point=[b,0,r[j-1]],t:Point=[b,0,r[j]],u:Point=[a,0,l[j]]
      const dz=Math.abs((l[j-1]+l[j])/2-z),k=Math.min(j,l.length-j)
      const band=Math.max(dx,dz)
      const tint=k===2?0x736c66:k===3?0xdaa540:band>1.8&&band<2.1?0x796f71:band<2.1?0xe4ded7:0xf6ebe1
      if(k===3)solid.quad(p,q,t,u,tint,[.87,1,1.21,1.12])
      else if(k>3&&dz<3&&dx>3.9){
        const hue=([a,,b]:Point)=>Math.abs(a-x)>10?tint:b<z?0xffefe0:0xe9eff0
        floor.quad(p,q,t,u,[hue(p),hue(q),hue(t),hue(u)],[p,q,t,u].map(glow))
      }else floor.quad(p,q,t,u,tint,[p,q,t,u].map(glow))
    }
  }
  for(const s of [-1,1]){
    const inlay=(dx:number,dz:number):Point=>[x+dx,.004,z+dz*s]
    solid.quad(inlay(-.16,1.8),inlay(.16,1.8),inlay(.16,2.1),inlay(-.16,2.1),0xebe4da)
    for(const d of [-1,1]){
      const tip=inlay(d*.16,1.8)
      solid.quad(tip,inlay(d*.16,2.1),inlay(d*.67,2.1),tip,0x35373c)
    }
  }
  const ring=(a:number,h:number,r:number):Point=>[x+Math.cos(a)*r,h,z+Math.sin(a)*r]
  for(const [y,r,rows,n,inner] of [[0,1.24,4,80,.815],[.418,.815,4,52,.207],[.836,.207,10,14,0]]){
    const h=y+rows*.1
    for(let i=0;i<n;i++){
      const l=i*2*Math.PI/n,t=(i+1)*2*Math.PI/n
      const light=.56+.16*Math.cos(l+1.72)+.31*Math.sin(l*2)**8
      const face=(b:number,top:number,u:number,v:number,tint:number)=>{
        const a=ring(l,b,u),p=ring(t,b,u),q=ring(t,top,v),d=ring(l,top,v)
        solid.quad(a,p,q,d,tint,[light*.8,light*.8,light,light])
      }
      face(y,h,r-.001,r-.001,0x423739)
      for(let j=0;j<rows;j++){
        const a=y+j*.1,b=a+.097,c=t-.004/r
        solid.quad(ring(l,a,r),ring(c,a,r),ring(c,b,r),ring(l,b,r),j===0||j===rows-1?navy:pale,
          [light*.88,light*.79,light,light*1.12])
      }
      face(h,h+.009,r,r+.012,bronze)
      face(h+.009,h+.018,r+.012,r+.009,pale)
      const top=h+.018
      solid.quad(ring(l,top,r+.009),ring(t,top,r+.009),ring(t,top,inner),ring(l,top,inner),0xebe4da,[1.12,1.12,.78,.78])
      if(i%Math.round(n/4)===0&&inner>0)solid.quad(ring(l,top+.001,r),ring(l+.004,top+.001,r),ring(l+.004,top+.001,inner),ring(l,top+.001,inner),0x726963)
    }
  }
  block(x,z,1.25)
  const box=solid.box.bind(solid)
  function pendant(a:number,b:number,y:number,top:number){
    const n=high?16:8
    const f=(j:number,h:number,r:number):Point=>[a+r*Math.sin(2*Math.PI*j/n),h,b+r*Math.cos(2*Math.PI*j/n)]
    for(let j=0;j<n;j++){
      const l=.34+.72*Math.sin(j*Math.PI*2/n)**6
      solid.quad(f(j,y,.126),f(j+1,y,.126),f(j+1,y+.31,.126),f(j,y+.31,.126),0x161b2b,[l,l,l+.43,l+.43])
      solid.quad(f(j,y,.126),f(j+1,y,.126),f(j+1,y,.108),f(j,y,.108),navy)
      solid.quad(f(j,y,.108),f(j+1,y,.108),[a,y,b],[a,y,b],0xfffaeb,[1.6,1.6,2,2])
    }
    for(const d of [-1,1])box(a+d*.085,y+.31,b,.012,top-y-.31,.012,0x333333)
  }
  for(const i of [-1,1])for(const j of [-1,1]){
    const a=x+i*.857,b=z+j*.857
    box(a,5.48,b,1.696,.09,1.696,0xb6a988)
    solid.quad([a-.82,5.474,b-.82],[a+.82,5.474,b-.82],[a+.82,5.474,b+.82],[a-.82,5.474,b+.82],0xefe2bb,[1.15,.88,1.13,.97])
    box(a,5.57,b,.024,1.32,.024,navy)
    for(const side of [-1,1]){
      box(a+side*.277,5.459,b,.012,.014,1.65,bronze)
      box(a,5.459,b+side*.277,1.65,.014,.012,bronze)
    }
    pendant(x+i*1.29,z+j*1.29,5.24,5.57)
  }
  for(const i of [-1,0,1])for(const j of [-1,0,1,2]){
    if(i===0&&j===0)continue
    pendant(x+i*5.49,z+j*4.63,4.14,6.91)
  }
  return floor.finish(group)
}

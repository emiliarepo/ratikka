import type {Group} from 'three'
import {kivistoEntries} from './north-vantaa.js'
import {islandSigns} from './rail-signs.js'
import {xyz,type Batch,type Point} from '../view/mesh.js'

// The separate western box and station follow the paired rail centrelines.
// The concrete panels and suspended lights use the station architect's photos.
export function kivisto(covers:Point[][],m:Batch,root:Group){
  const signs=islandSigns('Kivistö','Kivistö',root,m)
  const cuts:{a:Point,b:Point,width:number}[]=[]
  // The straight shafts meet a curved ceiling sampled at six-metre intervals.
  for(const p of kivistoEntries){
    const h=5.86
    for(const side of [-1,1])m.axis(p,side*3.96,h,p.run/2+2,2.88,.16,p.run+16,0xb8b7b2)
    m.axis(p,0,h,-3,5.1,.16,10,0xb8b7b2)
    m.axis(p,0,h,p.run+9,5.1,.16,7,0xb8b7b2)
  }
  for(const [index,points] of covers.entries()){
    const hall=index===1,width=hall?12:8.6
    const frames=points.map(([x,y,z],i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
      return {x,y,z,tx:dx/len,tz:dz/len}
    })
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1],b=frames[i],bright=hall&&i>=9&&i<=62
      m.stripe(a,b,-width,width,-.44,0x353639)
      const opening=hall&&kivistoEntries.some(p=>{
        const s=(a.x-p.x)*p.tx+(a.z-p.z)*p.tz
        return s> -6&&s<p.run+11
      })
      if(opening){
        for(const side of [-1,1])m.stripe(a,b,side*3,side*width,6.45,0xb8b7b2)
      }else m.stripe(a,b,-width,width,6.45,bright?0xb8b7b2:0x5d5e60)
      for(const side of [-1,1]){
        const edge=side*width
        for(let j=0;j<5;j++){
          const colour=bright?[0xb3b6b9,0x777878,0xddd9d2,0xa9a7a5,0x969899][(i*7+j*j)%5]:0x67696b
          const h=j*1.38-.45
          m.quad(xyz(a,edge,h),xyz(a,edge,h+1.38),xyz(b,edge,h+1.38),xyz(b,edge,h),colour)
        }
        m.beam(xyz(a,edge,-.45),xyz(a,edge,6.45),.23,.25,0x878789)
        if(bright){
          m.beam(xyz(a,side*3.1,5.75),xyz(b,side*3.1,5.75),.12,.14,0x31343a)
          m.beam(xyz(a,side*3.1,5.64,.35),xyz(b,side*3.1,5.64,-.35),.17,.08,0xfffcf4)
        }
      }
      if(bright&&!opening){
        if(i%5===1)signs(a,6.37)
        if(i%4===0){
          m.post(xyz(a,0,6.28),1.41,.08,0x767a7c,1.41,32)
          m.post(xyz(a,0,6.25),1.3,.04,0xfffcf0,1.3,32)
        }
        m.stripe(a,b,-3,3,6.37,0xedece7)
        m.beam(xyz(a,-3,6.33),xyz(a,3,6.33),.06,.08,0x737376)
      }
    }
    for(const i of [0,frames.length-1]){
      const p=frames[i]
      m.axis(p,0,6.9,0,2*width+.6,1,.65,0x999994)
      for(const side of [-1,1])m.axis(p,side*width,3.1,0,.62,7,.65,0x969592)
    }
    for(let i=0;i<points.length-1;i+=8){
      cuts.push({a:points[i],b:points[Math.min(i+8,points.length-1)],width})
    }
  }
  return (east?:number,south?:number,size=0)=>{
    let code=''
    for(const {a,b,width} of cuts){
      if(east!==undefined&&south!==undefined&&
        (east>Math.max(a[0],b[0])+16||east+size<Math.min(a[0],b[0])-16||
         south>Math.max(a[2],b[2])+16||south+size<Math.min(a[2],b[2])-16))continue
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
      code+=`{vec2 rel=worldPos.xz-vec2(${a[0].toFixed(3)},${a[2].toFixed(3)});
        vec2 axis=vec2(${(dx/len).toFixed(6)},${(dz/len).toFixed(6)});
        float s=dot(rel,axis),r=abs(dot(rel,vec2(-axis.y,axis.x)));
        if(s> -3.0 && s<${(len+3).toFixed(3)} && r<${(width+.3).toFixed(2)} &&
           worldPos.y<${(Math.max(a[1],b[1])+6.45).toFixed(3)})discard;}`
    }
    return code
  }
}

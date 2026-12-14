import {Batch,paint,lerp3,xyz} from '../view/mesh.js'

// Distances along the mapped box and across the Hämeentie viaduct.
// Both tracks share the same contact profile, including the approaches.
function boxDistance({x,z}){
  const a=x-167.83,b=z+3423.73
  return Math.max(Math.abs(.839*a+.544*b)-21,Math.abs(.839*b-.544*a)-5)
}
export function covered(p){
  const a=p.x-924,b=p.z+3456
  return boxDistance(p)<10 ||
    (Math.abs(.952*a+.307*b)<25 && Math.abs(.952*b-.307*a)<12)
}
export function contactHeight(p){
  const t=Math.min(1,Math.max(0,(boxDistance(p)-4)/38))
  return 4.81+.69*t*t*(3-2*t)
}

const lower=(p,h)=>[p[0],p[1]-h,p[2]]
function panels(m,d){
  const tunnel=d.way==='w1189565327'
  for(const [a,b,base] of d.walls){
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/2.5)
    for(let i=0;i<count;i++){
      const p=lerp3(a,b,i/count),q=lerp3(a,b,(i+1)/count)
      const foot=v=>[v[0],base,v[2]]
      m.quad(p,q,foot(q),foot(p),i%3===0?0x99978c:0xa6a49a)
      m.beam(lower(p,d.depth+.12),lower(q,d.depth+.12),.34,.27,0x827f77)
      if(tunnel){
        m.beam(lower(p,1.22),lower(q,1.22),.035,.16,0x466763)
        m.beam(lower(p,4.95),lower(q,4.95),.12,.42,0x686967)
        m.beam(foot(p),lower(p,d.depth),.028,.028,0x65665f)
        if(i%3===1)m.beam(lower(p,.94),lower(lerp3(p,q,.75),.94),.17,.085,0xfff4ce)
      }
    }
    if(tunnel)for(const p of [a,b])m.beam([p[0],base,p[2]],p,.32,.32,0xc0baac)
  }
}
export function addVallila(root,paths){
  for(const d of paths.crossings||[]){
    if(!d.walls?.length)continue
    const m=new Batch()
    panels(m,d)
    for(const [a,b,...hangers] of d.suspension||[]){
      for(const p of [a,b])m.post(p,.095,6.53,0x535e5e,.068)
      m.wire(lower(a,-6.32),lower(b,-6.32),.022,0x4b5151)
      for(const p of hangers)m.beam(lower(p,-5.535),lower(p,-6.32),.035,.035,0x4e5656)
    }
    for(const points of Object.values(d.tramway||{})){
      let a
      for(const [x,y,z,tx,tz] of points){
        const b={x,y,z,tx,tz}
        // The tiled pointwork owns both upper rails through the abutments.
        if(a)m.wire(xyz(a,0,5.5),xyz(b,0,5.5),.016,0x484742)
        a=b
      }
    }
    // Grass shoulders have no lane shader in the common deck palette.
    for(const [kind,,pts] of d.faces)if(kind===1){
      for(let i=0;i<pts.length;i+=9){
        const j=m.p.length/3
        for(let k=i;k<i+9;k+=3)m.vertex([pts[k],pts[k+1]+.006,pts[k+2]],0x819353)
        m.i.push(j,j+1,j+2)
      }
    }
    if(d.brook){
      for(let i=0;i<d.brook.length;i+=9){
        const j=m.p.length/3
        for(let k=i;k<i+9;k+=3)m.vertex(d.brook.slice(k,k+3),0x497575)
        m.i.push(j,j+1,j+2)
      }
    }
    m.add(root,paint(),d.name+' • rakenteet',true)
  }
}

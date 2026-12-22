import {Color,type Group} from 'three'
import {Batch,paint,type Point} from '../../../render/mesh.js'
import type {Plan,Prism} from './passages.js'
import type {Kit} from './detail.js'

// Deck heights sit 120 mm below the two baked paths. Leave their bridge
// landings open. The park slopes between them above Kalasatamankatu.
const level=(u:number)=>22.8-.68*Math.max(0,Math.min(1,(u-93)/14))
const iron=0x354549,steel=0x627578,sand=0xc4b49e,grass=0x819749,blue=0x528696
const edge=0xafafa7

// Cut the corners of a short survey polyline, leaving open endpoints fixed.
function round(p:Plan[],loop=false):Plan[]{
  const out:Plan[]=loop?[]:[p[0]]
  for(let i=0;i<p.length-(loop?0:1);i++){
    const [x,z]=p[i],[u,v]=p[(i+1)%p.length]
    out.push([.75*x+.25*u,.75*z+.25*v],[.25*x+.75*u,.25*z+.75*v])
  }
  if(!loop)out.push(p[p.length-1])
  return out
}

export function bryga(group:Group,kit:Kit,prism:Prism){
  const {part,beam}=kit
  // One continuous soffit. Split only where the planted roof grade changes.
  prism([[20,-1.73],[199,-1.73],[177.84,35],[20,35]],19.55,20.04,iron)
  prism([[20,-1.73],[93,-1.73],[93,35],[20,35]],20.04,22.8,edge,3,sand)
  prism([[93,-1.73],[107,-1.73],[107,35],[93,35]],20.04,22.8,edge,3,sand,level)
  prism([[107,-1.73],[199,-1.73],[177.84,35],[107,35]],20.04,22.12,edge,3,sand)

  const m=new Batch(),material=paint()
  const at=(x:number,z:number,dy=0):Point=>[x,level(x)+dy,z]

  // Two contours and a lifted centre give the planted islands a soft profile
  // without a separate mesh per bed, plant, kerb or tree.
  const tint=new Color()
  function island(p:Plan[],rise:number,c:number,base=level,crown=false){
    const ring=round(p,true),n=ring.length
    const x=p.reduce((a,b)=>a+b[0],0)/p.length,z=p.reduce((a,b)=>a+b[1],0)/p.length
    const start=m.p.length/3
    for(const scale of [1,.75]){
      for(const [u,v] of ring){
        const a=x+(u-x)*scale,b=z+(v-z)*scale
        const height=scale===1?.018:rise*.64
        m.vertex([a,base(a)+height,b],tint.set(c).multiplyScalar(scale===1?.58:.93))
      }
    }
    const cap=start+2*n
    m.vertex([x,base(x)+rise,z],tint.set(c).multiplyScalar(1.17))
    if(crown)m.vertex([x,base(x)-rise*.45,z],tint.set(c).multiplyScalar(.34))
    for(let i=0;i<n;i++){
      const a=start+i,b=start+(i+1)%n
      m.i.push(a,a+n,b,b,a+n,b+n,a+n,cap,b+n)
      if(crown)m.i.push(b,cap+1,a)
    }
  }
  // Winding paved path and its contrasting drainage strip. Use the same
  // cross-sections for the dark steel pergola to keep the curve legible.
  function path(plan:Plan[],width:number,c:number,lift:number,pergola=false){
    const p=round(round(plan))
    let previous:Point[]=[]
    for(const [i,[x,z]] of p.entries()){
      const [a,b]=p[Math.max(0,i-1)],[u,v]=p[Math.min(i+1,p.length-1)]
      const length=Math.hypot(u-a,v-b),nx=(b-v)/length,nz=(u-a)/length
      const pt=(d:number,h:number)=>at(x+nx*d,z+nz*d,h)
      const w=width/2
      const next=[pt(-w,lift),pt(w,lift),pt(w+.55,lift),pt(-w-.12,3.35),pt(-w+1.8,3.35)]
      if(i){
        m.quad(previous[0],previous[1],next[1],next[0],c)
        m.quad(previous[1],previous[2],next[2],next[1],0x989993)
        if(pergola){
          beam(previous[3],next[3],.16,.22,iron)
          beam(previous[4],next[4],.13,.14,steel)
        }
      }
      if(pergola){
        if(i%2===0||i===p.length-1)beam(pt(-w-.12,.04),next[3],.16,.16,iron)
        beam(next[3],next[4],.12,.14,steel)
      }
      previous=next
    }
  }

  island([[26,4],[51,4],[54,11],[61,15],[52,22],[38,17]],1.2,grass)
  island([[22,15],[34,23],[50,27],[47,34],[22,34]],.85,0x697f42)
  island([[60,3],[87,1],[108,1],[112,4],[84,6],[66,12]],.85,0x667c3e)
  island([[71,18],[88,11],[114,11],[103,17],[91,22]],1.14,0x698440)
  island([[58,29],[69,20],[81,22],[72,28]],.115,blue)
  island([[78,29],[91,24],[111,17],[124,23],[127,31],[81,33]],.27,0x8eab55)
  island([[59,38],[76,32],[86,37],[86,49],[69,44]],.16,blue)
  island([[130,30],[141,24],[165,23],[175,31],[153,32]],.96,0x788b46)
  island([[145,17],[156,9],[175,3],[188,4],[184,9],[169,8]],.95,0x627c3d)
  island([[163,19],[171,14],[181,16],[178,26]],.34,0x82766c)
  path([[21,10],[34,18],[49,25],[57,24],[71,13],[91,8],[110,8],[132,13],[146,11],[165,1],[191,.1]],3.35,0x796f63,.073)
  path([[65,17],[52,26],[52,36],[62,45],[76,50],[86,53]],3.42,0x8a8274,.09)
  path([[68,17],[79,11],[92,8.5],[108,8.3],[119,10.8]],2.42,0x887f73,.095,true)
  path([[127,24],[147,16],[163,10],[179,8],[184,12]],2.7,0xd3c5b2,.083,true)
  path([[142,31],[155,28],[167,29],[174,31]],1.85,0xa99781,.062,true)
  // The courts beyond the two bridges are higher than the public deck.
  island([[63,-32],[79,-33],[91,-30],[86,-25],[61,-25]],.31,blue,()=>26.22)
  island([[143,-62],[158,-64],[167,-54],[160,-44],[146,-32]],.89,0x71894b,()=>25.66)
  island([[154,-25],[164,-38],[177,-42],[176,-30],[166,-25]],.43,blue,()=>25.66)

  for(const [x,z,y,r,c] of [
    [36,11,23.54,2.1,0x4e703c],[41,14,23.59,1.6,0x728a38],[29,27,23.19,1.8,0x516a37],
    [82,4,23.42,1.75,0x63753a],[88,15,23.39,1.6,0x59793a],[92,16,23.68,1.34,0x87963f],
    [145,28,22.64,1.64,0x608644],[150,27,22.8,1.3,0x688041],[158,28,22.74,1.76,0x5d783d],
    [164,6.9,22.65,1.5,0x718749],[172,5.4,22.75,1.25,0x537742],
    [154,-56,26.06,1.8,0x587238],[150,-48,26.06,1.55,0x7d8f41],
  ]){
    part(x,y+.64,z,.17,2.37,.17,0x675342)
    for(const d of [-1,1]){
      const crown:Plan[]=[]
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3+d
        crown.push([x+r*(.42*d+.79*Math.cos(a)),z+r*.77*Math.sin(a)])
      }
      island(crown,r*1.14,c,()=>y+1.34+d*.33,true)
    }
  }
  // Break the parapets where the real sloping spans meet the park.
  function rail(a:Plan,b:Plan,y=level){
    const [x,z]=a,[u,v]=b,n=Math.ceil(Math.hypot(u-x,v-z)/4.2)
    for(const h of [.19,1.25])beam([x,y(x)+h,z],[u,y(u)+h,v],.11,h===.19?.32:.09,steel)
    for(let i=0;i<=n;i++){
      const p=x+(u-x)*i/n
      part(p,y(p)+.62,z+(v-z)*i/n,.09,1.26,.09,iron)
    }
  }
  for(const [a,b] of [[20,53],[59,93],[93,107],[107,145],[152,198]])rail([a,-1.44],[b,-1.44])
  rail([198,-1.44],[177.4,34.44])
  for(const [a,b] of [[87,93],[93,107],[107,141],[163,177.4]])rail([a,34.44],[b,34.44])
  for(const [a,b,h] of [[20,57,26.22],[61,93,26.22],[107,148,25.66],[154,207,25.66]]){
    rail([a,-22.42],[b,-22.42],()=>h)
  }
  const mesh=m.add(group,material,'Bryga – puistokansi',true)
  if(mesh)mesh.userData.range=650
  return ()=>material.dispose()
}

// The compiler owns all mast positions. Both tracks share each cross-span.
import {Batch,xyz,lerp3} from '../view/mesh.js'

const iron=0x323535,pole=0x546365,collar=0x87908c,glow=0xffe6ba
const level=([x,,z],y)=>[x,y,z]

// The common terminal track and the turnback use centred contact.
export function contactPoint(route,i,clearances){
  const s=i*route.step
  const wave=Math.min(1,Math.max(0,(Math.min(s,route.length-s)-115)/30))*.135*Math.sin(i*.085)
  const p=route.pose(s)
  return xyz(p,wave,clearances?.height(p)??5.5)
}

export function attachment(route,s){
  const u=s/route.step
  const i=Math.floor(u/5)*5,j=Math.min(i+5,route.points.length-1)
  return lerp3(contactPoint(route,i),contactPoint(route,j),(u-i)/(j-i||1))
}

function mast(m,lamps,base,pose,top,median){
  const [x,y,z]=base,p={...pose,x,y,z},h=top-y
  m.post(xyz(p,0,-.14),.143,h+.14,pole,.077,10)
  m.post(xyz(p,0,-.056),.18,.39,iron,.164)
  m.post(xyz(p,0,.325),.169,.05,collar)
  for(const a of [5.92,6.34,6.69,h-.21])m.post(xyz(p,0,a),.116,.074,collar)
  if(median)for(const sign of [-1,1]){
    m.beam(xyz(p,0,h-.37),xyz(p,sign*2.11,h+.05),.091,.10,pole)
    m.axis(p,sign*2.19,h+.034,0,.98,.134,.356,iron)
    lamps.axis(p,sign*2.19,h-.036,0,.793,.02,.271,glow)
  }
}

function suspension(m,lamps,pose,contacts,bases,median){
  const y=Math.max(...contacts.map(p=>p[1]))+.88
  const top=y+(median?3.28:1.08)
  for(const base of bases)mast(m,lamps,base,pose,top,median)
  // Hang from the actual straight span even where the tracks curve apart.
  const hang=(pt,a,b)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2]
    const t=((pt[0]-a[0])*dx+(pt[2]-a[2])*dz)/(dx*dx+dz*dz)
    m.beam(pt,lerp3(a,b,t),.032,.032,iron)
  }
  if(bases.length===2){
    const [a,b]=bases.map(p=>level(p,y))
    m.wire(a,b,.022,iron)
    for(const base of bases)m.wire(level(base,top-.12),lerp3(a,b,.5),.015,collar)
    for(const pt of contacts)hang(pt,a,b)
  }else if(bases.length===1){
    const [base]=bases
    const distance=p=>Math.hypot(p[0]-base[0],p[2]-base[2])
    const far=contacts.reduce((a,b)=>distance(a)>distance(b)?a:b)
    for(const pt of median?contacts:[far]){
      const tip=level(pt,y)
      m.beam(level(base,y),tip,.077,.091,pole)
      m.beam(level(base,y+.94),tip,.043,.044,collar)
    }
    for(const pt of contacts)hang(pt,level(base,y),level(median?pt:far,y))
  }else{
    // Existing street suspension on the central loop.
    const centre=level(contacts[0],y)
    for(const sign of [-1,1])m.wire(xyz(pose,sign*24,8.05),centre,.018,iron)
    for(const pt of contacts){
      const offset=(pt[2]-centre[2])*pose.tx-(pt[0]-centre[0])*pose.tz
      hang(pt,centre,xyz(pose,offset<0?-24:24,8.05))
    }
  }
}

export function buildSupports(routes,records,block,layer,finish,lights,network,clearances,defer){
  const point=network&&networkWires(routes,network,block,layer,finish,clearances,defer)
  // Resolve the shared contact points and collision bases once. Only the
  // expanded render meshes can leave the scene.
  function supports(mid,parts){
    if(!parts.length)return
    function build(emit){
      const m=new Batch(),lamps=new Batch()
      for(const [pose,contacts,bases,median] of parts)suspension(m,lamps,pose,contacts,bases,median)
      emit(m.mesh(finish,'traction poles',true),layer,mid,735)
      emit(lamps.mesh(lights,'pole lights'),layer,mid,580)
    }
    if(defer)defer(mid,735,build)
    else build(block)
  }
  const fwd=routes['12-0'],back=routes['12-1'],poleMap=[]
  // Older RC files still load with running wire. Re-bake for audited supports.
  for(let i=0;i<records?.length;){
    const parts=[],rows=records.slice(i,i+8)
    while((rows.at(-1).s==null)!==(rows[0].s==null))rows.pop()
    i+=rows.length
    const centre=rows[Math.floor(rows.length/2)]
    const mid=centre.s==null?back.pose(centre.reverse):fwd.pose(centre.s)
    for(const {s,reverse,bases,median} of rows){
      const pose=s==null?back.pose(reverse):fwd.pose(s)
      const points=[]
      if(s!=null)points.push(point?point(fwd.key,s):attachment(fwd,s))
      if(reverse!=null){
        const q=point?point(back.key,reverse):attachment(back,reverse)
        if(!point||!points.length||Math.hypot(points[0][0]-q[0],points[0][2]-q[2])>.25)points.push(q)
      }
      parts.push([pose,points,bases,median])
      poleMap.push(...bases)
    }
    supports(mid,parts)
  }
  if(network){
    // Group by physical position. A shared section may skip several kilometres.
    for(let i=0;i<network.rows.length;){
      const parts=[]
      const poseOf=({contacts:[[key,s]]})=>routes[key].pose(s)
      const mid=poseOf(network.rows[i])
      while(i<network.rows.length){
        const row=network.rows[i],pose=poseOf(row)
        if(Math.hypot(pose.x-mid.x,pose.z-mid.z)>150)break
        if(clearances?.covered(pose)){i++;continue}
        const contacts=row.contacts.map(([key,s])=>point(key,s))
        parts.push([pose,contacts,row.bases,row.median])
        poleMap.push(...row.bases)
        i++
      }
      supports(mid,parts)
    }
  }
  return poleMap
}

// Keep queued wire batches independent of the temporary route lookup curves.
function wires(mid,segments,block,layer,finish,defer){
  if(!segments.length)return
  function build(emit){
    const lines=new Batch()
    const high=([x,y,z],j)=>[x,y+.39+.16*Math.cos(j/37*Math.PI*2),z]
    for(const [a,b,i,j,messenger] of segments){
      lines.wire(a,b,.016,0x393d3b)
      if(!messenger)continue
      const u=high(a,i)
      lines.wire(u,high(b,j),.012,iron)
      if(i%10===0)lines.beam(a,u,.016,.016,pole)
    }
    emit(lines.mesh(finish,'contact wire'),layer,mid,472)
  }
  if(defer)defer(mid,472,build)
  else build(block)
}

// The compiler stores distances, including fractional joins and reversed runs.
// Snap a branch to the owner's rendered chord, including its lateral stagger.
export function networkWires(routes,network,block,layer,finish,clearances,defer){
  const curves=new Map()
  function point(key,s){
    for(const [a,b,owner,c,d] of network.shared[key]){
      if(a<=s&&s<=b)return point(owner,c+(s-a)/(b-a)*(d-c))
    }
    const curve=curves.get(key)
    let lo=0,hi=curve.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(curve[mid].s<=s)lo=mid
      else hi=mid
    }
    const a=curve[lo],b=curve[hi]
    return lerp3(a.p,b.p,(s-a.s)/(b.s-a.s))
  }
  // The compiler emits each owner before its shared branches, including empty runs.
  for(const [key,runs] of Object.entries(network.shared)){
    const route=routes[key],n=route.points.length-1
    const curve=[]
    curves.set(key,curve)
    const edges=new Map()
    for(const [a,b,owner,c,d] of runs){
      edges.set(Math.round(a/route.step),point(owner,c))
      edges.set(Math.round(b/route.step),point(owner,d))
    }
    const indices=new Set([n,...edges.keys()])
    for(let i=0;i<n;i+=5)indices.add(i)
    let segments=[],start=0
    for(const i of [...indices].sort((a,b)=>a-b)){
      const s=i*route.step,p=edges.get(i)??contactPoint(route,i,clearances)
      const prev=curve.at(-1)
      curve.push({s,p,i})
      if(!prev)continue
      const mid=(s+prev.s)/2
      if(!runs.some(([a,b])=>a<=mid&&mid<=b)){
        const messenger=key==='12-0'?prev.i>1590:key==='12-1'?prev.i<4900:true
        segments.push([prev.p,p,prev.i,i,messenger&&!clearances?.covered(route.pose(s))&&!clearances?.covered(route.pose(prev.s))])
      }
      if(i-start>=185||i===n){
        wires(route.pose((start+i)*route.step/2),segments,block,layer,finish,defer)
        segments=[]
        start=i
      }
    }
  }
  return point
}

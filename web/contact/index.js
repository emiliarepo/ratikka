// The compiler owns all mast positions. Both tracks share each cross-span.
import {Batch,xyz,lerp3} from '../view/mesh.js'

const iron=0x323535,pole=0x546365,collar=0x87908c,glow=0xffe6ba
const level=([x,,z],y)=>[x,y,z]

// The common terminal track and the turnback use centred contact.
export function contactPoint(route,i){
  const s=i*route.step
  const wave=Math.min(1,Math.max(0,(Math.min(s,route.length-s)-115)/30))*.135*Math.sin(i*.085)
  return xyz(route.pose(s),wave,5.5)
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

export function buildSupports(routes,records,block,layer,finish,lights){
  const fwd=routes['12-0'],back=routes['12-1'],poleMap=[]
  // Older RC files still load with running wire. Re-bake for audited supports.
  for(let i=0;i<records?.length;){
    const m=new Batch(),lamps=new Batch(),rows=records.slice(i,i+8)
    while((rows.at(-1).s==null)!==(rows[0].s==null))rows.pop()
    i+=rows.length
    const centre=rows[Math.floor(rows.length/2)]
    const mid=centre.s==null?back.pose(centre.reverse):fwd.pose(centre.s)
    for(const {s,reverse,bases,median} of rows){
      const pose=s==null?back.pose(reverse):fwd.pose(s)
      const points=[]
      if(s!=null)points.push(attachment(fwd,s))
      if(reverse!=null)points.push(attachment(back,reverse))
      suspension(m,lamps,pose,points,bases,median)
      poleMap.push(...bases)
    }
    block(m.mesh(finish,'traction poles',true),layer,mid,735)
    block(lamps.mesh(lights,'pole lights'),layer,mid,580)
  }
  return poleMap
}

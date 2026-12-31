export interface Eye {x:number;y:number;z:number}

/** How far from a mouth or a hall the tunnel behind it may still be in view. */
export const MOUTH=300,HALL=40
/** A camera beside a train stays this close to the track, under the lining. */
const SIDE=9,ABOVE=9

/** Whether the eye is in, or right beside, the stretch of tunnel between two points of its track. */
export function inBore(eye:Eye,a:Eye,b:Eye){
  const dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz||1
  const t=Math.min(1,Math.max(0,((eye.x-a.x)*dx+(eye.z-a.z)*dz)/l2)),h=eye.y-a.y-t*(b.y-a.y)
  return h>-2&&h<ABOVE&&Math.hypot(a.x+t*dx-eye.x,a.z+t*dz-eye.z)<SIDE
}

/** An open end of a tunnel, and a point of the track further in. */
export interface Mouth {at:Eye;inner:Eye}

/** Whether the open end can be in view. An eye in the rock behind it only sees the lining's outside. */
export function facesMouth(eye:Eye,{at,inner}:Mouth,buried:boolean){
  const x=eye.x-at.x,z=eye.z-at.z,away=Math.hypot(x,z)
  return away<MOUTH&&(!buried||away<HALL||x*(inner.x-at.x)+z*(inner.z-at.z)<0)
}

type Path=readonly (readonly [number,number,number])[]
export const eyeAt=([x,y,z]:Path[number]):Eye=>({x,y,z})

/** Where an eye can see into tunnels under the ground, given as track points a few metres apart. */
export function tunnelSight(bores:readonly Path[],mouths:readonly Mouth[],halls:readonly Path[]){
  const near=(path:Path,{x,z}:Pick<Eye,'x'|'z'>,reach:number)=>path.some(p=>Math.hypot(p[0]-x,p[2]-z)<reach)
  return {
    open(eye:Eye,buried:boolean){
      if(mouths.some(m=>facesMouth(eye,m,buried)))return true
      return buried&&(halls.some(h=>near(h,eye,HALL+14))||bores.some(path=>path.some((p,i)=>
        i>0&&Math.abs(p[0]-eye.x)<30&&Math.abs(p[2]-eye.z)<30&&inBore(eye,eyeAt(path[i-1]),eyeAt(p)))))
    },
    /** Whether a point of the track is under a tunnel or hall roof. */
    within(at:Pick<Eye,'x'|'z'>){return [...bores,...halls].some(path=>near(path,at,14))}
  }
}

/** Half the width of the widest hall with tracks, and the height that a roof over them leaves an eye. */
const HALF=12,TALL=6
/** Metres from a mouth that still count. */
const FAR=60
/** Whether an eye is under one of these roofs, each given by the middle of the track or the hall that it covers. A roof ends at its
 * mouth, and what crosses above it lies in the open. */
export function underRoof(roofs:readonly Path[]){
  const spans=roofs.map(path=>{
    const [x,z]=[0,2].map(k=>path.map(p=>p[k]))
    return {path,x0:Math.min(...x)-HALF,x1:Math.max(...x)+HALF,z0:Math.min(...z)-HALF,z1:Math.max(...z)+HALF}
  })
  return ({x,y,z}:Eye)=>spans.some(({path,x0,x1,z0,z1})=>{
    if(x<x0||x>x1||z<z0||z>z1)return false
    // The nearest piece decides, or the one before the last would reach out of the mouth.
    let near=HALF,under=false
    for(let i=1;i<path.length;i++){
      const [ax,ay,az]=path[i-1],[bx,by,bz]=path[i],dx=bx-ax,dz=bz-az,along=((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)
      const t=Math.min(1,Math.max(0,along)),h=y-ay-t*(by-ay),away=Math.hypot(ax+t*dx-x,az+t*dz-z)
      if(away>=near)continue
      near=away
      under=h>-2&&h<TALL&&!(i===1&&along<0)&&!(i===path.length-1&&along>1)
    }
    return under
  })
}

/** How many metres a place lies inside the nearest mouth of these roofs, and below zero how far outside one it is, down to -`FAR`. Along a straight
 * track it grows evenly, so what lies between two places can be read between their numbers. Where one roof goes on into the next there is no mouth. */
export function depthUnder(roofs:readonly Path[]){
  const lines=roofs.filter(path=>path.length>1).map(path=>{
    const at=[0]
    for(let i=1;i<path.length;i++)at.push(at[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][2]-path[i-1][2]))
    return {path,at,open:[true,true]}
  })
  const covered=underRoof(roofs)
  for(const {path,open} of lines)for(const end of [0,1]){
    const p=path[end?path.length-1:0],q=path[end?path.length-2:1],l=Math.hypot(p[0]-q[0],p[2]-q[2])||1
    open[end]=!covered({x:p[0]+(p[0]-q[0])/l*3,y:p[1],z:p[2]+(p[2]-q[2])/l*3})
  }
  return ({x,y,z}:Eye)=>{
    let deep=-FAR
    for(const {path,at,open} of lines){
      let near=HALF,found=-FAR
      for(let i=1;i<path.length;i++){
        const [ax,ay,az]=path[i-1],[bx,by,bz]=path[i],l=at[i]-at[i-1]||1,dx=(bx-ax)/l,dz=(bz-az)/l
        const s=(x-ax)*dx+(z-az)*dz,first=i===1&&s<0,last=i===path.length-1&&s>l
        if(first&&!open[0]||last&&!open[1])continue
        const t=first||last?s:Math.min(l,Math.max(0,s)),away=Math.hypot(ax+t*dx-x,az+t*dz-z),h=y-ay-(by-ay)*t/l
        if(away>=near||h<=-2||h>=TALL)continue
        near=away
        found=Math.min(open[0]?at[i-1]+t:FAR,open[1]?at[at.length-1]-at[i-1]-t:FAR)
      }
      deep=Math.max(deep,found)
    }
    return Math.min(FAR,deep)
  }
}

/** One open end of a passage through a house. */
export interface Mouth {
  /** The middle of the opening in metres, and the direction along the wall. The street lies towards (-dz, dx), as `frame` has it. */
  readonly x:number;readonly z:number;readonly dx:number;readonly dz:number
  readonly width:number
}
/** A passage at street level: the height of its flat ceiling and its open ends. */
export interface Gateway {
  readonly ceiling:number;readonly mouths:readonly Mouth[]
  /** How far a point lies from the first mouth, towards the second or straight in. */
  readonly along:(x:number,z:number)=>number
  /** Metres between the two ends. A passage with one end counts as very long. */
  readonly length:number
  /** How far a point lies to the side of the middle of the passage. */
  readonly across:(x:number,z:number)=>number
  /** Where its lamps hang, in plan. */
  readonly lamps:readonly (readonly [x:number,z:number])[]
}
/** A passage longer than this has only one end. Its lamp hangs `FIRST_LAMP` metres behind that. */
export const ONE_END=90,FIRST_LAMP=3
/** One lamp lights about this many metres of a passage. */
export const LAMP_EVERY=8
const lampsAlong=(length:number)=>{
  if(length>ONE_END)return [FIRST_LAMP]
  const count=Math.max(1,Math.round(length/LAMP_EVERY))
  return Array.from({length:count},(_,i)=>length*(i+.5)/count)
}

type Solid=ArrayLike<number>
interface Edge {readonly a:number;readonly b:number}
/** Metres from the ground floor of a house to the ceiling of a passage. The ground of a passage may lie below or above that floor. */
const LOW=1,HIGH=9
/** Centimetres that a wall may miss the edge of a ceiling by. */
const OFF=3

/** The flat ceilings low in a house, in pieces that hang together. Rows of triangles, in the order of `tri`. */
function ceilings(tri:Solid,base:number){
  const flat:number[]=[]
  for(let q=0;q<tri.length;q+=9){
    const y=tri[q+1]
    if(tri[q+4]!==y||tri[q+7]!==y||y<(base+LOW)*100||y>(base+HIGH)*100)continue
    // It looks down.
    if((tri[q+5]-tri[q+2])*(tri[q+6]-tri[q])-(tri[q+3]-tri[q])*(tri[q+8]-tri[q+2])<0)flat.push(q)
  }
  return flat
}

/** Whether a wall of the house stands on a point in plan at a height, all in centimetres. */
function stands(tri:Solid,walls:readonly number[],x:number,y:number,z:number){
  return walls.some(q=>{
    if(y<Math.min(tri[q+1],tri[q+4],tri[q+7])||y>Math.max(tri[q+1],tri[q+4],tri[q+7]))return false
    // The part of the triangle at this height is a line.
    const cut:number[]=[]
    for(let i=0;i<9;i+=3){
      const a=q+i,b=q+(i+3)%9,s=(y-tri[a+1])/(tri[b+1]-tri[a+1])
      if(s>=0&&s<=1)cut.push(tri[a]+(tri[b]-tri[a])*s,tri[a+2]+(tri[b+2]-tri[a+2])*s)
    }
    for(let i=0;i+3<cut.length;i+=2){
      const u=cut[i+2]-cut[i],v=cut[i+3]-cut[i+1],l=u*u+v*v
      const t=l?Math.max(0,Math.min(1,((x-cut[i])*u+(z-cut[i+1])*v)/l)):0
      if(Math.hypot(cut[i]+u*t-x,cut[i+1]+v*t-z)<OFF)return true
    }
    return false
  })
}

/** Passages through a house, from its shape alone. `tri` holds centimetres and `base` the height of the ground floor in metres.
 * A passage is a flat ceiling with walls along it and an end where the wall goes on only above. The back of a roof
 * or a canopy has no walls, and a bay window has no open end. */
export function gateways(tri:Solid,base:number):Gateway[]{
  const flat=ceilings(tri,base)
  if(!flat.length)return []
  const walls:number[]=[]
  for(let q=0;q<tri.length;q+=9){
    const ux=tri[q+3]-tri[q],uy=tri[q+4]-tri[q+1],uz=tri[q+5]-tri[q+2],vx=tri[q+6]-tri[q],vy=tri[q+7]-tri[q+1],vz=tri[q+8]-tri[q+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    if(ny*ny<.09*(nx*nx+nz*nz)&&Math.min(tri[q+1],tri[q+4],tri[q+7])<(base+HIGH+1)*100)walls.push(q)
  }
  // Edges that two triangles share lie inside the ceiling. The others are its rim.
  const seen=new Map<string,{q:number;edge:Edge;more:boolean}>(),group=new Map(flat.map(q=>[q,q]))
  const root=(q:number):number=>{const up=group.get(q)??q;return up===q?q:root(up)}
  for(const q of flat)for(let i=0;i<9;i+=3){
    const a=q+i,b=q+(i+3)%9,ends=[`${tri[a]},${tri[a+1]},${tri[a+2]}`,`${tri[b]},${tri[b+1]},${tri[b+2]}`].sort().join('|'),old=seen.get(ends)
    if(old){old.more=true;group.set(root(q),root(old.q))}
    else seen.set(ends,{q,edge:{a,b},more:false})
  }
  const rims=new Map<number,Edge[]>()
  for(const {q,edge,more} of seen.values())if(!more){
    const g=root(q),list=rims.get(g)
    if(list)list.push(edge)
    else rims.set(g,[edge])
  }
  const out:Gateway[]=[]
  for(const [q,rim] of rims){
    const y=tri[q+1],mouths:Mouth[]=[]
    let lined=0
    const open=rim.filter(({a,b})=>{
      const x=(tri[a]+tri[b])/2,z=(tri[a+2]+tri[b+2])/2
      if(stands(tri,walls,x,y-40,z)){
        lined+=Math.hypot(tri[a]-tri[b],tri[a+2]-tri[b+2])
        return false
      }
      return stands(tri,walls,x,y+25,z)
    })
    // A bend in the front cuts a mouth in two, and so do the corners of the triangles.
    while(open.length){
      const {a,b}=open[0],l=Math.hypot(tri[b]-tri[a],tri[b+2]-tri[a+2])||1,u=(tri[b]-tri[a])/l,v=(tri[b+2]-tri[a+2])/l
      let lo=0,hi=0
      for(let i=open.length-1;i>=0;i--){
        const ends=[open[i].a,open[i].b].map(p=>[(tri[p]-tri[a])*u+(tri[p+2]-tri[a+2])*v,Math.abs((tri[p]-tri[a])*v-(tri[p+2]-tri[a+2])*u)])
        if(i&&ends.some(([,off])=>off>OFF*2))continue
        lo=Math.min(lo,ends[0][0],ends[1][0]);hi=Math.max(hi,ends[0][0],ends[1][0])
        open.splice(i,1)
      }
      // Seen from outside, the ceiling lies behind the wall. A triangle that looks down winds the same way at every edge.
      if(hi-lo>120&&hi-lo<1100)mouths.push({x:(tri[a]+u*(lo+hi)/2)/100,z:(tri[a+2]+v*(lo+hi)/2)/100,dx:-u,dz:-v,width:(hi-lo)/100})
    }
    if(!mouths.length||lined<100)continue
    const [{x,z,dx,dz},end]=mouths,length=end?Math.hypot(end.x-x,end.z-z):99
    const u=end?(end.x-x)/length:dz,v=end?(end.z-z)/length:-dx
    out.push({ceiling:y/100,mouths,length,along:(a,c)=>(a-x)*u+(c-z)*v,across:(a,c)=>(c-z)*u-(a-x)*v,
      lamps:lampsAlong(length).map(s=>[x+u*s,z+v*s] as const)})
  }
  return out
}

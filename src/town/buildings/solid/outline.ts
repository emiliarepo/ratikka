// The footprint that every choice about a plain building is made from. The
// skyline stores an outline simplified by 1.35 m and rounded to 10 cm, so the
// near tile derives the same one before it chooses. Lengths are tile-local
// centimetres unless noted.
export type Ring=readonly (readonly [number,number])[]
export type Occupied=(x:number,z:number)=>boolean
export interface Edge {
  readonly start:number;readonly end:number
  readonly x:number;readonly z:number;readonly a:number;readonly c:number
  readonly nx:number;readonly nz:number;readonly length:number
  readonly party:boolean
}
export interface Frame {
  // u runs along the ridge, v across it.
  readonly dx:number;readonly dz:number;readonly u:number;readonly v:number
  readonly length:number;readonly width:number
  // Share of the boundary within 15 degrees of the frame.
  readonly square:number
}
export interface Outline extends Frame {
  readonly area:number;readonly edges:readonly Edge[]
  // The footprint has several separate parts.
  readonly parts?:boolean
}
// A wing leaves one side of the main ridge at a right angle. Its u is measured
// from the origin, like the centre of the frame.
export interface Wing {readonly u:number;readonly side:1|-1;readonly half:number}
export interface Plan {readonly frame:Frame;readonly wings:readonly Wing[]}

const cross=(p:Ring[number],q:Ring[number],r:Ring[number])=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
function away(q:Ring[number],a:Ring[number],b:Ring[number]){
  const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz
  const t=l?Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dz)/l)):0
  return Math.hypot(a[0]+t*dx-q[0],a[1]+t*dz-q[1])
}

// Follow the compiler's topology-preserving simplification in metres.
export function simplify(ring:Ring,tolerance=1.35):Ring{
  const [head]=ring,last=ring[ring.length-1]
  const open=ring.length>1&&head[0]===last[0]&&head[1]===last[1]?ring.slice(0,-1):ring
  const p=[...open,open[0]],n=open.length,kept=[0]
  const visit=(i:number,j:number,depth:number)=>{
    if(i+1===j){kept.push(j);return}
    let far=i,most=-1
    for(let k=i+1;k<j;k++){
      const d=away(p[k],p[i],p[j])
      if(d>most){most=d;far=k}
    }
    let flat=most<=tolerance&&!(kept.length<4&&depth+1<4)
    // The shortcut may not cross another wall.
    for(let k=0;flat&&k<n;k++)if(k<i||k>=j)
      flat=!(cross(p[i],p[j],p[k])*cross(p[i],p[j],p[k+1])<0&&cross(p[k],p[k+1],p[i])*cross(p[k],p[k+1],p[j])<0)
    if(flat){kept.push(j);return}
    visit(i,far,depth+1);visit(far,j,depth+1)
  }
  visit(0,n,1)
  const out=kept.slice(0,-1).map(k=>p[k])
  if(out.length>=4&&away(out[0],out[out.length-1],out[1])<=tolerance)out.shift()
  return out.map(([x,z])=>[Math.round(x*10)/10,Math.round(z*10)/10] as const)
}

export function ringArea(ring:Ring){
  let sum=0
  ring.forEach(([x,z],i)=>{const [a,c]=ring[(i+1)%ring.length];sum+=x*c-a*z})
  return Math.abs(sum/2)
}

export function frame(edges:readonly Edge[]):Frame{
  let longest=edges[0]
  for(const e of edges)if(e.length>longest.length)longest=e
  let dx=(longest.a-longest.x)/longest.length,dz=(longest.c-longest.z)/longest.length
  let along=0,total=0,partyU=0,partyV=0
  for(const e of edges){
    const cos=Math.abs(e.nx*dx+e.nz*dz)
    total+=e.length
    if(cos<.26||cos>.966)along+=e.length
    if(e.party){if(cos>.7)partyU+=e.length;else partyV+=e.length}
  }
  const {length,width}=extent(edges,dx,dz)
  // A ridge follows the longer side, or runs through the shared walls of a row.
  if(partyU===partyV?width>length:partyV>partyU)[dx,dz]=[-dz,dx]
  return {...extent(edges,dx,dz),square:along/total}
}

function extent(edges:readonly Edge[],dx:number,dz:number){
  const e=[Infinity,-Infinity,Infinity,-Infinity]
  for(const {x,z} of edges){
    const u=x*dx+z*dz,v=z*dx-x*dz
    e[0]=Math.min(e[0],u);e[1]=Math.max(e[1],u);e[2]=Math.min(e[2],v);e[3]=Math.max(e[3],v)
  }
  return {dx,dz,u:(e[0]+e[1])/2,v:(e[2]+e[3])/2,length:e[1]-e[0],width:e[3]-e[2]}
}

// Lay the frame of a detailed footprint along the ridge chosen for its outline.
export function along(edges:readonly Edge[],own:Frame,chosen:Frame):Frame{
  const {dx,dz}=own
  return Math.abs(dx*chosen.dx+dz*chosen.dz)>.7?own:{...extent(edges,-dz,dx),square:own.square}
}

export function outline(ring:Ring,x:number,z:number,occupied:Occupied):Outline{
  const p=ring.map(([a,c])=>[Math.round((a-x)*100),Math.round((c-z)*100)] as const)
  let turn=0
  p.forEach(([a,c],i)=>{const [b,d]=p[(i+1)%p.length];turn+=a*d-b*c})
  const edges:Edge[]=[]
  p.forEach(([a,c],i)=>{
    const end=(i+1)%p.length,[b,d]=p[end],length=Math.hypot(b-a,d-c)
    if(!length)return
    const s=Math.sign(turn)/length,nx=(d-c)*s,nz=(a-b)*s
    edges.push({start:i,end,x:a,z:c,a:b,c:d,nx,nz,length,party:occupied((a+b)/2+nx*70,(c+d)/2+nz*70)})
  })
  return {...frame(edges),area:Math.abs(turn/2),edges}
}

function levels(values:number[]){
  values.sort((a,b)=>a-b)
  const groups:number[][]=[]
  for(const v of values){
    const last=groups[groups.length-1]
    if(last&&v-last[0]<70)last.push(v)
    else groups.push([v])
  }
  return groups.map(g=>(g[0]+g[g.length-1])/2)
}

// Read an L, T or U shaped house as one main ridge with wings. Returns nothing
// for a plain rectangle or for a shape that a few wings cannot cover.
export function wings(shape:Outline):Plan|undefined{
  const {edges,area}=shape
  if(edges.length<6||edges.length>40||shape.square<.75||edges.some(e=>e.party))return
  const {dx,dz}=shape
  const at=edges.map(e=>({u:e.x*dx+e.z*dz,v:e.z*dx-e.x*dz,a:e.a*dx+e.c*dz,c:e.c*dx-e.a*dz}))
  const us=levels(at.map(e=>e.u)),vs=levels(at.map(e=>e.v)),n=us.length-1,m=vs.length-1
  if(n<1||m<1||n>9||m>9||n*m<2)return
  const cell=Array.from({length:n},(_,i)=>Array.from({length:m},(_,k)=>{
    const u=(us[i]+us[i+1])/2,v=(vs[k]+vs[k+1])/2
    let hit=false
    for(const e of at)if((e.v>v)!==(e.c>v)&&u<(e.a-e.u)*(v-e.v)/(e.c-e.v)+e.u)hit=!hit
    return hit
  }))
  const filled=(i:number,j:number,k:number,l:number)=>{
    for(let a=i;a<j;a++)for(let b=k;b<l;b++)if(!cell[a][b])return false
    return true
  }
  let best:[number,number,number,number]|undefined,most=0
  for(let i=0;i<n;i++)for(let j=i+1;j<=n;j++)for(let k=0;k<m;k++)for(let l=k+1;l<=m;l++){
    const size=(us[j]-us[i])*(vs[l]-vs[k])
    if(size>most+1&&filled(i,j,k,l)){most=size;best=[i,j,k,l]}
  }
  if(!best)return
  const [i,j,k,l]=best,turned=vs[l]-vs[k]>us[j]-us[i]
  // From here s counts cells along the main ridge and t across it.
  const S=turned?vs:us,T=turned?us:vs,inside=(s:number,t:number)=>(turned?cell[t]?.[s]:cell[s]?.[t])??false
  const [s0,s1,t0,t1]=turned?[k,l,i,j]:[i,j,k,l]
  const width=T[t1]-T[t0],found:Wing[]=[]
  let covered=most
  for(const side of [-1,1] as const){
    const edge=side<0?t0-1:t1
    for(let a=0;a<S.length-1;a++){
      if(!inside(a,edge)||a&&inside(a-1,edge))continue
      let b=a+1
      while(b<S.length-1&&inside(b,edge))b++
      const low=Math.max(a,s0),high=Math.min(b,s1)
      if(high<=low)continue
      let end=edge
      const solid=(t:number)=>{for(let s=low;s<high;s++)if(!inside(s,t))return false;return true}
      while(solid(end+side))end+=side
      const span=S[high]-S[low],depth=side<0?T[t0]-T[end]:T[end+1]-T[t1]
      if(span<280||depth<150||span>width*1.3)continue
      covered+=span*depth
      // Across a turned frame the v axis points the other way.
      found.push({u:(S[low]+S[high])/2,side:turned?(side<0?1:-1):side,half:span/2})
    }
  }
  if(!found.length||found.length>4||covered<area*.86||width<300)return
  const u=(S[s0]+S[s1])/2,v=(T[t0]+T[t1])/2
  return {wings:found,frame:turned?
    {dx:-dz,dz:dx,u,v:-v,length:S[s1]-S[s0],width,square:shape.square}:
    {dx,dz,u,v,length:S[s1]-S[s0],width,square:shape.square}}
}

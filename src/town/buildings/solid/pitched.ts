import {frame,type Edge,type Frame,type Occupied,type Outline,type Wing} from './outline.js'

// Turn the flat cap of an extruded footprint into a pitched roof. The packed
// top becomes the ridge and the walls drop to the eaves, so the footprint and
// the overall height stay as compiled. Coordinates are tile-local centimetres.

export interface Cap extends Outline {
  readonly top:number;readonly sill:number
  readonly triangles:readonly number[]
}
export interface RoofShape {rise:number;hip:boolean;overhang:number;wings?:readonly Wing[]}
export interface PitchedRoof {
  readonly walls:Int32Array<ArrayBuffer>
  readonly roof:Int32Array<ArrayBuffer>
  readonly fascia:Int32Array<ArrayBuffer>
}
type Tri=Int16Array|Int32Array
const nowhere:Occupied=()=>false
// One exact number for a pair of centimetre coordinates.
const place=(x:number,z:number)=>(x+1048576)*2097152+z+1048576

// Read the outline back from the cap instead of the registry ring, which is
// rounded separately. Returns nothing unless the mesh is a plain prism.
export function readCap(tri:Tri,occupied:Occupied=nowhere):Cap|undefined{
  let top=-Infinity,sill=Infinity
  // Walls cut back to a neighbour's roof start higher, so take the lowest foot.
  for(let i=1;i<tri.length;i+=3){top=Math.max(top,tri[i]);sill=Math.min(sill,tri[i])}
  const triangles:number[]=[],open=new Map<number,number>(),corners=new Map<number,number>()
  const vertex=(x:number,z:number)=>{
    const key=place(x,z),known=corners.get(key)
    if(known!==undefined)return known
    corners.set(key,corners.size)
    return corners.size-1
  }
  let area=0
  for(let q=0;q<tri.length;q+=9){
    if(tri[q+1]!==top||tri[q+4]!==top||tri[q+7]!==top)continue
    const double=(tri[q+3]-tri[q])*(tri[q+8]-tri[q+2])-(tri[q+5]-tri[q+2])*(tri[q+6]-tri[q])
    if(!double)continue
    triangles.push(q)
    area+=Math.abs(double)/2
    // An edge used in both directions is an interior diagonal.
    for(let j=0;j<9;j+=3){
      const s=vertex(tri[q+j],tri[q+j+2]),e=q+(j+3)%9,t=vertex(tri[e],tri[e+2])
      if(!open.delete(t*4096+s))open.set(s*4096+t,q+j)
    }
  }
  if(!triangles.length||open.size<3||corners.size>4096||!(top-sill>200))return
  const edges:Edge[]=[]
  for(const [key,at] of open.entries()){
    const q=at-at%9,j=at%9,e=q+(j+3)%9,o=q+(j+6)%9
    const x=tri[at],z=tri[at+2],a=tri[e],c=tri[e+2],length=Math.hypot(a-x,c-z)
    let nx=(c-z)/length,nz=(x-a)/length
    if((tri[o]-x)*nx+(tri[o+2]-z)*nz>0){nx=-nx;nz=-nz}
    edges.push({start:Math.floor(key/4096),end:key%4096,x,z,a,c,nx,nz,length,
      party:occupied((x+a)/2+nx*70,(z+c)/2+nz*70)})
  }
  return {...frame(edges),area,top,sill,triangles,edges}
}

type Point=[x:number,y:number,z:number]
// A crease is the vertical plane x*a+z*c=d.
type Crease=[a:number,c:number,d:number]

function split(source:Point[][],[a,c,d]:Crease){
  const result:Point[][]=[]
  for(const face of source){
    const side=face.map(p=>p[0]*a+p[2]*c-d)
    if(!(Math.min(...side)<-.6&&Math.max(...side)>.6)){result.push(face);continue}
    const low:Point[]=[],high:Point[]=[]
    for(let i=0;i<face.length;i++){
      const j=(i+1)%face.length,p=face[i],q=face[j],s=side[i],t=side[j]
      if(s<=0)low.push(p)
      if(s>=0)high.push(p)
      if(s*t<0){
        const f=s/(s-t),m:Point=[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f]
        low.push(m);high.push(m)
      }
    }
    if(low.length>2)result.push(low)
    if(high.length>2)result.push(high)
  }
  return result
}

function pack(faces:readonly Point[][]){
  const out:number[]=[]
  for(const face of faces)for(let i=2;i<face.length;i++){
    const p=face[0],q=face[i-1],r=face[i],round=Math.round
    const x=round(p[0]),y=round(p[1]),z=round(p[2]),a=round(q[0]),b=round(q[1]),c=round(q[2])
    const d=round(r[0]),e=round(r[1]),f=round(r[2])
    if((b-y)*(f-z)!==(c-z)*(e-y)||(c-z)*(d-x)!==(a-x)*(f-z)||(a-x)*(e-y)!==(b-y)*(d-x))
      out.push(x,y,z,a,b,c,d,e,f)
  }
  return new Int32Array(out)
}

// Heights come from the frame of the roof, which may cover only the main body
// of a house with wings. Everything else follows the footprint itself.
export function pitch(tri:Tri,cap:Cap,{rise,hip,overhang,wings=[]}:RoofShape,body:Frame=cap):PitchedRoof{
  const {top,sill}=cap,{dx,dz}=body,half=body.width/2,slope=rise/half,run=body.length/2-half
  // A narrow wing keeps the main slope, so its ridge meets the roof lower down.
  const branches=wings.map(w=>({...w,fall:Math.min(slope,rise/w.half)}))
  const lowest=top-rise-slope*(overhang+140)
  const height=(x:number,z:number)=>{
    const u=x*dx+z*dz,v=z*dx-x*dz-body.v
    let y=top-slope*Math.max(Math.abs(v),hip?Math.abs(u-body.u)-run:0)
    for(const w of branches)if(v*w.side>0)y=Math.max(y,top-rise+w.fall*(w.half-Math.abs(u-w.u)))
    return Math.max(y,lowest)
  }
  const creases:Crease[]=[[-dz,dx,body.v]]
  if(hip)for(const s of [-1,1])for(const t of [-1,1])
    creases.push([s*dx-t*-dz,s*dz-t*dx,run+s*body.u-t*body.v])
  const middle=(face:Point[],x:number,z:number)=>face.reduce((sum,p)=>sum+p[0]*x+p[2]*z,0)/face.length
  const cut=(face:Point[])=>{
    let faces=creases.reduce(split,[face])
    for(const {side,u:at,half:reach,fall} of branches)faces=faces.flatMap(part=>{
      if((middle(part,-dz,dx)-body.v)*side<=0)return [part]
      // One ridge, then the valley where each slope meets the main roof.
      return split([part],[dx,dz,at]).flatMap(piece=>{
        const s=middle(piece,dx,dz)>at?1:-1,l=Math.hypot(fall,slope),a=fall*s/l,c=-slope*side/l
        return split([piece],[a*dx-c*dz,a*dz+c*dx,a*at+c*body.v+(fall*reach-rise)/l])
      })
    })
    return faces
  }

  // Push each corner out along both adjoining walls. Shared walls stay put.
  const before=new Map<number,Edge>(),moved=new Map<number,[number,number]>()
  for(const e of cap.edges)before.set(e.end,e)
  for(const f of cap.edges){
    const e=before.get(f.start)
    if(!e)continue
    const {x,z}=f,a=e.party?0:overhang,b=f.party?0:overhang,det=e.nx*f.nz-e.nz*f.nx,n=Math.min(a,b)
    moved.set(place(x,z),Math.abs(det)<.35?[x+e.nx*n,z+e.nz*n]:
      [x+(a*f.nz-b*e.nz)/det,z+(b*e.nx-a*f.nx)/det])
  }
  const corner=(x:number,z:number)=>moved.get(place(x,z))??[x,z]
  const lift=(face:Point[])=>face.map(([x,,z]):Point=>[x,height(x,z),z])
  const roof:Point[][]=[],walls:Point[][]=[],fascia:Point[][]=[]
  for(const q of cap.triangles){
    const face=[0,3,6].map((j):Point=>{
      const [x,z]=corner(tri[q+j],tri[q+j+2])
      return [x,top,z]
    })
    roof.push(...cut(face).map(lift))
  }
  const caps=new Set(cap.triangles)
  for(let q=0;q<tri.length;q+=9){
    if(caps.has(q))continue
    const face=[0,3,6].map((j):Point=>[tri[q+j],tri[q+j+1],tri[q+j+2]])
    if(face.every(p=>p[1]===top))continue
    walls.push(...cut(face).map(part=>part.map(([x,y,z]):Point=>
      [x,y>sill?sill+(y-sill)*(height(x,z)-sill)/(top-sill):y,z])))
  }
  for(const e of cap.edges){
    if(e.party)continue
    const [x,z]=corner(e.x,e.z),[a,c]=corner(e.a,e.c)
    // Split along the wall, then hang a board below each length of the rim.
    for(const part of cut([[x,1,z],[a,1,c],[a,0,c],[x,0,z]]))
      fascia.push(part.map(([x,y,z]):Point=>[x,height(x,z)-(1-y)*18,z]))
  }
  return {walls:pack(walls),roof:pack(roof),fascia:pack(fascia)}
}

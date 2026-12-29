import type {Work} from '../../core/works.js'
import type {Line,Solid} from './holes.js'

export interface Sheet {position:Float32Array<ArrayBuffer>;normal:Float32Array<ArrayBuffer>;index:Uint16Array<ArrayBuffer>|Uint32Array<ArrayBuffer>}

/** Metres. A corner this near to a side of a hole lies on it. */
const TOUCH=1e-5
const CELL=8
/** Triangles that are looked at in one go. */
const SLICE=1024

/** The side of a shape: a piece of an edge between two old corners, or of a cut along a plane. */
type Side={from:number;to:number}|{plane:number}
interface Shape {corners:number[];sides:Side[]}

/**
 * Cuts solids out of a sheet of triangles. Triangles that share an edge share all corners on it
 * too, also those that a cut puts there, so no gap can show between them. A new corner lies in
 * the plane of its old triangle, and light and paint stay as they were. It stops after every solid
 * and every few triangles, so that a frame need not wait for all of it.
 */
export function* carve(sheet:Sheet,solids:readonly Solid[]):Work<Sheet>{
  const {position,normal,index}=sheet,old=position.length/3,whole=index.length/3
  const extra:number[]=[],slopes:number[]=[],faces:number[]=[]
  const gone=new Set<number>()
  const at=(v:number,k:number)=>v<old?position[3*v+k]:extra[3*(v-old)+k]
  const lean=(v:number,k:number)=>v<old?normal[3*v+k]:slopes[3*(v-old)+k]
  const corner=(f:number,k:number)=>f<whole?index[3*f+k]:faces[3*(f-whole)+k]
  const blend=(list:readonly (readonly [v:number,share:number])[])=>{
    for(let k=0;k<3;k++){
      extra.push(list.reduce((sum,[v,share])=>sum+at(v,k)*share,0))
      slopes.push(list.reduce((sum,[v,share])=>sum+lean(v,k)*share,0))
    }
    return old+extra.length/3-1
  }
  // Only the triangles around the holes are looked up again.
  const bins=new Map<string,number[]>(),cell=(v:number)=>Math.floor(v/CELL),keyOf=(i:number,k:number)=>i+' '+k
  for(const {box:[x0,z0,x1,z1]} of solids)
    for(let i=cell(x0)-2;i<=cell(x1)+2;i++)for(let k=cell(z0)-2;k<=cell(z1)+2;k++)bins.set(keyOf(i,k),[])
  if(!bins.size)return sheet
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
  for(const {box:[x0,z0,x1,z1]} of solids){west=Math.min(west,x0);east=Math.max(east,x1);north=Math.min(north,z0);south=Math.max(south,z1)}
  const margin=3*CELL
  function file(f:number){
    const a=corner(f,0),b=corner(f,1),c=corner(f,2),ax=at(a,0),bx=at(b,0),cx=at(c,0),az=at(a,2),bz=at(b,2),cz=at(c,2)
    const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx),z0=Math.min(az,bz,cz),z1=Math.max(az,bz,cz)
    if(x0>east+margin||x1<west-margin||z0>south+margin||z1<north-margin)return
    // A corner on an edge can come out a hair beside it, across the border of a bin.
    for(let i=cell(x0-TOUCH);i<=cell(x1+TOUCH);i++)for(let k=cell(z0-TOUCH);k<=cell(z1+TOUCH);k++)bins.get(keyOf(i,k))?.push(f)
  }
  for(let f=0;f<whole;f++){
    file(f)
    if(f%SLICE===SLICE-1)yield
  }
  const face=(a:number,b:number,c:number)=>{
    faces.push(a,b,c)
    file(whole+faces.length/3-1)
  }
  /** Fill a shape without corners in its middle. */
  function fill(corners:readonly number[],plain:boolean){
    if(plain){for(let i=2;i<corners.length;i++)face(corners[0],corners[i-1],corners[i]);return}
    // Several corners may lie on one side, so all triangles meet inside.
    const middle=blend(corners.map(v=>[v,1/corners.length]))
    corners.forEach((v,i)=>{face(middle,v,corners[(i+1)%corners.length])})
  }
  /** The test of the stations' own text: such a face is within a hundredth of upright and square to the axis. */
  const looks=(a:number,b:number,c:number,along:'x'|'z')=>{
    const d=[0,1,2].map(k=>at(b,k)-at(a,k)),e=[0,1,2].map(k=>at(c,k)-at(a,k))
    const x=Math.abs(d[1]*e[2]-d[2]*e[1]),y=Math.abs(d[2]*e[0]-d[0]*e[2]),z=Math.abs(d[0]*e[1]-d[1]*e[0])
    return along==='z'?x+y<.01*z:y+z<.01*x
  }
  const area=(corners:readonly number[])=>{
    let x=0,y=0,z=0
    for(let i=2;i<corners.length;i++){
      const [a,b,c]=[corners[0],corners[i-1],corners[i]]
      const ux=at(b,0)-at(a,0),uy=at(b,1)-at(a,1),uz=at(b,2)-at(a,2),vx=at(c,0)-at(a,0),vy=at(c,1)-at(a,1),vz=at(c,2)-at(a,2)
      x+=uy*vz-uz*vy;y+=uz*vx-ux*vz;z+=ux*vy-uy*vx
    }
    return Math.hypot(x,y,z)/2
  }

  function* cut({planes,box:[x0,z0,x1,z1],facing}:Solid):Work{
    const known=new Map<string,number>()
    const reach=(v:number,p:number)=>{
      const [a,b,c,d]:Line=planes[p],s=a*at(v,0)+b*at(v,1)+c*at(v,2)+d
      return Math.abs(s)<TOUCH?0:s
    }
    /** Corners that the cut puts on old edges, by edge, with their share of the way. */
    const onEdge=new Map<string,Map<number,number>>()
    const near=new Set<number>()
    for(let i=cell(x0);i<=cell(x1);i++)for(let k=cell(z0);k<=cell(z1);k++)for(const f of bins.get(keyOf(i,k))??[])if(!gone.has(f))near.add(f)
    const done:{parts:Shape[];onPlane:Map<number,number[]>}[]=[]
    let looked=0
    for(const f of near){
      if(++looked%64===0)yield
      const [a,b,c]=[corner(f,0),corner(f,1),corner(f,2)]
      if(planes.some((_,p)=>reach(a,p)<=0&&reach(b,p)<=0&&reach(c,p)<=0))continue
      if(facing&&!looks(a,b,c,facing))continue
      const edge=(u:number,v:number):Side=>u<v?{from:u,to:v}:{from:v,to:u}
      let inside:Shape={corners:[a,b,c],sides:[edge(a,b),edge(b,c),edge(c,a)]}
      const parts:Shape[]=[],onPlane=new Map<number,number[]>(),placed:[edge:string,corner:number,share:number][]=[]
      for(let p=0;p<planes.length&&inside.corners.length>2;p++){
        const {corners,sides}=inside,heights=corners.map(v=>reach(v,p))
        if(heights.every(s=>s>=0))continue
        const kept:Shape={corners:[],sides:[]},off:Shape={corners:[],sides:[]}
        corners.forEach((v,i)=>{
          const next=corners[(i+1)%corners.length],s=heights[i],t=heights[(i+1)%corners.length],side=sides[i]
          // A shape that leaves through this corner goes on along the plane.
          if(s>=0){kept.corners.push(v);kept.sides.push(s===0&&t<0?{plane:p}:side)}
          if(s<=0){off.corners.push(v);off.sides.push(s===0&&t>0?{plane:p}:side)}
          if(!(s>0&&t<0||s<0&&t>0))return
          let m:number
          if('from' in side){
            // Both triangles at an edge find the very same corner.
            const {from,to}=side,key=from+' '+to,s0=reach(from,p),share=s0/(s0-reach(to,p)),found=known.get(key+' '+p)
            m=found??blend([[from,1-share],[to,share]])
            known.set(key+' '+p,m)
            placed.push([key,m,share])
          }else{
            m=blend([[v,t/(t-s)],[next,s/(s-t)]])
            onPlane.set(side.plane,[...onPlane.get(side.plane)??[],m])
          }
          kept.corners.push(m);kept.sides.push(s>0?{plane:p}:side)
          off.corners.push(m);off.sides.push(s>0?side:{plane:p})
        })
        if(off.corners.length>2)parts.push(off)
        inside=kept
      }
      if(inside.corners.length<3||area(inside.corners)<1e-6)continue
      gone.add(f)
      done.push({parts,onPlane})
      for(const [key,m,share] of placed){
        const list=onEdge.get(key)??new Map<number,number>()
        onEdge.set(key,list.set(m,share))
      }
    }
    /** The corners of a shape with all that other cuts have put on its sides. */
    function complete({corners,sides}:Shape,onPlane?:ReadonlyMap<number,readonly number[]>){
      const list:number[]=[]
      corners.forEach((v,i)=>{
        const next=corners[(i+1)%corners.length],side=sides[i]
        list.push(v)
        if('plane' in side){
          const d=[0,1,2].map(k=>at(next,k)-at(v,k)),n=d.reduce((sum,q)=>sum+q*q,0)
          const way=(m:number)=>d.reduce((sum,q,k)=>sum+q*(at(m,k)-at(v,k)),0)/n
          list.push(...(onPlane?.get(side.plane)??[]).filter(m=>m!==v&&m!==next&&way(m)>0&&way(m)<1).sort((p,q)=>way(p)-way(q)))
          return
        }
        const here=onEdge.get(side.from+' '+side.to)
        if(!here)return
        const share=(m:number)=>m===side.from?0:m===side.to?1:here.get(m)??-1,s=share(v),t=share(next)
        const between=[...here].filter(([m,q])=>m!==v&&m!==next&&q>Math.min(s,t)&&q<Math.max(s,t)).sort((p,q)=>s<t?p[1]-q[1]:q[1]-p[1])
        list.push(...between.map(([m])=>m))
      })
      return list
    }
    yield
    const shapes=done.flatMap(({parts,onPlane})=>parts.map(part=>{
      const corners=complete(part,onPlane)
      return {corners,plain:corners.length===part.corners.length}
    }))
    // The triangle on the other side of an edge may lie outside the hole. It takes the new corners too.
    const beside=new Set<number>()
    yield
    for(const [key,list] of onEdge){
      const [u,v]=key.split(' ').map(Number),[m]=list.keys()
      for(const f of bins.get(keyOf(cell(at(m,0)),cell(at(m,2))))??[]){
        if(gone.has(f))continue
        const own=[corner(f,0),corner(f,1),corner(f,2)]
        if(own.includes(u)&&own.includes(v))beside.add(f)
      }
    }
    for(const f of beside){
      const own=[corner(f,0),corner(f,1),corner(f,2)]
      shapes.push({corners:complete({corners:own,sides:own.map((v,i)=>{const n=own[(i+1)%3];return {from:Math.min(v,n),to:Math.max(v,n)}})}),plain:false})
      gone.add(f)
    }
    for(const {corners,plain} of shapes)fill(corners,plain)
  }
  for(const solid of solids){
    yield
    yield* cut(solid)
  }
  if(!gone.size)return sheet

  // Leave out what no triangle uses any more.
  const place=new Map<number,number>(),points:number[]=[],leans:number[]=[],kept:number[]=[]
  for(let f=0;f<whole+faces.length/3;f++){
    if(f%SLICE===0)yield
    if(!gone.has(f))for(let k=0;k<3;k++){
      const v=corner(f,k)
      if(v<old){kept.push(v);continue}
      let n=place.get(v)
      if(n===undefined){
        place.set(v,n=old+place.size)
        for(let j=0;j<3;j++){points.push(at(v,j));leans.push(lean(v,j))}
      }
      kept.push(n)
    }
  }
  const join=(a:Float32Array,b:readonly number[])=>{
    const all=new Float32Array(a.length+b.length)
    all.set(a)
    all.set(b,a.length)
    return all
  }
  return {position:join(position,points),normal:join(normal,leans),index:old+place.size>65535?new Uint32Array(kept):new Uint16Array(kept)}
}

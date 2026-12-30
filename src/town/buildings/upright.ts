type Vertex=readonly [x:number,y:number,z:number]
type Face=readonly [Vertex,Vertex,Vertex]
interface Normal {x:number;y:number;z:number;area:number}
/** An upright plane: its level normal and its distance from the middle of the tile, in centimetres. */
interface Front {x:number;z:number;d:number}

/** The sines of 1.1, 2 and 17 degrees. What leans more than the last is a roof. */
const UPRIGHT=.02,LEANS=.035,ROOF=.3
/** How far a wall may move, in centimetres, and how far its foot, which has to stay on the outline of the house. */
const EAVES=400,FOOT=50
/** An edge this close to the front already lies on it. */
const FLAT=5

const key=(p:Vertex)=>p[0]+','+p[1]+','+p[2]
const edge=(p:Vertex,q:Vertex)=>key(p)+'|'+key(q)
const sides=([a,b,c]:Face)=>[[a,b],[b,c],[c,a]] as const
function normal([p,q,s]:Face):Normal{
  const ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=s[0]-p[0],vy=s[1]-p[1],vz=s[2]-p[2]
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.hypot(x,y,z)||1
  return {x:x/l,y:y/l,z:z/l,area:l/2e4}
}
const leaning=(n:Normal)=>Math.abs(n.y)>LEANS&&Math.abs(n.y)<ROOF
const faces=(tri:ArrayLike<number>)=>Array.from({length:tri.length/9},(_,i):Face=>{
  const at=(q:number):Vertex=>[tri[q],tri[q+1],tri[q+2]]
  return [at(i*9),at(i*9+3),at(i*9+6)]
})

/** The points where leaning faces meet from all sides, as at the top of a spire. */
function spires(all:readonly Face[],normals:readonly Normal[]){
  const around=new Map<string,number[]>()
  for(const [i,f] of all.entries())if(leaning(normals[i])){
    const top=f.reduce((a,b)=>b[1]>a[1]?b:a),k=key(top),known=around.get(k),way=Math.atan2(normals[i].z,normals[i].x)
    if(known)known.push(way)
    else around.set(k,[way])
  }
  return new Set([...around].filter(([,ways])=>{
    ways.sort((a,b)=>a-b)
    return ways.every((way,i)=>(ways[i+1]??ways[0]+2*Math.PI)-way<Math.PI*.9)
  }).map(([k])=>k))
}

/** The faces that lean although no neighbour goes on in their plane, with what borders on them.
 * A mansard or a battered wall has at least two faces in one plane, so it is none of these, and neither is a spire. */
function strays(all:readonly Face[]){
  const normals=all.map(normal)
  if(!normals.some(n=>leaning(n)&&n.area>=6))return
  const owners=new Map<string,number[]>()
  for(const [i,f] of all.entries())for(const [p,q] of sides(f)){
    const k=edge(p,q),known=owners.get(k)
    if(known)known.push(i)
    else owners.set(k,[i])
  }
  const beside=(p:Vertex,q:Vertex)=>owners.get(edge(q,p))??[]
  const stray=new Set<number>(),tops=spires(all,normals)
  for(const [i,n] of normals.entries()){
    if(leaning(n)&&n.area>=1&&!all[i].some(p=>tops.has(key(p)))&&!sides(all[i]).some(([p,q])=>beside(p,q).some(o=>{
      const m=normals[o]
      return m.x*n.x+m.y*n.y+m.z*n.z>.9995
    })))stray.add(i)
  }
  return {normals,beside,stray}
}

/** The area of the faces of a shell that lean out of an upright front, in square metres, each times the sine of its lean, and the worst of them. */
export function slant(tri:ArrayLike<number>){
  const all=faces(tri),found=strays(all)
  let sum=0,area=0,most=0,worst:number|undefined
  for(const i of found?.stray??[]){
    const n=found!.normals[i],weight=n.area*Math.abs(n.y)
    if(n.area<6)continue
    sum+=weight;area+=n.area
    if(weight>most){most=weight;worst=i}
  }
  return {sum,area,worst}
}

/** Leaves out new faces that lie back to back with another one, and folds an old one of such a pair into a point. */
function cancel(all:Face[],added:readonly Face[],cut:ReadonlySet<number>){
  const name=(f:Face)=>{
    const k=f.map(key),i=k.indexOf([...k].sort()[0])
    return [k[i],k[(i+1)%3],k[(i+2)%3]].join('|')
  }
  const old=new Map(all.map((f,i)=>[name(f),i] as const).filter(([,i])=>!cut.has(i))),kept=new Map<string,Face>()
  for(const f of added){
    const back=name([f[2],f[1],f[0]]),i=old.get(back)
    if(kept.delete(back))continue
    if(i===undefined)kept.set(name(f),f)
    else{all[i]=[f[0],f[0],f[0]];old.delete(back)}
  }
  return [...kept.values()]
}

type Outline=readonly (readonly [x:number,z:number])[]
/** Tells whether the foot of a wall may move from one line to another: when it stays within 50 cm, or comes no further off the outline. */
function footing(outline:Outline,cx:number,cz:number){
  const loop=outline.map(([x,z])=>[(x-cx)*100,(z-cz)*100] as const)
  const away=(x:number,z:number)=>{
    let least=Infinity
    for(const [i,[a,b]] of loop.entries()){
      const [c,d]=loop[(i+1)%loop.length],l=(c-a)**2+(d-b)**2,t=l?Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/l)):0
      least=Math.min(least,Math.hypot(x-a-t*(c-a),z-b-t*(d-b)))
    }
    return least
  }
  const furthest=(line:readonly Vertex[])=>{
    let most=0
    for(let i=1;i<line.length;i++)for(let k=0;k<=8;k++){
      const [p,q]=[line[i-1],line[i]]
      most=Math.max(most,away(p[0]+(q[0]-p[0])*k/8,p[2]+(q[2]-p[2])*k/8))
    }
    return most
  }
  return (from:readonly Vertex[],to:readonly Vertex[])=>furthest(to)<=Math.max(FOOT,furthest(from))
}

/** The survey was thinned out, and sometimes one corner of a long wall ended up at a setback or a bay behind it.
 * The long triangles that hang from it lean, and the windows on them with them. Put such faces upright into the plane
 * of the wall beside them, or the one above their foot, and close the gap at the eaves with a level ledge.
 * Rows keep their places, because the cuts of a house count them, and new faces follow at the end. */
export function upright<A extends Int16Array|Int32Array>(tri:A,cut:ReadonlySet<number>=new Set(),outline:Outline=[],cx=0,cz=0):A{
  const all=faces(tri),found=strays(all)
  if(!found)return tri
  const {normals,beside,stray}=found,added:Face[]=[],todo=new Set([...stray].filter(i=>!cut.has(i)))
  const ground=Math.min(...all.flatMap(f=>f.map(v=>v[1])))+300,stands=footing(outline,cx,cz)
  let changed=false
  /** A face over a level edge, cut by the plumb line through its third corner: the front that goes on from the wall beside it,
   * the return to the other end of the edge, and a level ledge. A chamfered corner has lost the end of its wall this way. */
  const plumb=(i:number):readonly Face[]|undefined=>{
    const n=normals[i]
    for(const [e,[p,q]] of sides(all[i]).entries()){
      const r=all[i][(e+2)%3],x:Vertex=[r[0],p[1],r[2]],foot=r[1]>p[1]
      if(Math.abs(p[1]-q[1])>20||Math.abs(r[1]-p[1])<100||Math.min(Math.hypot(p[0]-x[0],p[2]-x[2]),Math.hypot(q[0]-x[0],q[2]-x[2]))<FLAT)continue
      const halves:readonly [Face,Face]=[[p,x,r],[x,q,r]]
      for(const [k,wall] of halves.entries()){
        const m=normal(wall),end=halves[1-k],far=k?p:q,run=Math.hypot(m.x,m.z)
        const off=Math.abs((far[0]-x[0])*m.x+(far[2]-x[2])*m.z)/run
        if(m.area<normal(end).area||(m.x*n.x+m.z*n.z)/Math.hypot(n.x,n.z)<.94||off>EAVES)continue
        const goesOn=sides(wall).some(([a,b])=>beside(a,b).some(o=>o!==i&&normals[o].area>1&&
          Math.abs(normals[o].y)<UPRIGHT&&normals[o].x*m.x+normals[o].y*m.y+normals[o].z*m.z>.9995))
        if(!goesOn||foot&&p[1]<ground&&!(off<=FOOT||outline.length&&stands([p,q],[p,x,q])))continue
        return [wall,end,[p,q,x]]
      }
    }
  }
  const toward=(f:Front,n:Normal)=>(f.x*n.x+f.z*n.z)/Math.hypot(n.x,n.z)
  for(const seed of [...todo].sort((a,b)=>normals[b].area*Math.abs(normals[b].y)-normals[a].area*Math.abs(normals[a].y)||a-b)){
    if(!todo.has(seed)||normals[seed].area<6)continue
    // Every stray face that this one goes over into.
    const group=[seed],known=new Set(group)
    for(const i of group)for(const [p,q] of sides(all[i]))for(const o of beside(p,q)){
      const a=normals[i],b=normals[o]
      if(todo.has(o)&&!known.has(o)&&a.x*b.x+a.z*b.z>.9){known.add(o);group.push(o)}
    }
    // An upright face beyond a slanted seam may stand in the wrong plane itself. It can only follow, and then all of its foot stays.
    const followers=new Set<number>()
    for(const i of group)for(const [p,q] of sides(all[i]))if(Math.abs(p[1]-q[1])>100&&Math.hypot(p[0]-q[0],p[2]-q[2])>200)
      for(const o of beside(p,q))if(!known.has(o)&&!cut.has(o)&&Math.abs(normals[o].y)<UPRIGHT)followers.add(o)
    const fronts:Front[]=[]
    for(const i of group)for(const [p,q] of sides(all[i])){
      for(const o of beside(p,q)){
        const n=normals[o],l=Math.hypot(n.x,n.z)
        if(Math.abs(n.y)<UPRIGHT&&n.area>4)fronts.push({x:n.x/l,z:n.z/l,d:(p[0]*n.x+p[2]*n.z)/l})
      }
      const run=Math.hypot(q[0]-p[0],q[2]-p[2])
      if(Math.abs(p[1]-q[1])>20||run<200||all[i].some(v=>v[1]<Math.min(p[1],q[1])-100))continue
      const x=-(q[2]-p[2])/run,z=(q[0]-p[0])/run,s=x*normals[i].x+z*normals[i].z<0?-1:1
      fronts.push({x:x*s,z:z*s,d:s*(p[0]*x+p[2]*z)})
    }
    let best:{gain:number;front:Front;set:Set<number>}|undefined
    for(const front of fronts){
      const off=(v:Vertex)=>v[0]*front.x+v[2]*front.z-front.d
      const set=new Set([...group,...followers].filter(i=>{
        const low=Math.min(...all[i].map(v=>v[1]))
        return toward(front,normals[i])>.94&&all[i].every(v=>Math.abs(off(v))<=(v[1]<low+100&&low<ground?FOOT:EAVES))
      }))
      // Seen from the street a step may run level or upright, never across the wall.
      const across=(p:Vertex,q:Vertex)=>{
        const run=Math.abs((q[0]-p[0])*front.z-(q[2]-p[2])*front.x),rise=Math.abs(q[1]-p[1])
        return rise>.25*run&&run>.1*rise
      }
      for(let size=-1;size!==set.size;){
        size=set.size
        for(const i of set)if(sides(all[i]).some(([p,q])=>Math.max(Math.abs(off(p)),Math.abs(off(q)))>FLAT&&across(p,q)&&
          !beside(p,q).some(o=>set.has(o))))set.delete(i)
      }
      let gain=0
      for(const i of set)if(followers.has(i)){
        // What already stands in the front has nothing to follow.
        if(all[i].every(v=>Math.abs(off(v))<=FLAT))set.delete(i)
      }else gain+=normals[i].area*Math.abs(normals[i].y)
      if(gain>(best?.gain??0)+1e-6)best={gain,front,set}
    }
    todo.delete(seed)
    if(!best?.set.has(seed)){
      const parts=plumb(seed)
      if(parts){
        const [wall,...rest]=parts
        all[seed]=wall;normals[seed]=normal(wall);added.push(...rest);changed=true
      }
      if(!best)continue
    }
    const {front,set}=best
    const put=(v:Vertex):Vertex=>{
      const d=v[0]*front.x+v[2]*front.z-front.d
      return Math.abs(d)<1?v:[Math.round(v[0]-d*front.x),v[1],Math.round(v[2]-d*front.z)]
    }
    const old=new Map([...set].map(i=>[i,all[i]]))
    for(const [i,f] of old){
      todo.delete(i)
      for(const [p,q] of sides(f)){
        if(beside(p,q).some(o=>old.has(o)))continue
        const a=put(p),b=put(q)
        for(const f of [[p,q,b],[p,b,a]] as Face[])if(normal(f).area>1e-3)added.push(f)
      }
    }
    for(const [i,[a,b,c]] of old)normals[i]=normal(all[i]=[put(a),put(b),put(c)])
    changed=true
  }
  if(!changed)return tri
  const more=cancel(all,added,cut)
  const out=new (tri.constructor as new(length:number)=>A)((all.length+more.length)*9)
  out.set([...all,...more].flat(2))
  return out
}

interface Shell {tri:Int16Array<ArrayBuffer>|Int32Array<ArrayBuffer>;renderTri?:Float64Array<ArrayBuffer>;renderSource?:Uint32Array<ArrayBuffer>;rings:readonly (readonly Outline[])[]}
/** The same house with its leaning fronts upright, also in the part of its walls that is drawn. */
export function stand<B extends Shell>(b:B,cx:number,cz:number):B{
  const {renderTri,renderSource,rings}=b,outline=rings[0]?.[0]
  if(!renderTri||!renderSource){
    const tri=upright(b.tri,undefined,outline,cx,cz)
    return tri===b.tri?b:{...b,tri}
  }
  // A face is whole when one piece of it is drawn, and that piece has its corners.
  const at=new Map<number,number>(),cut=new Set(Array.from({length:b.tri.length/9},(_,i)=>i))
  for(const [piece,i] of renderSource.entries()){
    if(at.has(i))cut.add(i)
    else if(b.tri.subarray(i*9,i*9+9).every((v,k)=>v===renderTri[piece*9+k]))cut.delete(i)
    at.set(i,piece)
  }
  const tri=upright(b.tri,cut,outline,cx,cz)
  if(tri===b.tri)return b
  const drawn=new Float64Array(renderTri.length+tri.length-b.tri.length),source=new Uint32Array(drawn.length/9)
  drawn.set(renderTri)
  drawn.set(tri.subarray(b.tri.length),renderTri.length)
  source.set(renderSource)
  for(let i=renderSource.length;i<source.length;i++)source[i]=b.tri.length/9+i-renderSource.length
  for(const [i,piece] of at)if(!cut.has(i))drawn.set(tri.subarray(i*9,i*9+9),piece*9)
  return {...b,tri,renderTri:drawn,renderSource:source}
}

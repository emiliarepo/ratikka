// Walks across open squares, between the places where paths and crossings meet their edge.
export type XZ=readonly [x: number,z: number]
export interface Area {id: number; outer: XZ[]; inner: XZ[][]}
export interface Walk<Entry> {a: Entry; b: Entry; points: XZ[]; length: number}

/** Metres between two places on the edge that count as different ones. */
const apart=8
/** Routes from one place part by at least this angle, so that they fan out over the square. */
const fan=Math.cos(25*Math.PI/180)
const most={entries:36,from:4,length:260}

export function inside(x: number,z: number,ring: readonly XZ[]){
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)odd=!odd
  }
  return odd
}
export const size=(ring: readonly XZ[])=>Math.abs(ring.reduce((sum,[x,z],i)=>{
  const [u,v]=ring[(i+1)%ring.length]
  return sum+x*v-u*z
},0))/2
function edge(x: number,z: number,ring: readonly XZ[]){
  let least=Infinity
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],u=ring[i][0]-a,v=ring[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
    least=Math.min(least,Math.hypot(x-a-u*t,z-b-v*t))
  }
  return least
}

/** The entries that lie furthest from each other. */
function spread<Entry extends {x: number;z: number}>(entries: readonly Entry[]){
  const kept: Entry[]=[],room=entries.map(()=>Infinity)
  while(kept.length<Math.min(most.entries,entries.length)){
    const next=room.indexOf(Math.max(...room)),p=entries[next]
    if(room[next]<apart)break
    kept.push(p)
    entries.forEach((q,i)=>{room[i]=Math.min(room[i],Math.hypot(p.x-q.x,p.z-q.z))})
  }
  return kept
}

/** The longest walks first, a few from each entry, round whatever `free` says is in the way. */
export function walks<Entry extends {x: number;z: number}>(area: Area,entries: readonly Entry[],free: (x: number,z: number)=>boolean): Walk<Entry>[]{
  const {outer,inner}=area,ends=spread(entries)
  if(ends.length<2)return []
  const xs=outer.map(p=>p[0]),zs=outer.map(p=>p[1])
  // Cells of one metre. The rim is left empty, so that no step leaves the grid.
  const x0=Math.floor(Math.min(...xs))-2,z0=Math.floor(Math.min(...zs))-2
  const w=Math.ceil(Math.max(...xs))-x0+3,h=Math.ceil(Math.max(...zs))-z0+3
  const taken=new Uint8Array(w*h),open=new Uint8Array(w*h)
  for(let k=1;k<h-1;k++)for(let i=1;i<w-1;i++){
    const x=x0+i,z=z0+k
    if(!inside(x,z,outer))continue
    if(inner.some(ring=>inside(x,z,ring))||!free(x,z))taken[k*w+i]=1
    else open[k*w+i]=1
  }
  const steps: [number,number][]=[[1,10],[-1,10],[w,10],[-w,10],[w+1,14],[w-1,14],[1-w,14],[-w-1,14]]
  const clear=open.map((o,i)=>o&&steps.every(([d])=>!taken[i+d])?1:0)
  const cell=(x: number,z: number)=>Math.round(z-z0)*w+Math.round(x-x0)
  const at=(i: number): XZ=>[x0+i%w,z0+Math.floor(i/w)]
  function gate({x,z}: Entry){
    let best=-1,least=4.5
    for(let k=-4;k<=4;k++)for(let i=-4;i<=4;i++){
      const a=Math.round(x-x0)+i,b=Math.round(z-z0)+k,d=Math.hypot(x0+a-x,z0+b-z)
      if(a>0&&b>0&&a<w-1&&b<h-1&&d<least&&clear[b*w+a]){best=b*w+a;least=d}
    }
    return best
  }
  function sight([x,z]: XZ,[u,v]: XZ){
    const n=Math.ceil(Math.hypot(u-x,v-z)*2)
    for(let i=1;i<n;i++)if(!clear[cell(x+(u-x)*i/n,z+(v-z)*i/n)])return false
    return true
  }
  /** The way back to one entry from every cell. */
  function flood(start: number){
    const cost=new Int32Array(w*h).fill(2**30),from=new Int32Array(w*h).fill(-1)
    const queue: number[][]=Array.from({length:15},()=>[])
    cost[start]=0;queue[0].push(start)
    for(let d=0,idle=0;idle<15;d++){
      const now=queue[d%15];queue[d%15]=[]
      idle=now.length?0:idle+1
      for(const i of now)if(cost[i]===d)for(const [step,price] of steps){
        const j=i+step
        if(!clear[j]||cost[j]<=d+price)continue
        cost[j]=d+price;from[j]=i;queue[(d+price)%15].push(j)
      }
    }
    return from
  }
  const gates=ends.map(gate),found: Walk<Entry>[]=[]
  ends.forEach((b,j)=>{
    if(gates[j]<0)return
    const from=flood(gates[j])
    for(let i=0;i<j;i++){
      const a=ends[i],straight=Math.hypot(a.x-b.x,a.z-b.z)
      if(gates[i]<0||from[gates[i]]<0||straight<14)continue
      const cells: XZ[]=[]
      for(let p=gates[i];p>=0;p=from[p])cells.push(at(p))
      const points: XZ[]=[[a.x,a.z],cells[0]]
      for(let p=0;p<cells.length-1;){
        let q=p+1
        while(q+1<cells.length&&sight(cells[p],cells[q+1]))q++
        points.push(cells[q]);p=q
      }
      points.push([b.x,b.z])
      // The first and last cell only lead in from the edge.
      for(const n of [points.length-2,1])if(points.length>2&&Math.hypot(points[n][0]-(n>1?b:a).x,points[n][1]-(n>1?b:a).z)<1.5)points.splice(n,1)
      const length=points.slice(1).reduce((sum,[x,z],n)=>sum+Math.hypot(x-points[n][0],z-points[n][1]),0)
      if(length>most.length||length>1.5*straight)continue
      // Along the edge the pavement has its own route.
      if(!cells.some(([x,z])=>edge(x,z,outer)>4))continue
      found.push({a,b,points,length})
    }
  })
  found.sort((p,q)=>q.length-p.length)
  const chosen: Walk<Entry>[]=[],leaving=new Map<Entry,XZ[]>(),limit=Math.max(3,Math.min(60,size(outer)/150))
  for(const walk of found){
    if(chosen.length>=limit)break
    const ways=([[walk.a,walk.b],[walk.b,walk.a]] as const).map(([p,q])=>{
      const d=Math.hypot(q.x-p.x,q.z-p.z)
      return {p,way:[(q.x-p.x)/d,(q.z-p.z)/d] as XZ}
    })
    if(ways.some(({p,way})=>{
      const others=leaving.get(p)??[]
      return others.length>=most.from||others.some(o=>o[0]*way[0]+o[1]*way[1]>fan)
    }))continue
    for(const {p,way} of ways)leaving.set(p,[...leaving.get(p)??[],way])
    chosen.push(walk)
  }
  return chosen
}

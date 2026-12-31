import type {LinePose,Point} from '../../render/mesh.js'
import {complete,type Work} from '../../core/works.js'

// Plan the switches and crossings of a railway from its mapped centre lines.
// Lengths follow the Finnish 1:9 turnout: 300 m curve and 1524 mm gauge.
const FACE=.724,EDGE=.8
const HEAD=EDGE-FACE,FLANGE=.045,CHECK=.041
const RADIUS=300,TANGENT=16.7,STEP=1
// The axes stand this far apart before each track has its own sleepers again.
const APART=2.65,TIE=1.3
const FROG=2*FACE,THROW=.13

export type MappedLine={points:Point[],depot?:boolean,electrified?:boolean,
  /** A track of Helsinki Central, where the stones reach from wall to wall. */
  yard?:boolean}
export type Track={p:Point[],s:number[],source:number[],joints:Joint[],lead:number,layer:number}
type Sample={u:number,main:number,branch:number,y:number}
/** Two tracks that share their bed. `y` is how far the branch lies to the right of the main track. */
export type Joint={main:Track,branch:Track,toe:boolean,open:boolean,at:Point,
  /** Worked out when the railway around the joint is first drawn. */
  readonly shape:Shape,fittings?:Fittings}
type Shape={dir:number,turn:number,samples:Sample[],machine?:LinePose}
type Skip={side:number,a:number,b:number}
/** A length of rail head, in metres to the right of its own track. */
type Strip={a:LinePose,b:LinePose,l:number,r:number,l1:number,r1:number,dull:boolean,guard?:{track:Track,skip:Skip}}
type Fittings={strips:Strip[],skips:{track:Track,skip:Skip}[]}
type End={line:number,head:boolean,p:Point,dx:number,dz:number,link?:End,node?:Node,extend?:Point,taken?:boolean}
type Node={ends:End[],through:number[]}
/** A place on a mapped branch that the bend moved, with the direction of the mapped track. */
type Moved={from:Point,to:Point,tx:number,tz:number}
type Attached={branch:Track,head:boolean,x:Point,routed:boolean}

const flat=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
/** A small number for each mapped millimetre. Places that share one are compared again before they are joined. */
const key=(p:Point)=>Math.imul(Math.round(p[0]*1000),0x466f45d)^Math.imul(Math.round(p[2]*1000),0x127409f)

function measure(p:Point[]){
  const s=[0]
  for(let i=1;i<p.length;i++)s.push(s[i-1]+flat(p[i-1],p[i]))
  return s
}
function find(s:number[],v:number){
  let a=0,b=s.length-2
  while(a<b){
    const m=a+b+1>>1
    if(s[m]<=v)a=m
    else b=m-1
  }
  return a
}
export function tangent(p:Point[],i:number){
  const a=p[Math.max(0,i-1)],b=p[Math.min(i+1,p.length-1)],n=flat(a,b)||1
  return [(b[0]-a[0])/n,(b[2]-a[2])/n]
}
/** The pose between two points, on the same surface as the rails drawn there. */
export function poseAt({p,s}:Pick<Track,'p'|'s'>,v:number):LinePose{
  const i=find(s,v),t=clamp((v-s[i])/(s[i+1]-s[i]||1),0,1)
  const [x,y,z]=mix(p[i],p[i+1],t),a=tangent(p,i),b=tangent(p,i+1)
  return {x,y,z,tx:a[0]+(b[0]-a[0])*t,tz:a[1]+(b[1]-a[1])*t}
}

/** Follow a track from a known place. */
export function follow(track:Pick<Track,'p'|'s'>,start:number){
  let i=find(track.s,start)
  return (x:number,z:number)=>{
    const {p,s}=track
    for(let n=0,last=0;;n++){
      const a=p[i],b=p[i+1],dx=b[0]-a[0],dz=b[2]-a[2],t=((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)
      const way=t<0&&i>0?-1:t>1&&i<p.length-2?1:0
      if(!way||way===-last||n>200){
        const u=clamp(t,0,1),q=poseAt(track,s[i]+(s[i+1]-s[i])*u)
        return {s:s[i]+(s[i+1]-s[i])*u,y:(z-q.z)*q.tx-(x-q.x)*q.tz,h:q.y,beyond:i===0&&t<-.001||i===p.length-2&&t>1.001}
      }
      i+=way
      last=way
    }
  }
}

type Chunk={track:number,from:number,to:number,x0:number,x1:number,z0:number,z1:number}
// Each chunk is also listed in the cells it only comes near.
const CELL=64,REACH=3
function* index(tracks:readonly Track[]):Work<Map<number,Chunk[]>>{
  const cells=new Map<number,Chunk[]>()
  for(const [track,{p}] of tracks.entries())for(let from=0;from<p.length-1;){
    let to=from,x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    for(;to<p.length&&(to<from+2||to-from<16&&x1-x0<40&&z1-z0<40);to++){
      const [x,,z]=p[to]
      x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)
    }
    const chunk={track,from,to:to-1,x0,x1,z0,z1}
    for(let i=Math.floor((x0-REACH)/CELL);i<=Math.floor((x1+REACH)/CELL);i++)for(let k=Math.floor((z0-REACH)/CELL);k<=Math.floor((z1+REACH)/CELL);k++){
      const cell=i*65536+k,row=cells.get(cell)
      if(row)row.push(chunk)
      else cells.set(cell,[chunk])
    }
    from=to-1
    yield
  }
  return cells
}

type Places=Map<number,Node>
/** Drop the points that a straight chord passes within a few millimetres, except where lines meet. */
function* thin(lines:readonly MappedLine[],places:Places):Work<MappedLine[]>{
  let from=0,p:Point[]=[]
  const fits=(to:number)=>{
    const [x,y,z]=p[from],dx=p[to][0]-x,dy=p[to][1]-y,dz=p[to][2]-z,n=dx*dx+dz*dz
    if(n>576||to-from>16)return false
    for(let i=from+1;i<to;i++){
      const ex=p[i][0]-x,ez=p[i][2]-z,t=(ex*dx+ez*dz)/(n||1),side=ex*dz-ez*dx
      if(t<0||t>1||side*side>1.6e-5*n||Math.abs(p[i][1]-y-dy*t)>.004)return false
    }
    return true
  }
  const rows:MappedLine[]=[]
  for(const [index,line] of lines.entries()){
    p=line.points
    from=0
    const points=[p[0]]
    for(let i=1;i<p.length-1;i++){
      if(!(i&255))yield
      const node=places.get(key(p[i])),at=node?.ends[0].p
      const meets=!!at&&flat(at,p[i])<.01&&Math.abs(at[1]-p[i][1])<.4
      if(!meets&&fits(i+1))continue
      if(meets)node?.through.push(index)
      points.push(p[i])
      from=i
    }
    points.push(p[p.length-1])
    rows.push({...line,points})
    yield
  }
  return rows
}

function lineEnds(lines:readonly MappedLine[]){
  const ends:End[]=[],nodes:Places=new Map()
  for(const [line,{points:p}] of lines.entries())for(const head of [true,false]){
    const a=head?p[0]:p[p.length-1]
    let i=head?1:p.length-2
    while(i>0&&i<p.length-1&&flat(a,p[i])<1)i+=head?1:-1
    const n=flat(a,p[i])||1,end:End={line,head,p:a,dx:(p[i][0]-a[0])/n,dz:(p[i][2]-a[2])/n}
    ends.push(end)
    const k=key(a),node=nodes.get(k)
    if(node)node.ends.push(end)
    else nodes.set(k,{ends:[end],through:[]})
  }
  return {ends,nodes}
}

/** Join the line ends that meet, and those that face each other over a small gap in the map. */
function* connect(ends:readonly End[],nodes:Places,routed:(p:Point,dx:number,dz:number)=>boolean):Work{
  const join=(a:End,b:End)=>{a.link=b;b.link=a}
  const facing=(a:End,b:End)=>-(a.dx*b.dx+a.dz*b.dz)
  for(const node of nodes.values()){
    for(const end of node.ends)if(node.ends.length>1||node.through.length)end.node=node
    // The straightest pair runs through, or the pair that a timetable train uses.
    const pairs=node.ends.flatMap((a,i)=>node.ends.slice(i+1).map(b=>({a,b,
      fit:facing(a,b)+(node.ends.length>2&&routed(a.p,a.dx,a.dz)&&routed(b.p,b.dx,b.dz)?1:0)})))
    for(const {a,b} of pairs.sort((u,v)=>v.fit-u.fit)){
      if(!a.link&&!b.link&&facing(a,b)>.8&&Math.abs(a.p[1]-b.p[1])<.4)join(a,b)
    }
    yield
  }
  const loose=ends.filter(e=>!e.node),grid=new Map<number,End[]>()
  const cell=(x:number,z:number)=>Math.floor(x/8)*65536+Math.floor(z/8)
  for(const e of loose){
    const k=cell(e.p[0],e.p[2]),row=grid.get(k)
    if(row)row.push(e)
    else grid.set(k,[e])
  }
  for(const a of loose){
    yield
    for(const dx of [-8,0,8])for(const dz of [-8,0,8])for(const b of grid.get(cell(a.p[0]+dx,a.p[2]+dz))??[]){
      if(b===a||b.link||a.link||b.line===a.line)continue
      const x=b.p[0]-a.p[0],z=b.p[2]-a.p[2]
      if(facing(a,b)>.985&&Math.abs(x*a.dz-z*a.dx)<.3&&Math.hypot(x,z)<6&&Math.abs(a.p[1]-b.p[1])<.4)join(a,b)
    }
  }
}

/** The turn at one point of a track, in radians. */
function corner(p:Point[],i:number){
  const a=p[i-1],b=p[i],c=p[i+1],ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-b[0],vz=c[2]-b[2]
  return Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz))
}
const CORNER=.015
/** Round the corners between the mapped points, except where a train follows them. */
function ease(track:Track,fixed:(p:Point)=>boolean){
  const p=[track.p[0]],source:number[]=[],old=track.p
  for(let i=1;i<old.length;i++){
    const turn=i<old.length-1?corner(old,i):0
    if(turn<CORNER||turn>.5||fixed(old[i])){
      p.push(old[i])
      source.push(track.source[i-1])
      continue
    }
    const a=flat(old[i-1],old[i]),b=flat(old[i],old[i+1]),t=Math.min(9,a*.48,b*.48)
    const from=mix(old[i],old[i-1],t/(a||1)),to=mix(old[i],old[i+1],t/(b||1)),n=clamp(Math.ceil(turn/.03),2,5)
    for(let k=0;k<=n;k++){
      p.push(mix(mix(from,old[i],k/n),mix(old[i],to,k/n),k/n))
      source.push(track.source[k*2<=n?i-1:i])
    }
  }
  track.p=p
  track.source=source
  track.s=measure(p)
}

type Tip={track:Track,head:boolean,end:End}
function* chain(lines:readonly MappedLine[],ends:readonly End[]):Work<{tracks:Track[],tips:Tip[],place:Track[]}>{
  const tracks:Track[]=[],place:Track[]=[]
  const tips:Tip[]=[]
  function* start(first:End):Work{
    const track:Track={p:[],s:[],source:[],joints:[],lead:0,layer:0}
    let end:End|undefined=first,last=first
    while(end&&!place[end.line]){
      const points=lines[end.line].points,n=points.length
      // Lines that overlap where the map was cut run on without doubling back.
      let joined=0
      if(track.p.length){
        const [x,,z]=track.p[track.p.length-1]
        while(joined<n-1){
          const q=points[end.head?joined:n-1-joined]
          if((q[0]-x)*end.dx+(q[2]-z)*end.dz>.01)break
          joined++
        }
      }
      place[end.line]=track
      for(let i=joined;i<n;i++){
        if(track.p.length)track.source.push(end.line)
        track.p.push(points[end.head?i:n-1-i])
      }
      last=ends[end.line*2+(end.head?1:0)]
      end=last.link
      yield
    }
    track.s=measure(track.p)
    tracks.push(track)
    if(!first.link)tips.push({track,head:true,end:first})
    if(!last.link)tips.push({track,head:false,end:last})
  }
  for(const end of ends)if(!end.link&&!place[end.line])yield* start(end)
  for(const end of ends)if(!place[end.line])yield* start(end)
  return {tracks,tips,place}
}

/** Where a loose end would run into another track if it went on. */
function converge(tip:Tip,tracks:readonly Track[],cells:Map<number,Chunk[]>){
  const {p,dx,dz}=tip.end,[x,h,z]=p
  let best:{x:Point,far:number}|undefined,near=2.6
  for(const c of cells.get(Math.floor(x/CELL)*65536+Math.floor(z/CELL))??[]){
    const other=tracks[c.track]
    if(other===tip.track||x<c.x0-near||x>c.x1+near||z<c.z0-near||z>c.z1+near)continue
    for(let i=c.from;i<c.to;i++){
      const a=other.p[i],b=other.p[i+1],n=flat(a,b)
      if(n<.001)continue
      const tx=(b[0]-a[0])/n,tz=(b[2]-a[2])/n,t=clamp((x-a[0])*tx+(z-a[2])*tz,0,n)
      const d=Math.hypot(a[0]+tx*t-x,a[2]+tz*t-z)
      if(d>=near||Math.abs(a[1]+(b[1]-a[1])*t/n-h)>.4)continue
      // The branch leaves its end along (dx, dz), so it approaches the other way.
      const ahead=-(dx*tx+dz*tz),y=(z-a[2])*tx-(x-a[0])*tz,closing=(-dz*tx+dx*tz)*Math.sign(y)*-1
      if(Math.abs(ahead)<.94||d>.3&&closing<.01)continue
      const far=d<.05?0:d/Math.max(closing,.03),s=other.s[i]+t+Math.sign(ahead)*far
      if(far>45||s<4||s>other.s[other.s.length-1]-4)continue
      const q=poseAt(other,s)
      near=d
      best={x:[q.x,q.y,q.z],far}
    }
  }
  return best
}

/** Replace the first metres of a branch by a curve that leaves the main track without a kink. */
function bend(main:Track,joint:Attached,project:Locate,moved:(row:Moved)=>void){
  const {branch,routed}=joint,node=project(main,joint.x),foot=poseAt(main,node),x:Point=[foot.x,foot.y,foot.z]
  const before=branch.s[branch.s.length-1]
  branch.p=joint.head?branch.p.slice():branch.p.toReversed()
  branch.source=joint.head?branch.source.slice():branch.source.toReversed()
  if(flat(branch.p[0],x)>.001){
    branch.p.unshift(x)
    branch.source.unshift(branch.source[0])
  }else branch.p[0]=x
  branch.s=measure(branch.p)
  const total=branch.s[branch.s.length-1]
  const a=poseAt(branch,Math.min(3,total/2)),q=poseAt(main,node)
  const dir=(a.x-x[0])*q.tx+(a.z-x[2])*q.tz<0?-1:1
  const on=follow(main,node),raw=(u:number)=>{
    const r=poseAt(branch,u),hit=on(r.x,r.z)
    return {...hit,r}
  }
  const reach=Math.min(6,total/2),angle=Math.abs(raw(reach).y)/reach
  const room=dir>0?node:main.s[main.s.length-1]-node
  const t=Math.min(clamp(RADIUS/2*angle,.5,TANGENT),room-.5,total*.45)
  if(!routed&&t>.3){
    const y1=raw(t).y,slope=clamp((raw(Math.min(total,t+1)).y-y1)/Math.min(1,total-t),-3*Math.abs(y1)/(2*t),3*Math.abs(y1)/(2*t))
    const curve:Point[]=[],n=Math.max(2,Math.ceil(t))
    for(let i=0;i<n;i++){
      const w=i/n,q=poseAt(main,clamp(node+dir*t*(2*w-1),0,main.s[main.s.length-1]))
      const y=y1*w*w*(3-2*w)+slope*2*t*w*w*(w-1)
      curve.push([q.x-q.tz*y,q.y,q.z+q.tx*y])
    }
    const cut=find(branch.s,t),end=poseAt(branch,t)
    // Tell the wires above how far the track below them moved.
    for(let u=0;u<t;u+=1.5){
      const {r,y}=raw(u)
      // Right at the toe both tracks have their wires in the same place.
      if(Math.abs(y)<.2)continue
      const w=(u/t+1)/2,to=curve[Math.min(n-1,Math.round(w*n))],next=curve[Math.min(n-1,Math.round(w*n)+1)]
      const tx=next[0]-to[0],tz=next[2]-to[2],m=tx*tx+tz*tz,along=m?((r.x-to[0])*tx+(r.z-to[2])*tz)/m:0
      moved({from:[r.x,r.y,r.z],to:[to[0]+tx*along,r.y,to[2]+tz*along],tx:r.tx,tz:r.tz})
    }
    branch.source=[...curve.map(()=>branch.source[0]),...branch.source.slice(cut)]
    branch.p=[...curve,[end.x,end.y,end.z],...branch.p.slice(cut+1)]
    if(flat(branch.p[n],branch.p[n+1])<.001){
      branch.p.splice(n,1)
      branch.source.splice(n,1)
    }
    branch.s=measure(branch.p)
    // Both tracks lie on the same sleepers, so they are level until they part.
    const level=follow(main,node-dir*t)
    for(let i=0;i<branch.p.length&&branch.s[i]<90;i++){
      const [px,py,pz]=branch.p[i],hit=level(px,pz),w=clamp((Math.abs(hit.y)-APART)/2,0,1)
      if(w===1)break
      branch.p[i]=[px,hit.h+(py-hit.h)*w,pz]
    }
  }
  if(joint.head)branch.lead+=branch.s[branch.s.length-1]-before
  else{
    branch.p.reverse()
    branch.source.reverse()
    branch.s=measure(branch.p)
  }
}
type Locate=(track:Track,p:Point)=>number
/** Find where a point lies along a track, whose ends may have been bent since it was indexed. */
function locator(tracks:readonly Track[],cells:Map<number,Chunk[]>):Locate{
  const ids=new Map(tracks.map((track,i)=>[track,i])),raw=tracks.map(t=>({p:t.p,s:t.s}))
  return (track,p)=>{
    const id=ids.get(track)??-1,{p:q,s}=raw[id]
    let best=0,near=Infinity
    for(const c of cells.get(Math.floor(p[0]/CELL)*65536+Math.floor(p[2]/CELL))??[]){
      if(c.track!==id)continue
      for(let i=c.from;i<c.to;i++){
        const a=q[i],b=q[i+1],dx=b[0]-a[0],dz=b[2]-a[2]
        const t=clamp(((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1),0,1)
        const d=Math.hypot(a[0]+dx*t-p[0],a[2]+dz*t-p[2])
        if(d<near){near=d;best=s[i]+(s[i+1]-s[i])*t}
      }
    }
    return track.p===q?best:follow(track,best+track.lead)(p[0],p[2]).s
  }
}

/** Record how two tracks part, away from the toe or from both sides of a crossing. */
function sampled(main:Track,branch:Track,at:Point,toe:boolean,project:Locate){
  const node=project(main,at),from=toe?branch.s[0]:project(branch,at),length=branch.s[branch.s.length-1]
  const p=poseAt(main,node),q=poseAt(branch,from),dir=p.tx*q.tx+p.tz*q.tz<0?-1:1
  function walk(way:number){
    const rows:Sample[]=[],on=follow(main,node)
    for(let u=way>0?0:-STEP;Math.abs(u)<90;u+=way*STEP){
      const s=from+u
      if(s<branch.s[0]||s>length)break
      const b=poseAt(branch,s),hit=on(b.x,b.z)
      if(hit.beyond||Math.abs(hit.h-b.y)>.35)break
      rows.push({u,main:hit.s,branch:s,y:hit.y*dir})
      if(Math.abs(hit.y)>APART+.3)break
    }
    return rows
  }
  return {dir,samples:toe?walk(1):[...walk(-1).reverse(),...walk(1)]}
}

function shaped(main:Track,branch:Track,at:Point,toe:boolean,project:Locate):Shape{
  // Read the branch from its toe, whichever way it was mapped.
  const turn=toe&&flat(branch.p[0],at)>flat(branch.p[branch.p.length-1],at)?-1:1
  const view=turn>0?branch:{...branch,p:branch.p.toReversed()}
  if(turn<0)view.s=measure(view.p)
  const {dir,samples}=sampled(main,view,at,toe,project)
  if(turn<0)for(const row of samples)row.branch=branch.s[branch.s.length-1]-row.branch
  // Too short a meeting has nothing to draw.
  if(samples.length<3)samples.length=0
  return {dir,turn,samples}
}
/** Lay a switch where a branch is known to leave a track smoothly, `s` metres along it. */
export function joinAt(main:Track,branch:Track,s:number){
  const {x,y,z}=poseAt(main,s),at:Point=[x,y,z]
  const joint:Joint={main,branch,toe:true,open:true,at,shape:shaped(main,branch,at,true,()=>s)}
  main.joints.push(joint)
  branch.joints.push(joint)
  return joint
}

type Crossed={main:Track,branch:Track,at:Point}
/** Mapped tracks that cross each other away from their ends. */
function* crossings(tracks:readonly Track[],cells:Map<number,Chunk[]>):Work<Crossed[]>{
  const found:Crossed[]=[],seen=new Set<string>()
  for(const [cell,row] of cells)for(let i=0;i<row.length;i++,yield)for(let j=i+1;j<row.length;j++){
    const a=row[i],b=row[j]
    if(a.track===b.track||a.x0>b.x1||a.x1<b.x0||a.z0>b.z1||a.z1<b.z0)continue
    // Two chunks can share several cells. Compare them in the first one only.
    if(Math.floor(Math.max(a.x0,b.x0)/CELL)*65536+Math.floor(Math.max(a.z0,b.z0)/CELL)!==cell)continue
    const m=tracks[a.track],n=tracks[b.track]
    // Neighbours that stay on one side of each other cannot cross.
    const [ax,,az]=m.p[a.from],[bx,,bz]=m.p[a.to],long=Math.hypot(bx-ax,bz-az)
    const side=(p:Point)=>((p[0]-ax)*(bz-az)-(p[2]-az)*(bx-ax))/(long||1),u0=side(n.p[b.from]),u1=side(n.p[b.to])
    if(long>1&&Math.min(Math.abs(u0),Math.abs(u1))>2&&u0*u1>0)continue
    for(let k=a.from;k<a.to;k++){
      const p=m.p[k],q=m.p[k+1],dx=q[0]-p[0],dz=q[2]-p[2]
      if(Math.max(p[0],q[0])<b.x0||Math.min(p[0],q[0])>b.x1||Math.max(p[2],q[2])<b.z0||Math.min(p[2],q[2])>b.z1)continue
      for(let l=b.from;l<b.to;l++){
        const r=n.p[l],w=n.p[l+1],ex=w[0]-r[0],ez=w[2]-r[2],det=dx*ez-dz*ex
        const size=Math.hypot(dx,dz)*Math.hypot(ex,ez)
        if(Math.abs(det)<.02*size||size<1e-6)continue
        const t=((r[0]-p[0])*ez-(r[2]-p[2])*ex)/det,u=((r[0]-p[0])*dz-(r[2]-p[2])*dx)/det
        if(t<-1e-4||t>1.0001||u<-1e-4||u>1.0001)continue
        const at=mix(p,q,t)
        if(Math.abs(at[1]-r[1]-(w[1]-r[1])*u)>.3)continue
        const name=`${a.track} ${b.track} ${Math.round(at[0]/4)} ${Math.round(at[2]/4)}`
        if(seen.has(name))continue
        seen.add(name)
        found.push(a.track<b.track?{main:m,branch:n,at}:{main:n,branch:m,at})
      }
    }
  }
  return found
}

export type Plan={tracks:Track[],joints:Joint[],unresolved:Point[],lines:MappedLine[],
  /** Move a wire fitting with the track it hangs over. */
  shift(x:number,z:number):[number,number]}
export const planTurnouts=(mapped:readonly MappedLine[],routes?:readonly (readonly Point[])[])=>complete(turnoutPlan(mapped,routes))
/** Plan the whole railway in steps far shorter than a frame. */
export function* turnoutPlan(mapped:readonly MappedLine[],routes:readonly (readonly Point[])[]=[]):Work<Plan>{
  const {ends,nodes}=lineEnds(mapped)
  yield
  const lines=yield* thin(mapped,nodes)
  // Trains keep their timetable path, so a branch that one of them takes keeps its mapped shape.
  const probes=new Map<number,Point[]>(),spot=(x:number,z:number)=>Math.floor(x/8)*65536+Math.floor(z/8)
  const far=(p:Point,dx:number,dz:number)=>({x:p[0]+dx*14,z:p[2]+dz*14})
  const probe=(x:number,z:number)=>{
    for(const dx of [-2,2])for(const dz of [-2,2]){
      const k=spot(x+dx,z+dz)
      if(!probes.has(k))probes.set(k,[])
    }
  }
  for(const {points:p} of lines){
    for(const [a,b] of [[p[0],p[1]],[p[p.length-1],p[p.length-2]]]){
      const n=flat(a,b)||1,q=far(a,(b[0]-a[0])/n,(b[2]-a[2])/n)
      probe(q.x,q.z)
      probe(a[0],a[2])
    }
    for(let i=1;i<p.length-1;i++)if(corner(p,i)>=CORNER)probe(p[i][0],p[i][2])
    yield
  }
  for(const route of routes)for(let i=1,from=NaN;i<route.length;i++){
    const a=route[i-1],b=route[i],to=spot(b[0],b[2])
    probes.get(to)?.push(a,b)
    if(from!==to)probes.get(from)?.push(a,b)
    from=to
    if(!(i&255))yield
  }
  const used=(q:{x:number,z:number})=>{
    const row=probes.get(spot(q.x,q.z))??[]
    for(let i=0;i<row.length;i+=2){
      const a=row[i],b=row[i+1],ex=b[0]-a[0],ez=b[2]-a[2],t=clamp(((q.x-a[0])*ex+(q.z-a[2])*ez)/(ex*ex+ez*ez||1),0,1)
      if(Math.hypot(a[0]+ex*t-q.x,a[2]+ez*t-q.z)<.6)return true
    }
    return false
  }
  const routed=(p:Point,dx:number,dz:number)=>used(far(p,dx,dz))
  yield* connect(ends,nodes,routed)
  const {tracks,tips,place}=yield* chain(lines,ends),cells=yield* index(tracks),project=locator(tracks,cells)
  /** The tracks that run through a node. Where the map stops at a toe, the first track stands in for the one that ran on. */
  const owners=(node:Node)=>{
    const found=new Set([...node.through,...node.ends.filter(e=>e.link).map(e=>e.line)].map(line=>place[line]))
    return found.size?found:new Set([place[node.ends[0].line]])
  }
  const attached=new Map<Track,{main:Track,joint:Attached}[]>(),unresolved:Point[]=[]
  for(const tip of tips){
    yield
    const {track,head,end}=tip
    let main:Track|undefined,x=end.p
    if(end.node){
      // Several tracks can pass the node. The branch belongs to the one it runs along.
      let best=.8
      for(const other of owners(end.node)){
        if(other===track)continue
        const q=poseAt(other,project(other,end.p)),fit=Math.abs(q.tx*end.dx+q.tz*end.dz)
        if(fit>best&&Math.abs(q.y-end.p[1])<.4){best=fit;main=other}
      }
    }else{
      const hit=converge(tip,tracks,cells)
      if(hit){
        x=hit.x
        let near=.01
        for(const c of cells.get(Math.floor(x[0]/CELL)*65536+Math.floor(x[2]/CELL))??[]){
          const other=tracks[c.track]
          if(other===track||other===main)continue
          const q=poseAt(other,project(other,x)),d=Math.hypot(q.x-x[0],q.z-x[2])
          if(d<near){near=d;main=other}
        }
      }
    }
    if(!main)continue
    const row=attached.get(track)??[]
    row.push({main,joint:{branch:track,head,x,routed:routed(end.p,end.dx,end.dz)&&!!end.node}})
    attached.set(track,row)
  }
  const crossed=yield* crossings(tracks,cells)
  for(const track of tracks){
    ease(track,([x,,z])=>used({x,z}))
    yield
  }
  const shifts=new Map<number,Moved[]>()
  const moved=(row:Moved)=>{
    const k=spot(row.from[0],row.from[2]),near=shifts.get(k)
    if(near)near.push(row)
    else shifts.set(k,[row])
  }
  // Bend the main track before the branches that leave it.
  const order=new Set<Track>(),laid:{main:Track,branch:Track,at:Point,open:boolean}[]=[]
  function* lay(track:Track):Work{
    if(order.has(track))return
    order.add(track)
    for(const {main} of attached.get(track)??[])yield* lay(main)
    for(const {main,joint} of attached.get(track)??[]){
      bend(main,joint,project,moved)
      laid.push({main,branch:track,at:joint.x,open:!joint.routed})
      yield
    }
  }
  for(const track of tracks)yield* lay(track)
  /** Put the point machine beside the blades, where no other track runs. */
  function machine(main:Track,branch:Track,samples:readonly Sample[],dir:number){
    const q=poseAt(main,(samples.find(row=>Math.abs(row.y)>.01)??samples[0]).main),hand=samples[samples.length-1].y*dir<0?-1:1
    for(const side of [-hand,hand]){
      const p={...q,tx:-q.tx*side,tz:-q.tz*side},x=p.x+p.tz*1.95,z=p.z-p.tx*1.95
      const blocked=cells.get(Math.floor(x/CELL)*65536+Math.floor(z/CELL))?.some(({track})=>{
        if(tracks[track]===main||tracks[track]===branch)return false
        const at=poseAt(tracks[track],project(tracks[track],[x,q.y,z]))
        return Math.hypot(at.x-x,at.z-z)<1.9
      })
      if(!blocked)return p
    }
  }
  const joints:Joint[]=[],copies=new Set<Track>()
  function measured(main:Track,branch:Track,at:Point,toe:boolean):Shape{
    const shape=shaped(main,branch,at,toe,project),{samples,dir}=shape
    return toe&&samples.length?{...shape,machine:machine(main,branch,samples,dir)}:shape
  }
  function add(main:Track,branch:Track,at:Point,toe:boolean,open:boolean){
    let shape:Shape|undefined
    const joint:Joint={main,branch,toe,open,at,get shape(){return shape??=measured(main,branch,at,toe)}}
    // The map repeats some lengths of track on top of each other.
    if(toe&&(attached.get(branch)?.length??0)>1&&branch.s[branch.s.length-1]<90){
      const {samples}=joint.shape
      if(samples.length>=branch.s[branch.s.length-1]-2&&samples.every(row=>Math.abs(row.y)<.3)){
        copies.add(branch)
        return
      }
    }
    // Sleepers that meet under a crossover lie a few millimetres apart in height.
    if(toe)for(const other of branch.joints)if(other.branch===branch&&other.main!==main&&other.main.layer===main.layer)main.layer=(main.layer+1)%3
    joints.push(joint)
    main.joints.push(joint)
    branch.joints.push(joint)
  }
  for(const {main,branch,at,open} of laid){
    add(main,branch,at,true,open)
    yield
  }
  for(const {main,branch,at} of crossed){
    yield
    if(laid.some(j=>(j.main===main&&j.branch===branch||j.main===branch&&j.branch===main)&&flat(j.at,at)<8))continue
    add(main,branch,at,false,false)
  }
  for(const {track,head,end} of tips)if(!attached.get(track)?.some(a=>a.joint.head===head))unresolved.push(end.p)
  // Joints find their shape later and hold on to all that is known here. The routes are of no use to them.
  probes.clear()
  return {tracks:tracks.filter(t=>!copies.has(t)),joints:joints.filter(j=>!copies.has(j.main)&&!copies.has(j.branch)),unresolved,lines,
    shift(x:number,z:number):[number,number]{
      let best:[number,number]=[x,z],near=.8
      for(const dx of [-1,1])for(const dz of [-1,1])for(const {from,to,tx,tz} of shifts.get(spot(x+dx,z+dz))??[]){
        const d=Math.hypot(from[0]-x,from[2]-z)
        if(d<near&&Math.abs((x-from[0])*tz-(z-from[2])*tx)<.1){near=d;best=[x+to[0]-from[0],z+to[2]-from[2]]}
      }
      return best
    }}
}

/** The special rails of one joint, and the plain rails they replace. */
export function fittings(joint:Joint):Fittings{
  if(joint.fittings)return joint.fittings
  const {main,branch,toe,shape:{samples,dir,turn}}=joint,strips:Strip[]=[],skips:Fittings['skips']=[]
  if(!samples.length)return joint.fittings={strips,skips}
  const first=samples[0].u,last=samples[samples.length-1].u
  const row=(u:number)=>{
    const i=clamp(Math.floor(u-first),0,samples.length-2),a=samples[i],b=samples[i+1],t=clamp((u-a.u)/(b.u-a.u),0,1)
    return {main:a.main+(b.main-a.main)*t,branch:a.branch+(b.branch-a.branch)*t,y:a.y+(b.y-a.y)*t}
  }
  const ways=[{track:main,on:'main',way:dir},{track:branch,on:'branch',way:turn}] as const
  /** Lay a rail along one of the two tracks. Offsets are to the right, facing away from the toe. */
  function lay(k:0|1,a:number,b:number,edges:(u:number,y:number)=>[number,number],dull=false,guard?:Strip['guard']){
    a=clamp(a,first,last);b=clamp(b,first,last)
    if(b-a<.01)return
    const {track,on,way}=ways[k],n=Math.ceil((b-a)/1.2)
    let from=row(a),[l,r]=edges(a,from.y)
    for(let i=1;i<=n;i++){
      const u=a+(b-a)*i/n,to=row(u),[l1,r1]=edges(u,to.y)
      strips.push({a:poseAt(track,from[on]),b:poseAt(track,to[on]),l:l*way,r:r*way,l1:l1*way,r1:r1*way,dull,guard})
      from=to;l=l1;r=r1
    }
  }
  function range(k:0|1,side:number,a:number,b:number){
    const {track,on,way}=ways[k],u=row(clamp(a,first,last))[on],v=row(clamp(b,first,last))[on]
    return {track,skip:{side:side*way,a:Math.min(u,v),b:Math.max(u,v)}}
  }
  function skip(k:0|1,side:number,a:number,b:number){
    const part=range(k,side,a,b)
    if(part.skip.b-part.skip.a>.001)skips.push(part)
  }
  /** Places where the axes stand `y` apart. */
  function reach(y:number){
    const found:number[]=[]
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i]
      if(a.y===b.y||(a.y-y)*(b.y-y)>0||b.y===y&&i<samples.length-1)continue
      found.push(a.u+(b.u-a.u)*(y-a.y)/(b.y-a.y))
    }
    return found
  }
  const end=samples[samples.length-1].y,hand=end<0?-1:1
  if(toe){
    // Blades: the inner rail of each track thins out against the outer rail of the other.
    const whole=reach(hand*HEAD)[0]??last,start=Math.min(whole*.2,reach(hand*.006)[0]??0),free=reach(hand*THROW)[0]??last
    for(const k of [0,1] as const){
      const side=k?-hand:hand,gap=(k===1)===joint.open
      const until=gap?free:whole
      skip(k,side,0,until)
      lay(k,start,until,(_,y)=>{
        // The open blade leaves a wheel flange room to pass behind it.
        const stand=gap?Math.max(0,THROW-Math.abs(y)):0
        return [side*(FACE-stand),side*(FACE-stand+clamp(Math.abs(y),.006,HEAD))]
      })
    }
  }
  for(const sign of [-1,1])for(const nose of reach(sign*FROG)){
    // The common crossing. The point faces the way the tracks part.
    const out=Math.sign((row(clamp(nose+.5,first,last)).y-row(clamp(nose-.5,first,last)).y)*sign)||1
    const at=(y:number)=>{
      const hits=reach(sign*y)
      return hits.length?hits.reduce((a,b)=>Math.abs(b-nose)<Math.abs(a-nose)?b:a):out>0?last:first
    }
    const throat=at(FROG-FLANGE),point=at(FROG+.012),whole=at(FROG+2*HEAD)
    const span=(k:0|1,a:number,b:number,edges:(u:number,y:number)=>[number,number],dull=false)=>lay(k,Math.min(a,b),Math.max(a,b),edges,dull)
    for(const k of [0,1] as const){
      const side=k?-sign:sign
      skip(k,side,throat,whole)
      span(k,point,whole,(_,y)=>[side*FACE,side*(FACE+Math.min(HEAD,(Math.abs(y)-FROG)/2))])
      const tail=nose+out*1.7,wing=FACE-FLANGE
      span(k,throat,tail,()=>[side*(wing-HEAD),side*wing],true)
      span(k,tail,tail+out*.35,u=>{
        const w=wing-Math.abs(u-tail)*.12
        return [side*(w-HEAD),side*w]
      },true)
      const guard=FACE-CHECK,beside=range(k,-side,nose-2.3,nose+2.3),flare=(u:number)=>Math.max(0,Math.abs(u-nose)-1.8)*.1
      for(const [a,b] of [[-2.3,-1.8],[-1.8,1.8],[1.8,2.3]])lay(k,nose+a,nose+b,u=>
        [-side*(guard-.06-flare(u)),-side*(guard-flare(u))],true,beside)
    }
  }
  if(!toe)for(const u of reach(0))for(const side of [-1,1]){
    // The obtuse crossings, where rails of the same hand meet at an elbow.
    const rise=Math.sign(row(clamp(u+.5,first,last)).y-row(clamp(u-.5,first,last)).y)*side
    const at=(y:number)=>{
      const hits=reach(side*y)
      return hits.length?hits.reduce((a,b)=>Math.abs(b-u)<Math.abs(a-u)?b:a):u
    }
    const wide=HEAD+FLANGE
    skip(0,side,u,at(wide))
    skip(1,side,at(-wide),u)
    const guard=FACE-FLANGE
    for(const [k,far] of [[0,u+rise*1.6],[1,u-rise*1.6]] as const)
      lay(k,Math.min(u,far),Math.max(u,far),()=>[side*(guard-.06),side*guard],true)
  }
  return joint.fittings={strips,skips}
}

/** A check rail has no place where a second crossing interrupts the rail beside it. */
export function crowded(joint:Joint,{track,skip}:NonNullable<Strip['guard']>){
  return track.joints.some(other=>other!==joint&&flat(other.at,joint.at)<200&&fittings(other).skips.some(s=>
    s.track===track&&s.skip.side===skip.side&&s.skip.a<skip.b&&s.skip.b>skip.a))
}

/** The joints that reach one length of a track. */
export function jointsAlong(track:Track,s:number,n:number){
  const a=poseAt(track,s),b=poseAt(track,s+n)
  return track.joints.filter(joint=>{
    // No joint reaches further than its longest walk and the curve before the mapped point.
    const {at}=joint
    if(Math.min(Math.hypot(at[0]-a.x,at[2]-a.z),Math.hypot(at[0]-b.x,at[2]-b.z))>130)return false
    const {samples}=joint.shape,on=track===joint.main?'main':'branch'
    if(!samples.length)return false
    const u=samples[0][on],v=samples[samples.length-1][on]
    return Math.max(u,v)>=s&&Math.min(u,v)<=s+n
  })
}

/** Where a joint stands at one place along one of its tracks. */
function apart({shape:{samples}}:Joint,on:'main'|'branch',s:number){
  if(!samples.length)return null
  const a=samples[0],b=samples[samples.length-1]
  if((s-a[on])*(s-b[on])>0)return null
  let i=1
  while(i<samples.length-1&&(s-samples[i][on])*(s-samples[i-1][on])>0)i++
  const p=samples[i-1],q=samples[i],t=clamp((s-p[on])/(q[on]-p[on]||1),0,1),y=p.y+(q.y-p.y)*t
  return Math.abs(y)<APART?{y,branch:p.branch+(q.branch-p.branch)*t}:null
}

/** How far a sleeper reaches to each side at one place, or nothing where another track carries it. */
export function sleeperAt(track:Track,s:number,joints=track.joints,depth=0):{lo:number,hi:number,long:boolean}|null{
  let lo=-TIE,hi=TIE,long=false
  for(const joint of joints){
    const {main,branch,shape:{dir,turn}}=joint,on=track===main?'main':'branch',row=apart(joint,on,s)
    if(!row)continue
    if(on==='branch'){
      if(!depth)return null
      continue
    }
    long=true
    // In a crossover the nearer track carries the link, and its sleepers stop short of the other's.
    let nearest=true,room=TIE
    for(const [i,other] of branch.joints.entries()){
      if(other===joint||other.branch!==branch)continue
      const gap=apart(other,'branch',row.branch)
      if(!gap)continue
      const y=Math.abs(gap.y)-Math.abs(row.y)
      if(y<-1e-6||y<1e-6&&i<branch.joints.indexOf(joint))nearest=false
      room=Math.min(room,Math.max(.95,Math.abs(gap.y)-TIE-.05))
    }
    if(!nearest)continue
    const inner=depth<2?sleeperAt(branch,row.branch,branch.joints,depth+1):null
    const left=inner?dir*turn>0?inner.lo:-inner.hi:-TIE,right=inner?dir*turn>0?inner.hi:-inner.lo:TIE
    lo=Math.min(lo,row.y*dir+Math.max(left,left<-TIE?left:-room))
    hi=Math.max(hi,row.y*dir+Math.min(right,right>TIE?right:room))
  }
  return {lo,hi,long}
}

import type {Way} from './map.js'
import {joint} from '../gates.js'

// Joined road sections and the junctions between them, packed for a transfer
// out of the worker. Nothing here depends on the position of the player.
export interface Net {
  points:Float32Array     // x and z of every vertex
  first:Uint32Array       // first vertex of each section, with one past the last
  from:Int32Array
  to:Int32Array           // junction at either end
  rank:Uint8Array
  flags:Uint8Array
  open:Uint8Array         // who may drive it and gets somewhere: cars along the line 1 and against it 2, buses 4 and 8
  forward:Uint8Array
  back:Uint8Array
  speed:Float32Array
  daily:Float32Array
  length:Float32Array
  at:Uint32Array          // sections meeting at each junction
  meet:Int32Array
  rim:Uint8Array          // 1 on the edge of the region, 2 where a road meets a tram street
  door:Uint8Array         // at the end of the line: 1 a car can turn into the tram street, 2 out of it; at the start 4 and 8.
                          // 16 and 32 where that end or start lies on the street, so only a turn leads on
}
/** The bit of a road for one direction, for a car or a bus. */
export const pass=(back:boolean,bus=false)=>(back?2:1)<<(bus?2:0)
export const BRIDGE=1,RING=2,ONEWAY=4
export type Bounds=readonly [number,number,number,number]

const cell=48
const bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)
const key=(x:number,z:number)=>(Math.round(x*10)+1048576)*4194304+Math.round(z*10)+1048576
interface Section {p:number[];way:Way;dead?:boolean}

// Split ways where they meet. The map drops shared vertices when it simplifies
// a line, so also join an end lying on another road and roads crossing on one level.
// Roads packed with the city keep every shared vertex: others only cross above or below.
function sections(ways:readonly Way[],exact:boolean){
  const lines=ways.map(w=>w.p.slice()),uses=new Map<number,number>()
  for(const p of lines){
    const seen=new Set<number>()
    for(let i=0;i<p.length;i+=2)seen.add(key(p[i],p[i+1]))
    for(const k of seen)uses.set(k,(uses.get(k)??0)+1)
  }
  const grid=new Map<number,number[]>()
  lines.forEach((p,w)=>{
    for(let i=2;i<p.length;i+=2){
      const x0=Math.min(p[i-2],p[i])-2,x1=Math.max(p[i-2],p[i])+2,z0=Math.min(p[i-1],p[i+1])-2,z1=Math.max(p[i-1],p[i+1])+2
      for(let u=Math.floor(x0/cell);u<=Math.floor(x1/cell);u++)for(let v=Math.floor(z0/cell);v<=Math.floor(z1/cell);v++){
        const k=u+65536*v,row=grid.get(k)
        if(row)row.push(w,i)
        else grid.set(k,[w,i])
      }
    }
  })
  interface Cut {i:number;t:number;x:number;z:number}
  const cuts=new Map<number,Cut[]>()
  const nodes=new Set<number>()
  function cut(w:number,i:number,t:number,x:number,z:number){
    const row=cuts.get(w)
    if(row)row.push({i,t,x,z})
    else cuts.set(w,[{i,t,x,z}])
    nodes.add(key(x,z))
  }
  if(!exact)lines.forEach((p,w)=>{
    for(const i of [0,p.length-2]){
      const x=p[i],z=p[i+1],k=key(x,z)
      nodes.add(k)
      if(uses.get(k)!>1)continue
      let best=1.7*1.7,hit:[number,number,number]|undefined
      const row=grid.get(bin(x,z))??[]
      for(let j=0;j<row.length;j+=2){
        const o=row[j],s=row[j+1]
        if(o===w||ways[o].bridge!==ways[w].bridge)continue
        const q=lines[o],dx=q[s]-q[s-2],dz=q[s+1]-q[s-1],d=dx*dx+dz*dz
        if(!d)continue
        const t=((x-q[s-2])*dx+(z-q[s-1])*dz)/d
        if(t<=0||t>=1)continue
        const off=(q[s-2]+t*dx-x)**2+(q[s-1]+t*dz-z)**2
        if(off<best){best=off;hit=[o,s,t]}
      }
      if(hit)cut(hit[0],hit[1],hit[2],x,z)
    }
  })
  if(!exact)for(const row of grid.values())for(let a=0;a<row.length;a+=2)for(let b=a+2;b<row.length;b+=2){
    const u=row[a],v=row[b]
    if(u===v||ways[u].bridge||ways[v].bridge)continue
    const p=lines[u],i=row[a+1],q=lines[v],j=row[b+1]
    const ax=p[i]-p[i-2],az=p[i+1]-p[i-1],bx=q[j]-q[j-2],bz=q[j+1]-q[j-1],det=ax*bz-az*bx
    if(Math.abs(det)<1e-6)continue
    const ox=q[j-2]-p[i-2],oz=q[j-1]-p[i-1],s=(ox*bz-oz*bx)/det,t=(ox*az-oz*ax)/det
    // Leave a crossing at a shared vertex to the vertex itself.
    if(s<=.001||s>=.999||t<=.001||t>=.999)continue
    const x=Math.round((p[i-2]+s*ax)*10)/10,z=Math.round((p[i-1]+s*az)*10)/10
    // The same pair can share several grid cells.
    if(cuts.get(u)?.some(c=>c.i===i&&c.x===x&&c.z===z))continue
    cut(u,i,s,x,z)
    cut(v,j,t,x,z)
  }
  for(const [k,n] of uses)if(n>1)nodes.add(k)
  const result:Section[]=[]
  lines.forEach((p,w)=>{
    const extra=cuts.get(w)?.sort((a,b)=>b.i-a.i||b.t-a.t)??[]
    for(const {i,x,z} of extra)p.splice(i,0,x,z)
    let start=0
    for(let i=2;i<p.length;i+=2)if(i===p.length-2||nodes.has(key(p[i],p[i+1]))){
      const part=[p[start],p[start+1]]
      for(let j=start+2;j<=i;j+=2)if(p[j]!==part[part.length-2]||p[j+1]!==part[part.length-1])part.push(p[j],p[j+1])
      if(part.length>2)result.push({p:part,way:ways[w]})
      start=i
    }
  })
  return result
}
function size(p:readonly number[]){
  let d=0
  for(let i=2;i<p.length;i+=2)d+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1])
  return d
}
function reversed(p:readonly number[]){
  const q:number[]=[]
  for(let i=p.length-2;i>=0;i-=2)q.push(p[i],p[i+1])
  return q
}
// Fewer, longer sections where one road simply carries on.
function join(rows:Section[]){
  const ends=new Map<number,Section[]>()
  const at=(s:Section,last:boolean)=>key(s.p[last?s.p.length-2:0],s.p[last?s.p.length-1:1])
  const put=(k:number,s:Section)=>{const row=ends.get(k);if(row)row.push(s);else ends.set(k,[s])}
  for(const s of rows){put(at(s,false),s);put(at(s,true),s)}
  for(const [k,pair] of ends){
    if(pair.length!==2)continue
    const [a,b]=pair,u=a.way,v=b.way
    if(a===b||u.rank!==v.rank||u.oneway!==v.oneway||u.bridge!==v.bridge||u.ring!==v.ring||
      u.forward!==v.forward||u.back!==v.back||Math.abs(u.speed-v.speed)>.1||Math.abs(u.daily-v.daily)>1||u.open!==v.open)continue
    // A bridge stays whole, for its ends to give the height of the deck.
    if(!u.bridge&&size(a.p)+size(b.p)>240)continue
    let p=a.p,q=b.p
    if(u.oneway||u.forward!==u.back||((u.open??0)>>1^(u.open??0))&5){
      if(at(a,true)!==k&&at(b,true)===k)[p,q]=[q,p]
      if(key(p[p.length-2],p[p.length-1])!==k||key(q[0],q[1])!==k)continue
    }else{
      if(at(a,true)!==k)p=reversed(p)
      if(key(q[0],q[1])!==k)q=reversed(q)
    }
    b.dead=true
    a.p=[...p,...q.slice(2)]
    const far=key(q[q.length-2],q[q.length-1]),near=key(p[0],p[1])
    for(const end of [far,near]){
      const row=ends.get(end)
      if(row)for(let i=0;i<row.length;i++)if(row[i]===b)row[i]=a
    }
    ends.set(k,[])
  }
  return rows.filter(r=>!r.dead)
}

export const turn=(ax:number,az:number,bx:number,bz:number)=>Math.atan2(ax*bz-az*bx,ax*bx+az*bz)
// Heading over the first few metres, so a short kink at the junction does not count.
export function heading(net:Pick<Net,'points'|'first'>,e:number,last:boolean):[number,number]{
  const {points:p,first}=net,a=first[e],b=first[e+1]-1,step=last?-1:1,o=last?b:a
  let i=o+step
  while(i!==(last?a:b)&&Math.hypot(p[2*i]-p[2*o],p[2*i+1]-p[2*o+1])<9)i+=step
  const x=(p[2*i]-p[2*o])*step,z=(p[2*i+1]-p[2*o+1])*step,d=Math.hypot(x,z)||1
  return [x/d,z/d]
}
export function joins(net:Net,angle:number,e:number,f:number){
  const into=net.rank[e],out=net.rank[f],apart=net.flags[e]&net.flags[f]&ONEWAY&&!((net.flags[e]|net.flags[f])&RING)
  // Between the two sides of a divided road there is no room to turn back.
  return Math.abs(angle)<(into===5&&out===5?.7:into===5?.9:out===5?1.15:apart?1.9:2.25)
}
// Whether a section ends on the tracks of a street, where no other road carries on from it.
export function kerbed(net:Net,e:number,last:boolean){return !!(net.door[e]&(last?16:32))}
// Sections a driver can take from the end of this one: section and direction in turn.
export function exits(net:Net,e:number,against:boolean,bus=false){
  const node=against?net.from[e]:net.to[e],[x,z]=heading(net,e,!against),s=against?-1:1,result:number[]=[]
  for(let i=net.at[node];i<net.at[node+1];i++){
    const f=net.meet[i]
    if(f===e)continue
    for(const back of [false,true]){
      if((back?net.to[f]:net.from[f])!==node||!(net.open[f]&pass(back,bus))||kerbed(net,f,back)||kerbed(net,e,!against))continue
      const [u,v]=heading(net,f,back),k=back?-1:1
      if(joins(net,turn(x*s,z*s,u*k,v*k),e,f))result.push(f,back?1:0)
    }
  }
  return result
}

// Estimates from the street map do not name roundabouts, so theirs can lack an arc.
export function build(ways:readonly Way[],rails:ArrayLike<number>,bounds:Bounds,exact=true,lanes:ArrayLike<number>=[]):Net{
  const rows=join(sections(ways,exact))
  const ids=new Map<number,number>(),parent:number[]=[]
  const node=(x:number,z:number)=>{
    const k=key(x,z)
    let id=ids.get(k)
    if(id===undefined){id=parent.length;ids.set(k,id);parent.push(id)}
    return id
  }
  const find=(i:number):number=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  const lengths=rows.map(r=>size(r.p)),ends=rows.map(({p})=>[node(p[0],p[1]),node(p[p.length-2],p[p.length-1])])
  // One junction covers every node joined by a stretch too short to queue on.
  const span=new Float64Array(parent.length)
  // Wide junctions of divided main roads leave longer stretches in the middle.
  const inner:boolean[]=new Array(rows.length).fill(false)
  // The arms of a roundabout stay apart, however short its arcs and islands are.
  const ringed=new Uint8Array(parent.length)
  if(exact)rows.forEach(({way},i)=>{if(way.ring)for(const v of ends[i])ringed[v]=1})
  for(const i of rows.map((_,i)=>i).sort((a,b)=>lengths[a]-lengths[b]||a-b))inner[i]=(({way})=>{
    const a=find(ends[i][0]),b=find(ends[i][1]),short=lengths[i]<7
    if(way.ring?!exact||!short||a===b:lengths[i]>(way.rank===5?30:way.rank>2?46:26))return false
    if(!way.ring&&(ringed[a]||ringed[b])&&(!short||ringed[a]&&ringed[b]))return false
    if(a===b)return true
    if(span[a]+span[b]+lengths[i]>(way.rank>2?130:72))return false
    parent[a]=b
    ringed[b]|=ringed[a]
    span[b]+=span[a]+lengths[i]
    return true
  })(rows[i])
  // A stretch from a junction back to itself lies inside it. The turns cover it.
  rows.forEach(({way},i)=>{if(!way.ring&&lengths[i]<90&&find(ends[i][0])===find(ends[i][1]))inner[i]=true})
  const kept=rows.map((_,i)=>i).filter(i=>!inner[i]),n=kept.length
  const total=kept.reduce((s,i)=>s+rows[i].p.length/2,0)
  const names=new Map<number,number>()
  const slot=(i:number)=>{const k=find(i);let v=names.get(k);if(v===undefined)names.set(k,v=names.size);return v}
  const net:Net={points:new Float32Array(2*total),first:new Uint32Array(n+1),from:new Int32Array(n),to:new Int32Array(n),
    rank:new Uint8Array(n),flags:new Uint8Array(n),open:new Uint8Array(n),forward:new Uint8Array(n),back:new Uint8Array(n),
    speed:new Float32Array(n),daily:new Float32Array(n),length:new Float32Array(n),
    at:new Uint32Array(0),meet:new Int32Array(0),rim:new Uint8Array(0),door:new Uint8Array(n)}
  // The interacting controller owns the streets with tracks on them and the lanes it
  // drives beside a track. A road that only passes a tram line belongs to this layer.
  const trams=new Set<number>(),tight=20,reach=20
  const bins=(rows:ArrayLike<number>,size:number)=>{
    const grid=new Map<number,number[]>()
    for(let i=0;i<rows.length;i+=size){
      const k=Math.floor(rows[i]/tight)+65536*Math.floor(rows[i+1]/tight),row=grid.get(k)
      if(row)row.push(i)
      else grid.set(k,[i])
    }
    return (x:number,z:number,test:(i:number)=>boolean)=>{
      const k=Math.floor(x/tight)+65536*Math.floor(z/tight)
      for(let u=-1;u<2;u++)for(let v=-1;v<2;v++)if(grid.get(k+u+65536*v)?.some(test))return true
      return false
    }
  }
  const track=bins(rails,2),driven=bins(lanes,4)
  // 0 clear of the tracks, 1 along or across them, 2 and 4 where only the start or the end touches them.
  function shared(p:readonly number[],half:number){
    let done=0,ends=0
    const total=p.reduce((s,_,i)=>i>1&&i%2===0?s+Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]):s,0),stub=Math.min(24,total*.4)
    for(let i=2;i<p.length;i+=2){
      const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],d=Math.hypot(dx,dz)||1,m=Math.max(1,Math.ceil(d/5))
      for(let j=0;j<=m;j++){
        const x=p[i-2]+dx*j/m,z=p[i-1]+dz*j/m,within=(r:number)=>(q:number)=>(rails[q]-x)**2+(rails[q+1]-z)**2<r*r
        if(!track(x,z,within(reach))||!(track(x,z,within(half))||driven(x,z,q=>(lanes[q]-x)**2+(lanes[q+1]-z)**2<64&&
          Math.abs(lanes[q+2]*dx+lanes[q+3]*dz)>.8*d)))continue
        const s=done+d*j/m
        if(s<stub)ends|=2
        else if(s>total-stub)ends|=4
        else return 1
      }
      done+=d
    }
    return ends
  }
  let cursor=0
  const touching:[number,number][]=[]
  kept.forEach((i,e)=>{
    const {p,way}=rows[i]
    net.first[e]=cursor/2
    net.points.set(p,cursor)
    cursor+=p.length
    net.from[e]=slot(ends[i][0]);net.to[e]=slot(ends[i][1])
    net.rank[e]=way.rank;net.speed[e]=way.speed;net.daily[e]=way.daily;net.length[e]=lengths[i]
    net.forward[e]=way.forward;net.back[e]=way.oneway?0:way.back
    net.flags[e]=(way.bridge?BRIDGE:0)|(way.ring?RING:0)|(way.oneway?ONEWAY:0)
    const tracks=way.bridge?0:shared(p,(way.forward+(way.oneway?0:way.back))*1.7+3.2)
    if(tracks===1||tracks&&lengths[i]<30){trams.add(net.from[e]);trams.add(net.to[e])}
    else if(tracks)touching.push([e,tracks])
    net.open[e]=lengths[i]<6||tracks===1||tracks&&lengths[i]<30?0:(way.open??15)&(way.oneway?5:15)
  })
  net.first[n]=total
  const count=names.size,at=net.at=new Uint32Array(count+1)
  for(let e=0;e<n;e++){at[net.from[e]+1]++;if(net.to[e]!==net.from[e])at[net.to[e]+1]++}
  for(let i=0;i<count;i++)at[i+1]+=at[i]
  const fill=at.slice(),meet=net.meet=new Int32Array(at[count])
  for(let e=0;e<n;e++){meet[fill[net.from[e]]++]=e;if(net.to[e]!==net.from[e])meet[fill[net.to[e]]++]=e}
  // A side road only touches the tracks where it meets the street. Anywhere else it crosses them.
  const streets=new Set(trams)
  for(const [e,ends] of touching)if((!(ends&2)||streets.has(net.from[e]))&&(!(ends&4)||streets.has(net.to[e])))
    net.door[e]=(ends&2?32:0)|(ends&4?16:0)
  else{net.open[e]=0;trams.add(net.from[e]);trams.add(net.to[e])}
  const rim=net.rim=new Uint8Array(count)
  for(const i of trams)rim[i]=2
  for(let e=0;e<n;e++)for(const last of [false,true]){
    const i=last?net.first[e+1]-1:net.first[e],x=net.points[2*i],z=net.points[2*i+1]
    if(x<bounds[0]+120||z<bounds[1]+120||x>bounds[2]-120||z>bounds[3]-120)rim[last?net.to[e]:net.from[e]]=1
  }
  // Side roads carry on where a car can turn into the lanes of a tram street, or out of them.
  for(let e=0;e<n;e++)if(net.open[e])for(const last of [false,true]){
    if(rim[last?net.to[e]:net.from[e]]!==2)continue
    const back=Math.min(12,net.length[e]*.4),[x,z,ux,uz]=place(net,e,last?net.length[e]-back:back),s=last?1:-1
    if(driven(x,z,q=>(lanes[q]-x)**2+(lanes[q+1]-z)**2<16&&Math.abs(lanes[q+2]*ux+lanes[q+3]*uz)>.9))continue
    if(driven(x,z,q=>joint(x,z,ux*s,uz*s,lanes[q],lanes[q+1],lanes[q+2],lanes[q+3])<Infinity))net.door[e]|=last?1:4
    if(driven(x,z,q=>joint(x,z,ux*s,uz*s,lanes[q],lanes[q+1],-lanes[q+2],-lanes[q+3])<Infinity))net.door[e]|=last?2:8
  }
  prune(net)
  return net
}

// The place and heading at a distance along a road.
function place(net:Net,e:number,s:number):[number,number,number,number]{
  const {points:p,first}=net
  let i=first[e]+1
  for(;;i++){
    const x=p[2*i-2],z=p[2*i-1],dx=p[2*i]-x,dz=p[2*i+1]-z,d=Math.hypot(dx,dz)||1
    if(s<=d||i===first[e+1]-1)return [x+dx*Math.min(1,s/d),z+dz*Math.min(1,s/d),dx/d,dz/d]
    s-=d
  }
}

// A driver never enters a street with no way on, and nobody appears at its closed end.
/** Close the sections a caller has other plans for, and whatever then leads nowhere. */
export function close(net:Net,taken:(x:number,z:number,tx:number,tz:number)=>boolean){
  const {points:p,first}=net,changed:number[]=[]
  for(let e=0;e<net.from.length;e++){
    if(!net.open[e])continue
    for(let i=first[e]+1;i<first[e+1];i++){
      const dx=p[2*i]-p[2*i-2],dz=p[2*i+1]-p[2*i-1],d=Math.hypot(dx,dz)
      if(!d||!taken(p[2*i-2]+dx/2,p[2*i-1]+dz/2,dx/d,dz/d))continue
      net.open[e]=0
      for(const v of [net.from[e],net.to[e]])for(let j=net.at[v];j<net.at[v+1];j++)changed.push(net.meet[j])
      break
    }
  }
  if(changed.length)prune(net,changed)
}
export function prune(net:Net,seeds?:readonly number[]){
  const {at,meet,rim}=net,queue=seeds?[...seeds]:Array.from(net.from,(_,e)=>e)
  while(queue.length){
    const e=queue.pop()!,was=net.open[e]
    // Cars and buses each need a way on of their own.
    for(const bus of [false,true])for(const back of [false,true]){
      const bit=pass(back,bus)
      if(!(net.open[e]&bit))continue
      const goal=back?net.from[e]:net.to[e],start=back?net.to[e]:net.from[e]
      const ends=(node:number,door:number)=>rim[node]===1||rim[node]===2&&(net.rank[e]>2||!!(net.door[e]&door))
      const onward=ends(goal,back?4:1)||exits(net,e,back,bus).length
      let reached=ends(start,back?2:8)
      for(let i=at[start];i<at[start+1]&&!reached;i++){
        const f=meet[i]
        for(const b of [false,true])if(f!==e&&net.open[f]&pass(b,bus)&&(b?net.from[f]:net.to[f])===start){
          const row=exits(net,f,b,bus)
          for(let j=0;j<row.length;j+=2)if(row[j]===e&&!!row[j+1]===back)reached=true
        }
      }
      if(!onward||!reached)net.open[e]&=~bit
    }
    if(net.open[e]!==was)for(const v of [net.from[e],net.to[e]])for(let i=at[v];i<at[v+1];i++)queue.push(meet[i])
  }
}

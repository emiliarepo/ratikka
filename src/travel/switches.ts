import {list,numbers,record} from '../core/rc.js'
import type {Route} from '../core/route.js'
import type {Meeting} from '../core/trackbed.js'

type Point=readonly number[]
/** The middle of a mapped track, as x, height and z. */
export interface Mapped {points:readonly Point[]}
/** A place where three rails or more meet, and the lines that leave it, each from there on. */
interface Switch {x:number;y:number;z:number;legs:Point[][]}

/** Metres of a square in which switches are kept, and between two looks along a route. */
const SQUARE=24,LOOK=12
/** How near a route runs through a switch of its own, how far apart two heights are different railways, and how far a leg is followed. */
const ON=.7,ABOVE=2.5,LEG=60
/** Two tracks lie so far apart where the inner rails cross. */
const GAUGE=1.45

const place=(x:number,z:number)=>Math.round(x*20)+'_'+Math.round(z*20)
const square=(x:number,z:number)=>Math.floor(x/SQUARE)+'_'+Math.floor(z/SQUARE)

/** The mapped tracks of a city, or none where it has no railway. */
export function railwayOf(paths:unknown):readonly Mapped[]{
  if(!record(paths)||!record(paths.rata)||!list(paths.rata.lines))return []
  return paths.rata.lines.filter((line):line is Mapped=>record(line)&&list(line.points)&&line.points.length>1&&line.points.every(p=>numbers(p)&&p.length===3))
}
/** Every switch of the mapped railway. A line ends in the middle of another one there, or three of them end together. */
function find(lines:readonly Mapped[]){
  const ends=new Map<string,number>(),nodes=new Map<string,Switch>()
  for(const {points} of lines)for(const p of [points[0],points[points.length-1]])if(p)ends.set(place(p[0],p[2]),0)
  for(const {points} of lines)for(const [i,[x,y,z]] of points.entries()){
    const key=place(x,z)
    if(!ends.has(key))continue
    let node=nodes.get(key)
    if(!node)nodes.set(key,node={x,y,z,legs:[]})
    if(i>0)node.legs.push(points.slice(0,i+1).reverse())
    if(i<points.length-1)node.legs.push(points.slice(i))
  }
  const squares=new Map<string,Switch[]>()
  for(const node of nodes.values()){
    if(node.legs.length<3)continue
    const key=square(node.x,node.z),row=squares.get(key)
    if(row)row.push(node)
    else squares.set(key,[node])
  }
  return squares
}
/** Metres along the route to where a leg has moved a gauge away from it, or nothing for a leg that the route follows. */
function leaves(route:Route,s:number,leg:Point[]){
  let way=0
  for(let i=1;i<leg.length&&way<LEG;i++){
    const [ax,,az]=leg[i-1],[bx,,bz]=leg[i],long=Math.hypot(bx-ax,bz-az),n=Math.max(1,Math.ceil(long/2))
    for(let k=1;k<=n;k++){
      const at=way+long*k/n,p=route.nearest(ax+(bx-ax)*k/n,az+(bz-az)*k/n,s-at-3,s+at+3)
      if(p.distance>=GAUGE)return p.s
    }
    way+=long
  }
}

/** Finds the points that a train runs over, also those that lead to tracks where nothing of ours goes. */
export function switches(lines:readonly Mapped[]){
  let squares:ReturnType<typeof find>|undefined
  return (route:Route):Meeting[]=>{
    squares??=find(lines)
    const met=new Set<Switch>(),found:Meeting[]=[]
    for(let s=0;s<route.length;s+=LOOK){
      const {x,y,z}=route.pose(s)
      for(const dx of [-1,1])for(const dz of [-1,1])for(const node of squares.get(square(x+dx*SQUARE/2,z+dz*SQUARE/2))??[]){
        if(met.has(node)||Math.abs(node.y-y)>ABOVE||Math.hypot(node.x-x,node.z-z)>LOOK)continue
        met.add(node)
        const at=route.nearest(node.x,node.z,s-LOOK-2,s+LOOK+2)
        if(at.distance>ON)continue
        // The blades lie where the two tracks are still one, and the inner rails cross where they are a gauge apart.
        const frogs=node.legs.map(leg=>leaves(route,at.s,leg)).filter(frog=>frog!==undefined)
        if(!frogs.length)continue
        found.push({s:at.s,kind:'points'},...frogs.map(s=>({s,kind:'points' as const})))
      }
    }
    return found.sort((a,b)=>a.s-b.s)
  }
}

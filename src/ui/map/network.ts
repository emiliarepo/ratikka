import {mapColours} from './palette.js'
import type {Location,MapStop,Network,Projection,XY} from './data.js'
import {colour} from './palette.js'
import type {Direction} from '../trip/lines.js'

const offsets={a:0,b:0,dx:0,dz:0,shared:false}
type Node=typeof offsets & {line:string;x:number;z:number;tx:number;tz:number}
export {colour}
export const clean=(name:string)=>name.replace(/ \(M\)$/,'').replace('Katajanokan term.','Katajanokan terminaali')

export function linePath(c:CanvasRenderingContext2D,points:XY[]){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
}

export function stroke(c:CanvasRenderingContext2D,ink:string,width:number){
  c.strokeStyle=ink;c.lineWidth=width;c.stroke()
}

export interface DrawnLine {key:string; line:string; rail:boolean; shape:XY[]; stops:readonly MapStop[]}
type Path=Pick<DrawnLine,'line'|'shape'>
interface Service {key:string; path:XY[]; stops:readonly MapStop[]}

/** The whole network is the line choice itself, so a line on offer always has a drawn path. */
export function drawnLines(rows:readonly Pick<Direction,'key'|'line'|'vehicle'>[],network:Network,services:readonly Service[]):DrawnLine[]{
  return rows.map(({key,line,vehicle})=>{
    const metro=services.find(s=>s.key===key)
    if(metro)return {key,line,rail:true,shape:metro.path,stops:metro.stops}
    const route=network.routes[key]
    if(!route)throw Error('No map path for line '+line)
    return {key,line,rail:!!vehicle,shape:route.shape,
      stops:route.stops.map(([code,name,x,z])=>({code,name,x,z}))}
  })
}

// 1 and 1T share a colour, and share one lane where they share a street.
const family=(line:string)=>parseInt(line,10)

// Resample the display lines on a common metre grid. A second pass matches
// parallel neighbours, even if the HSL paths have opposite travel directions.
// `reach` is how many metres apart they may run and still lie side by side.
function bundle(main:readonly Path[],hero:string,reach:number){
  const active=family(hero)
  const grid=new Map<number,Node[]>(),size=Math.max(24,reach),cell=(x:number,z:number)=>Math.floor(x/size)*10000+Math.floor(z/size)
  const paths=main.map(({line,shape})=>{
    const nodes:Node[]=[]
    for(let i=1;i<shape.length;i++){
      const [x,z]=shape[i-1],[u,v]=shape[i],len=Math.hypot(u-x,v-z)
      if(!len)continue
      const n=Math.ceil(len/10)
      for(let j=0;j<n;j++){
        const a=x+(u-x)*j/n,b=z+(v-z)*j/n,id=cell(a,b)
        const node={...offsets,x:a,z:b,line,tx:(u-x)/len,tz:(v-z)/len}
        const bucket=grid.get(id)??[]
        if(!bucket.length)grid.set(id,bucket)
        bucket.push(node);nodes.push(node)
      }
    }
    const [x,z]=shape[shape.length-1],{tx,tz}=nodes[nodes.length-1]
    nodes.push({...offsets,x,z,line,tx,tz})
    return {nodes,line}
  })
  for(const {nodes,line} of paths){
    for(const n of nodes){
      const id=cell(n.x,n.z),own=family(line),near=new Map([[own,{n,d:0}]])
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        for(const m of grid.get(id+i*10000+j)||[]){
          const other=family(m.line)
          if(other===own||Math.abs(n.tx*m.tx+n.tz*m.tz)<.93)continue
          const d=(n.x-m.x)**2+(n.z-m.z)**2
          if(d<reach*reach&&d<(near.get(other)?.d??Infinity))near.set(other,{n:m,d})
        }
      }
      const lines=[...near.keys()].sort((a,b)=>a-b)
      const master=near.get(active)?.n||near.get(lines[0])?.n||n
      const dx=-master.tz,dz=master.tx
      const delta=(master.x-n.x)*dx+(master.z-n.z)*dz
      const rank=lines.indexOf(own)-(near.has(active)?lines.indexOf(active):(lines.length-1)/2)
      n.a=n.x+dx*delta;n.b=n.z+dz*delta;n.dx=dx*rank;n.dz=dz*rank;n.shared=near.has(active)
    }
  }
  // Blend lane offsets over a short approach to each split. The unshifted
  // service geometry remains the source of every playable position.
  for(const {nodes} of paths){
    const average=nodes.map((n,i)=>{
      let a=0,b=0,x=0,z=0,total=0
      for(let j=Math.max(i-3,0);j<=Math.min(i+3,nodes.length-1);j++){
        const m=nodes[j],weight=4-Math.abs(i-j)
        a+=(m.a-m.x)*weight;b+=(m.b-m.z)*weight
        x+=m.dx*weight;z+=m.dz*weight;total+=weight
      }
      return {a:n.x+a/total,b:n.z+b/total,dx:x/total,dz:z/total}
    })
    nodes.forEach((n,i)=>Object.assign(n,average[i]))
  }
  return paths.filter(p=>p.line!==hero)
}

// Pick one point on the source alignment, independent of screen size and
// zoom-dependent stroke sampling. Prefer clear spans near the middle.
export function badgeIndex(count:number,at:(i:number)=>XY,stops:readonly Location[],covered:(x:number,z:number)=>boolean){
  let best=-1,score=-1
  const stride=Math.max(1,Math.floor(count/256))
  for(let i=0;i<count;i+=stride){
    const [x,z]=at(i)
    let room=500**2
    for(const stop of stops)room=Math.min(room,(x-stop.x)**2+(z-stop.z)**2)
    const value=room/(1+Math.abs(2*i/(count-1||1)-1))
    if(value>score&&covered(x,z)){best=i;score=value}
  }
  return best
}

/** Whether a path comes within so many metres of a point. Most of a line is far away, so it looks at the box of a stretch first. */
export function passes(path:readonly XY[],[x,z]:XY,reach:number){
  for(let i=1;i<path.length;i++){
    const a=path[i-1][0],b=path[i-1][1],u=path[i][0],v=path[i][1]
    if(x-a>reach&&x-u>reach||a-x>reach&&u-x>reach||z-b>reach&&z-v>reach||b-z>reach&&v-z>reach)continue
    const dx=u-a,dz=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
    if(Math.hypot(x-a-dx*t,z-b-dz*t)<=reach)return true
  }
  return false
}

// Trains share tracks and a colour, so put each number on a stretch of its own.
// Without one, keep the numbers far from each other and from the ends.
export function railBadges(rails:readonly Path[]){
  const placed:XY[]=[]
  // Compare thinned paths: every point against every other line's full path takes most of a second.
  const thin=rails.map(({shape})=>{
    const stride=Math.ceil(shape.length/300)
    return shape.filter((_,i)=>i%stride===0||i===shape.length-1)
  })
  return thin.map(points=>{
    const alone=points.filter(p=>thin.every(other=>other===points||!passes(other,p,150)))
    const own=alone.length?alone:points,avoid=[...placed,own[0],own[own.length-1]]
    const room=(p:XY)=>Math.min(...avoid.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1])))
    const best=own.reduce((a,b)=>room(b)>room(a)?b:a)
    placed.push(best)
    const step=Math.ceil(own.length/12)
    return [best,...own.filter((_,i)=>i%step===0)]
  })
}

export function networkLayer(network:Network,covered:(x:number,z:number)=>boolean){
  const routes=Object.values(network.routes)
  const get=(line:string)=>routes.filter(r=>r.line===line)
  let numbered='',badges:XY[][]=[]
  const prepare=(rows:readonly DrawnLine[],active:string,reach:number)=>{
    const rails=rows.filter(r=>r.rail),id=String(rails.map(r=>r.key))
    if(id!==numbered){numbered=id;badges=railBadges(rails)}
    const trams=bundle(rows.filter(r=>!r.rail),active,reach).map(({nodes,line})=>{
      const stops=rows.find(r=>r.line===line)!.stops
      return {line,nodes,index:badgeIndex(nodes.length,i=>[nodes[i].a,nodes[i].b],stops,covered)}
    })
    return {trams,rails:rails.map((r,i)=>({...r,spots:badges[i]})).filter(r=>r.line!==active)}
  }
  let bundles:ReturnType<typeof prepare>={trams:[],rails:[]},anchor:string|undefined
  /** Every line as the overview shows it, with the width of its stroke. */
  function drawing({k,screen,w}:Pick<Projection,'k'|'screen'|'w'>,active:string,rows:readonly DrawnLine[],reach=11){
    const id=active+' '+reach+' '+rows.map(r=>r.key)
    if(anchor!==id){
      anchor=id
      bundles=prepare(rows,active,reach)
    }
    const width=Math.min(4.5,Math.max(1.6,k*9)),hero=Math.min(7,Math.max(4,w*.005))
    // Lanes side by side would cover whole districts when the region fills the screen.
    const spread=Math.min(1,Math.max(.3,k/.12))
    // From the middle zooms on, no line may cover the next one.
    const least=(width+.3)*Math.min(1,Math.max(0,(k-.02)/.025))
    const trams=bundles.trams.map(({line,nodes,index})=>{
      const points=nodes.map((n):XY=>{
        const [u,v]=screen(n.a,n.b)
        const gap=Math.max(least,(width+1.2)*spread)+(n.shared?(hero-width)/2+1:0)*Math.max(spread,least&&.7)
        return [u+n.dx*gap,v+n.dz*gap]
      })
      const step=Math.max(1,Math.floor(points.length/24))
      return {line,points,badges:[points[index],...points.filter((_,i)=>i%step===0)].filter(Boolean)}
    })
    const rails=bundles.rails.map(({line,shape,spots})=>
      ({line,points:shape.map(p=>screen(...p)),badges:spots.map(p=>screen(...p))}))
    return {trams,rails,width}
  }
  // Lines on both sides of a wide street are one bundle from afar and two close up. Joining
  // them takes a moment, so a hand that moves the map keeps the bundles it has.
  let joined=11
  const joining=(k:number)=>k>.6?11:k>.3?18:k>.12?28:40
  function overview(c:CanvasRenderingContext2D,view:Projection,active:string,rows:readonly DrawnLine[],moving=false,colours=mapColours()){
    if(!moving)joined=joining(view.k)
    const {trams,rails,width}=drawing(view,active,rows,joined)
    for(const [group,size] of [[trams,width],[rails,Math.max(2.6,width)]] as const){
      for(const {points} of group){linePath(c,points);stroke(c,colours.paper,size+2.2)}
      for(const {line,points} of group){linePath(c,points);stroke(c,colours.route(line),size)}
    }
    return [...rails,...trams]
  }
  return {get,drawing,overview}
}

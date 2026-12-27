import {mapColours} from './palette.js'
import type {Location,MapStop,Network,Projection,XY} from './data.js'
import {colour} from './palette.js'
import type {Direction} from '../trip/lines.js'
import {places,steps,stretches,type Place,type Stretch} from './line-labels.js'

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
    const nodes=steps(shape).map((step):Node=>({...offsets,...step,line}))
    for(const node of nodes.slice(0,-1)){
      const id=cell(node.x,node.z),bucket=grid.get(id)??[]
      if(!bucket.length)grid.set(id,bucket)
      bucket.push(node)
    }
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

export function networkLayer(network:Network,covered:(x:number,z:number)=>boolean){
  const routes=Object.values(network.routes)
  const get=(line:string)=>routes.filter(r=>r.line===line)
  const prepare=(rows:readonly DrawnLine[],active:string,reach:number)=>{
    const trams=bundle(rows.filter(r=>!r.rail),active,reach).map(({nodes,line})=>({line,nodes}))
    return {trams,rails:rows.filter(r=>r.rail&&r.line!==active)}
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
    const trams=bundles.trams.map(({line,nodes})=>{
      const points=nodes.map((n):XY=>{
        const [u,v]=screen(n.a,n.b)
        const gap=Math.max(least,(width+1.2)*spread)+(n.shared?(hero-width)/2+1:0)*Math.max(spread,least&&.7)
        return [u+n.dx*gap,v+n.dz*gap]
      })
      return {line,points}
    })
    const rails=bundles.rails.map(({line,shape})=>({line,points:shape.map(p=>screen(...p))}))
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
  let shared:{id:string;all:Stretch[]}|undefined,standing:{id:string;list:Place[]}|undefined
  /** The places for the labels of every line but the chosen one, which has its own. */
  function labelPlaces(rows:readonly DrawnLine[],active:string){
    const id=String(rows.map(r=>r.key))
    if(shared?.id!==id)shared={id,all:stretches(rows,rows.flatMap(r=>r.stops))}
    const own=active+' '+id
    if(standing?.id!==own)standing={id:own,list:places(shared.all,active,covered)}
    return standing.list
  }
  /** Lets go of the joined lanes until the next drawing. */
  function release(){
    anchor=undefined
    bundles={trams:[],rails:[]}
  }
  return {get,drawing,overview,labelPlaces,release}
}

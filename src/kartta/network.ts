import {mapColours} from './palette.js'
import type {Location,Network,Projection,XY} from './data.js'
import {colour} from './palette.js'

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

// Resample the display lines on a common metre grid. A second pass matches
// parallel neighbours, even if the HSL paths have opposite travel directions.
function bundle(main:Network["routes"][string][],active:string){
  const grid=new Map<number,Node[]>(),cell=(x:number,z:number)=>Math.floor(x/24)*10000+Math.floor(z/24)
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
      const id=cell(n.x,n.z),near=new Map([[line,{n,d:0}]])
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        for(const m of grid.get(id+i*10000+j)||[]){
          if(m.line===line||Math.abs(n.tx*m.tx+n.tz*m.tz)<.93)continue
          const d=(n.x-m.x)**2+(n.z-m.z)**2
          if(d<120&&d<(near.get(m.line)?.d??Infinity))near.set(m.line,{n:m,d})
        }
      }
      const lines=[...near.keys()].sort((a,b)=>Number(a)-Number(b))
      const master=near.get(active)?.n||near.get(lines[0])?.n||n
      const dx=-master.tz,dz=master.tx
      const delta=(master.x-n.x)*dx+(master.z-n.z)*dz
      const rank=lines.indexOf(line)-(near.has(active)?lines.indexOf(active):(lines.length-1)/2)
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
  return paths.filter(p=>p.line!==active)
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
  const lines=[...new Set(routes.map(r=>r.line))].sort((a,b)=>a.localeCompare(b,'fi',{numeric:true}))
  const get=(line:string)=>routes.filter(r=>r.line===line)
  const prepare=(active:string)=>bundle(lines.filter(s=>s===active||/^\d+$/.test(s)).map(line=>get(line)[0]),active)
    .map(({nodes,line})=>{
      const stops=get(line)[0].stops.map(([,,x,z])=>({x,z}))
      const index=badgeIndex(nodes.length,i=>[nodes[i].a,nodes[i].b],stops,covered)
      return {line,nodes,index}
    })
  let bundles:ReturnType<typeof prepare>=[],anchor:string|undefined
  function overview(c:CanvasRenderingContext2D,{k,screen,w}:Projection,active:string){
    if(anchor!==active){
      anchor=active
      bundles=prepare(active)
    }
    const width=Math.min(4.5,Math.max(2.15,k*9)),hero=Math.min(7,Math.max(4,w*.005))
    const projected=bundles.map(({line,nodes,index})=>{
      const points=nodes.map((n):XY=>{
        const [u,v]=screen(n.a,n.b)
        const gap=width+1.2+(n.shared?(hero-width)/2+1:0)
        return [u+n.dx*gap,v+n.dz*gap]
      })
      return {line,points,badge:points[index]}
    })
    const colours=mapColours()
    for(const {points} of projected){linePath(c,points);stroke(c,colours.paper,width+2.2)}
    for(const {line,points} of projected){linePath(c,points);stroke(c,colours.route(line),width)}
    return projected
  }
  return {lines,get,overview}
}

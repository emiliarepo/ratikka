// Exercise the active checkout's actual Ground.move and fitted profiles.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const web=resolve(process.argv[2]||'web')
const moduleAt=name=>import(pathToFileURL(resolve(web,name)))
const {Ground,hydrate,cellKey}=await moduleAt('core/spatial.js')
const {fitBridges,section}=await moduleAt('bridges/index.js')
const read=name=>JSON.parse(gunzipSync(readFileSync(resolve(web,'city',name+'.rc'))))
const meta=JSON.parse(readFileSync(resolve(web,'city/city.json')))
const paths=read('paths')
paths.bridges=fitBridges(paths.bridges,paths.routes)
const g=new Ground(meta,paths,section)
function sample(x,z,y){
  const key=cellKey(x,z)
  if(g.keys.has(key)&&!g.tiles.has(key))g.tiles.set(key,hydrate(read('tiles/'+key)))
  return g.surface(x,z,y)
}
// A scratch variant only. Change centimetre samples in memory, never the RC.
if(process.argv.includes('--trial')){
  for(const b of paths.bridges){
    const ends={slab:[0,1],cable:[1],passage:b.left<5?[0]:[]}[b.kind]||[]
    for(const end of ends){
      const [x,y,z,u,v]=b.points.at(-end)
      for(let i=Math.floor(x)-32;i<x+32;i++)for(let k=Math.floor(z)-32;k<z+32;k++){
        const d=((i-x)*u+(k-z)*v)*(end?1:-1)
        const side=(k-z)*u-(i-x)*v
        if(d< -1.5||d>17||side<5||side>b.right+4)continue
        sample(i,k)
        const t=g.tiles.get(cellKey(i,k))
        if(!t)continue
        const idx=(k-t.z)*193+i-t.x
        const h=t.h[idx]/100
        if(h<=meta.sea+.048)continue
        const fade=a=>Math.min(1,Math.max(0,a))
        const weight=fade((17-d)/16)*fade((side-5)/3)*fade((b.right+4-side)/3)
        t.h[idx]=Math.round(100*(h+weight*Math.max(0,y-.035-h)))
      }
    }
  }
}
if(process.argv.includes('--walk')){
  const lines=JSON.parse(readFileSync(0,'utf8'))
  const results=[]
  for(const [id,points] of Object.entries(lines))for(const direction of [1,-1]){
    const ordered=direction===1?points:points.slice().reverse()
    const p={...sample(...ordered[0])}
    const row={id,direction,x:p.x,z:p.z,ok:!p.blocked}
    if(p.blocked)row.reason='start '+p.kind
    for(const [x,z] of ordered.slice(1)){
      if(!row.ok)break
      const q=sample(x,z,p.y)
      if(!g.move(p,x-p.x,z-p.z)){
        Object.assign(row,{ok:false,x,z,reason:q.blocked?'blocked '+q.kind:'step '+q.kind,dy:q.y-p.y})
      }
    }
    results.push(row)
  }
  console.log(JSON.stringify(results))
  process.exit(0)
}
if(process.argv.includes('--lines')){
  const lines=JSON.parse(readFileSync(0,'utf8'))
  const results=[]
  for(const [id,points] of Object.entries(lines)){
    let wet=0,blocked=0,maxDrop=0,last=null,worst=null,firstWet=null
    for(const [x,z] of points){
      const q=sample(x,z)
      if(q.blocked)blocked++
      if(q.kind==='water'){wet++;firstWet??=[x,z]}
      if(last&&Math.abs(q.y-last.y)>maxDrop){
        maxDrop=Math.abs(q.y-last.y)
        worst=[x,z]
      }
      last=q
    }
    results.push({id,samples:points.length,wet,blocked,maxDrop,firstWet,worst})
  }
  console.log(JSON.stringify(results))
  process.exit(0)
}
const rows=[]
for(const b of paths.bridges){
  if(b.kind==='passage'&&b.left>5)continue
  for(const end of [0,1]){
    const [x,,z,u,v]=b.points.at(-end)
    for(let side=Math.ceil(-b.left*2)/2;side<b.right;side+=.5){
      const lane=section(b,end?b.b-b.a-1:1,side)
      if(lane.blocked)continue
      for(const step of [.1,.3])for(const direction of [1,-1]){
        const position=d=>[x-v*side+u*d,z+u*side+v*d]
        const start=direction*(end?1:-1)*-3
        const p={...sample(...position(start))}
        const row={bridge:b.name,end,side,lane:lane.kind,step,direction,x:p.x,z:p.z,ok:!p.blocked}
        if(p.blocked)row.reason='start '+p.kind
        for(let i=1;row.ok&&i<=Math.round(6/step);i++){
          const [a,c]=position(start*(1-i*step/3))
          const q=sample(a,c,p.y)
          if(!g.move(p,a-p.x,c-p.z)){
            Object.assign(row,{ok:false,x:a,z:c,reason:q.blocked?'blocked '+q.kind:'step '+q.kind,dy:q.y-p.y})
          }
        }
        rows.push(row)
      }
    }
  }
}
console.log(JSON.stringify(rows))

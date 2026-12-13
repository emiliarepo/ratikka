// Compare the near terrain triangle plane to each side of every deck stripe.
// Also check what breaks at progressively coarser terrain steps in the distance.
import {readFileSync as read} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const web=resolve(process.argv.slice(2).find(x=>!x.startsWith('--'))??'web')
const load=name=>import(pathToFileURL(resolve(web,name)))
const {frame}=await load('bridges/frame.js')
const {profile,length}=await load('bridges/profile.js')
const {fitBridges}=await load('bridges/fit.js')
const unpack=name=>JSON.parse(gunzipSync(read(resolve(web,'city',name+'.rc'))))
const ids=new Set(JSON.parse(read(resolve(web,'city/city.json'))).cells)
const raw=unpack('paths')
const heights=new Map()
function terrain(x,z,step){
  const i=Math.floor(x/192),j=Math.floor(z/192)
  const key=i+'_'+j
  if(!ids.has(key))return -2
  if(!heights.has(key)){
    const h=Buffer.from(unpack('tiles/'+key).h,'base64')
    heights.set(key,new Int16Array(h.buffer,h.byteOffset,h.byteLength/2))
  }
  const h=heights.get(key),u=(x-192*i)/step,v=(z-192*j)/step
  const p=step*(193*Math.floor(v)+Math.floor(u))
  const a=h[p],b=h[p+step],c=h[p+193*step],d=h[p+194*step]
  const du=u%1,dv=v%1
  return (du+dv<=1?a+(b-a)*du+(c-a)*dv:d+(c-d)*(1-du)+(b-d)*(1-dv))*.01
}
const spans=fitBridges(raw.bridges,raw.routes)
const report=[]
for(const span of spans){
  const l=length(span)
  for(const end of [0,1]){
    const h=[1,2,4].map(step=>({step,peak:-1e9,clashes:0,samples:0}))
    const byLane={}
    for(let d=.05;d<Math.min(l/2,80);d+=.3){
      const s=end?l-d:d
      const pt=frame(span,s)
      for(const lane of profile(span,s).strips){
        const {a,b,low,high}=lane
        const n=Math.max(Math.ceil((b-a)/.33),2)
        for(let i=0;i<n;++i){
          const u=(i+.17)/(n-.66),r=a+(b-a)*u
          const [x,y,z]=pt(r,low+(high-low)*u)
          for(const row of h){
            const dy=terrain(x,z,row.step)-y
            if(dy>row.peak)Object.assign(row,{peak:dy,d,r,x,z,lane:lane.kind})
            if(dy>-.003){
              ++row.clashes
              if(row.step===1)byLane[lane.kind]=(byLane[lane.kind]??0)+1
            }
            row.samples++
          }
        }
      }
    }
    const result={name:span.name,end,h,byLane}
    report.push(result)
    if(!process.argv.includes('--json'))console.log(span.name,end,h.map(q=>q.clashes+'/'+q.samples+' ('+Math.round(q.peak*1000)+' mm)').join('  '),h[0].lane,h[0].d.toFixed(1),Math.round(h[0].r),byLane)
  }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(report))
if(process.argv.includes('--strict')&&report.some(r=>r.h.some(t=>t.clashes>0)))process.exitCode=1

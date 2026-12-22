// Compare the near terrain triangle plane to each side of every deck stripe.
// Also check what breaks at progressively coarser terrain steps in the distance.
import {readFileSync as read} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {asRecord,loadWeb} from './bridge-walks.mjs'

type Span={name:string}
interface Lane{a:number;b:number;low:number;high:number;kind:string}
interface TerrainProbe{
  step:number
  peak:number|null
  clashes:number
  samples:number
  missing:number
  missingAtLanding:number
  firstMissing?:{x:number;z:number;d:number;lane:string}
  d?:number
  r?:number
  x?:number
  z?:number
  lane?:string
}
const web=resolve(process.argv.slice(2).find(x=>!x.startsWith('--'))??'web')
const {frame}=await loadWeb<{frame:(span:Span,s:number)=>(r:number,y:number)=>[number,number,number]}>(web,'town/bridges/frame.js','frame')
const {profile,length}=await loadWeb<{profile:(span:Span,s:number)=>{strips:Lane[]};length:(span:Span)=>number}>(web,'town/bridges/profile.js','profile','length')
const {fitBridges}=await loadWeb<{fitBridges:(bridges:unknown,routes:unknown)=>Span[]}>(web,'town/bridges/fit.js','fitBridges')
const unpack=(name:string)=>asRecord(JSON.parse(gunzipSync(read(resolve(web,'city',name+'.rc'))).toString()),name+'.rc')
const {cells,tileSize}=asRecord(JSON.parse(read(resolve(web,'city/city.json'),'utf8')),'city metadata')
if(!Array.isArray(cells)||!cells.every((key:unknown)=>typeof key==='string'))throw new Error('Invalid terrain cell list')
const ids=new Set(cells)
if(typeof tileSize!=='number'||!Number.isInteger(tileSize)||tileSize<4||tileSize%4)throw new Error('Unsupported bridge audit tile size')
const size=tileSize
const raw=unpack('paths')
const heights=new Map<string,Int16Array>()
function terrain(x:number,z:number,step:number){
  const i=Math.floor(x/size),j=Math.floor(z/size)
  const key=i+'_'+j
  if(!ids.has(key))return null
  let h=heights.get(key)
  if(!h){
    const encoded=unpack('tiles/'+key).h
    if(typeof encoded!=='string')throw new Error('Invalid terrain heights: '+key)
    const bytes=Buffer.from(encoded,'base64')
    if(bytes.length!==2*(size+1)**2)throw new Error('Invalid terrain heights: '+key)
    h=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2)
    heights.set(key,h)
  }
  const u=(x-size*i)/step,v=(z-size*j)/step
  const stride=size+1
  const p=step*(stride*Math.floor(v)+Math.floor(u))
  const a=h[p],b=h[p+step],c=h[p+stride*step],d=h[p+(stride+1)*step]
  const du=u%1,dv=v%1
  return (du+dv<=1?a+(b-a)*du+(c-a)*dv:d+(c-d)*(1-du)+(b-d)*(1-dv))*.01
}
const spans=fitBridges(raw.bridges,raw.routes)
const report=[]
for(const span of spans){
  const l=length(span)
  for(const end of [0,1]){
    const h=[1,2,4].map((step):TerrainProbe=>({step,peak:null,clashes:0,samples:0,missing:0,missingAtLanding:0}))
    const byLane:Record<string,number>={}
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
            const ground=terrain(x,z,row.step)
            if(ground===null){
              row.missing++
              if(d<=4)row.missingAtLanding++
              row.firstMissing??={x,z,d,lane:lane.kind}
              continue
            }
            const dy=ground-y
            if(row.peak===null||dy>row.peak)Object.assign(row,{peak:dy,d,r,x,z,lane:lane.kind})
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
    if(!process.argv.includes('--json'))console.log(span.name,end,h.map(q=>q.clashes+'/'+q.samples+(q.peak===null?' (no data)':' ('+Math.round(q.peak*1000)+' mm)')+(q.missing?' + '+q.missing+' missing':'')).join('  '),h[0].lane,h[0].d?.toFixed(1),h[0].r===undefined?null:Math.round(h[0].r),byLane)
  }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(report))
if(process.argv.includes('--strict')&&(!report.length||report.some(r=>r.h.some(t=>t.clashes>0||t.missingAtLanding>0||!t.samples))))process.exitCode=1

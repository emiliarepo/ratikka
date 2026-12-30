// Finds house fronts with a part that leans out of them, where every window seems to lean too.
//
//   node qa/leaning_fronts.mjs web/city             the worst, those along the trams first
//   node qa/leaning_fronts.mjs NEW/city LIVE/city   fails when a house leans more than in the live city
//
// `drawn` is what the game shows, after src/town/buildings/upright.ts, and `survey` what the map holds. Both are square
// metres of wall times the sine of their lean. Mansards, battered walls and
// houses with a model of their own do not count. Close by, a house with a station doorway keeps its survey. It takes ten seconds.
import {fork} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {finite,list,record} from '../web/core/rc.js'
import {slant,upright} from '../web/town/buildings/upright.js'
import {bytes,cutRows} from '../web/town/ground/spatial.js'
import {replacements} from '../web/town/landmarks/replacements.js'

interface Lean {id:string;address:string;survey:number;drawn:number;x:number;y:number;z:number;tram:number}
const unpack=(path:string):unknown=>JSON.parse(gunzipSync(readFileSync(path)).toString())
const PARTS=4,NEAR=60

function* scan(city:string,part:number):Generator<Lean>{
  const network=unpack(resolve(city,'network.rc')),tracks:number[][]=[]
  if(!record(network)||!record(network.routes))throw Error('Bad network')
  for(const route of Object.values(network.routes))if(record(route)&&list(route.shape)){
    const line=route.shape.filter((p):p is number[]=>list(p)&&p.every(finite))
    for(let i=1;i<line.length;i++)tracks.push([...line[i-1],...line[i]])
  }
  const tram=(x:number,z:number)=>tracks.reduce((least,[a,b,c,d])=>{
    const l=(c-a)**2+(d-b)**2,t=l?Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/l)):0
    return Math.min(least,Math.hypot(x-a-t*(c-a),z-b-t*(d-b)))
  },Infinity)
  for(const name of readdirSync(resolve(city,'tiles')).sort().filter((_,i)=>i%PARTS===part)){
    const tile=unpack(resolve(city,'tiles',name))
    if(!record(tile)||!finite(tile.i)||!finite(tile.k)||!list(tile.buildings))continue
    const cx=tile.i*192+96,cz=tile.k*192+96
    for(const b of tile.buildings){
      if(!record(b)||!b.mesh||typeof b.id!=='string'||replacements.has(b.id)||typeof b.tri!=='string')continue
      const tri=b.wide?bytes(b.tri,Int32Array):bytes(b.tri,Int16Array),survey=slant(tri)
      if(survey.worst===undefined)continue
      const [parts]=list(b.rings)?b.rings:[],outline=list(parts)&&list(parts[0])?parts[0].filter((p):p is [number,number]=>list(p)&&p.length===2&&p.every(finite)):[]
      const drawn=slant(upright(tri,cutRows(b.cuts),outline,cx,cz)),q=survey.worst*9
      const [x,y,z]=[0,1,2].map(k=>(tri[q+k]+tri[q+k+3]+tri[q+k+6])/300)
      yield {id:b.id,address:typeof b.address==='string'?b.address:'',survey:survey.sum,drawn:drawn.sum,x:x+cx,y,z:z+cz,tram:tram(x+cx,z+cz)}
    }
  }
}

const self=fileURLToPath(import.meta.url)
const measure=async(city:string)=>(await Promise.all(Array.from({length:PARTS},(_,part)=>new Promise<Lean[]>((done,fail)=>{
  const found:Lean[]=[],child=fork(self,[city],{env:{...process.env,LEANING_PART:String(part)}})
  child.on('message',row=>{found.push(row as Lean)})
  child.on('exit',code=>code?fail(Error(`Could not read ${city}`)):done(found))
})))).flat()

const [city,live]=process.argv.slice(2)
if(!city)throw Error('Usage: node qa/leaning_fronts.mjs CITY [LIVE]')
if(process.send&&process.env.LEANING_PART!==undefined){
  for(const row of scan(city,Number(process.env.LEANING_PART)))process.send(row)
  process.disconnect()
}else{
  const found=await measure(city),near=found.filter(l=>l.tram<=NEAR)
  const total=(rows:Lean[],of:'survey'|'drawn')=>Math.round(rows.reduce((sum,l)=>sum+l[of],0))
  const lines=(rows:Lean[],of:'survey'|'drawn')=>rows.filter(l=>l[of]>1).length
  for(const [name,rows] of [['along the trams',near],['whole region',found]] as const)
    console.log(`${name}: ${rows.length} houses, survey ${total(rows,'survey')} m² (${lines(rows,'survey')} over 1), drawn ${total(rows,'drawn')} m² (${lines(rows,'drawn')} over 1)`)
  const row=(l:Lean)=>`${l.id} ${l.address}: drawn ${l.drawn.toFixed(1)}, survey ${l.survey.toFixed(1)}, at ${l.x.toFixed(0)},${l.y.toFixed(0)},${l.z.toFixed(0)}, ${l.tram.toFixed(0)} m from a tram`
  const worst=(rows:Lean[])=>rows.sort((a,b)=>b.drawn-a.drawn).slice(0,15).map(row).join('\n')
  console.log(`\nWorst along the trams\n${worst(near)}\n\nWorst elsewhere\n${worst(found.filter(l=>l.tram>NEAR))}`)
  if(live){
    const before=new Map((await measure(live)).map(l=>[l.id,l.drawn])),grown=found.filter(l=>l.drawn>(before.get(l.id)??0)+1)
    console.log(`\n${grown.length} houses lean more than in ${live}`)
    for(const l of grown)console.log(row(l))
    if(grown.length)process.exitCode=1
  }
}

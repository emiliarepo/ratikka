import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {crossings,keys,routes,sharing,tracks,trackOf,ways} from '../qa/train-yard.mjs'
import {DutyTable} from '../web/travel/duties.js'
import {Separation,type TrafficEntry,type TrafficTable} from '../web/travel/separation.js'

// The terminus of qa/models/TrainYard.tla, with whole trains that brake and wait by the compiled rules.
const date='2026-12-14',START=30000,SIDE=37
interface Train {way:number,at:number,turns:boolean}
/** Each train keeps to its own plan, however badly the plans fit together. */
function scene(trains:readonly Train[]){
  const row=(trip_id:string,times:number[],more={})=>({date,trip_id,arrivals:times,departures:times,...more})
  const none=Object.fromEntries(Object.keys(routes).map(key=>[key,[]]))
  const own=trains.map(({way,at,turns},i)=>{
    const come=START+at,leave=turns?come+400:come,out=keys.out(trackOf(way))
    const table=new DutyTable(routes,{week:date,routes:{...none,
      ...turns?{[keys.in(way)]:[row('in'+i,[come,come+250],{next:date+'/'+out+'/out'+i})]}:{},
      [out]:[row('out'+i,[leave,leave+250])]}},{},[])
    for(const run of table.byId.values())run.live=true
    return table
  })
  const table:TrafficTable={routes,charts:own[0].charts,sharing,crossings,byId:new Map(),at:time=>own.flatMap(t=>t.at(time)),
    current:(run,local)=>own.find(t=>t.byId.has(run.uid))!.current(run,local)}
  return {table,runs:own.flatMap(t=>[...t.byId.keys()])}
}
const lies=({s}:TrafficEntry,[from,to]:readonly [number,number])=>Math.min(s+SIDE,to)-Math.max(s-SIDE,from)
type Rules=Pick<typeof import('../web/travel/separation.js'),'Separation'>
/** Seconds until every train is gone, or what went wrong. */
function play(trains:readonly Train[],{Separation}:Rules):number|string{
  const {table,runs}=scene(trains),separation=new Separation(table,START-60)
  const seen=new Set<string>(),label=trains.map(t=>`${t.turns?'in':'start'} ${t.way} at ${t.at}`).join(', ')
  let on:TrafficEntry[]=[]
  for(let t=START-60;t<START+4000;t+=1){
    on=separation.at(t,null,null)
    for(const e of on)seen.add(e.run.uid)
    for(const e of on)for(const other of on)if(e!==other)for(const [mine,theirs] of crossings.get(e.key)?.get(other.key)??[])
      if(lies(e,mine)>1&&lies(other,theirs)>1)return `${label}: ${e.key} at ${Math.round(e.s)} and ${other.key} at ${Math.round(other.s)} meet`
    for(const e of on)for(const other of on)if(e!==other&&e.key===other.key&&Math.abs(e.s-other.s)<2*SIDE)return `${label}: two trains on ${e.key} meet`
    if(!on.length&&seen.size===runs.length)return t-START
  }
  return `${label}: ${on.map(e=>`${e.key} at ${Math.round(e.s)}`).join(', ')} stand for good`
}
const kinds=[...ways.map(way=>({way,turns:true})),...tracks.map(way=>({way,turns:false}))].flatMap(kind=>(kind.turns?[0,50,130]:[0,130,210]).map((at):Train=>({...kind,at})))
/** Two trains can't come into the scene at the same place and time. */
const apart=(a:Train,b:Train)=>a.at!==b.at||a.turns!==b.turns||(a.turns?(a.way===4)!==(b.way===4):a.way!==b.way)
function* scenes(size:number,from=0,chosen:readonly Train[]=[]):Generator<readonly Train[]>{
  if(chosen.length===size){yield chosen;return}
  for(let i=from;i<kinds.length;i++)if(chosen.every(t=>apart(t,kinds[i])))yield* scenes(size,i+1,[...chosen,kinds[i]])
}

for(const [size,every] of [[2,1],[3,4],[4,37]] as const)test(`${size} trains at a terminus never meet and never wait for each other for ever`,()=>{
  let played=0,longest=0,i=0
  for(const trains of scenes(size)){
    if(i++%every)continue
    const result=play(trains,{Separation})
    assert.ok(typeof result==='number',String(result))
    longest=Math.max(longest,result)
    played++
  }
  assert.ok(played>100,`${played} scenes`)
  assert.ok(longest<2500,`${longest} s`)
})

interface Fault {name:string,old:string,new:string}
const text=(name:string)=>readFile(new URL('../'+name,import.meta.url),'utf8')
const faults=JSON.parse(await text('qa/models/train-faults.json')) as Fault[],source=await text('web/travel/separation.js')
for(const fault of faults)test(`it shows when ${fault.name}`,async()=>{
  assert.equal(source.split(fault.old).length,2,'Update the text of this fault in qa/models/train-faults.json')
  const folder=await mkdtemp(join(tmpdir(),'trains-')),file=join(folder,'separation.mjs')
  try{
    await writeFile(file,source.replace(fault.old,()=>fault.new)
      .replace(/from '(\.[^']+)'/g,(_,path:string)=>`from '${new URL(path,new URL('../web/travel/',import.meta.url)).href}'`))
    const broken=await import(pathToFileURL(file).href) as Rules
    let shown=''
    for(const size of [2,3])for(const trains of shown?[]:scenes(size)){
      const result=play(trains,broken)
      if(typeof result==='string'){shown=result;break}
    }
    assert.match(shown,/meet|stand for good/)
  }finally{
    await rm(folder,{recursive:true})
  }
})

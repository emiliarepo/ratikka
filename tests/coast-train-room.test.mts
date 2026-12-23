import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Vector3} from 'three'
import type {Object3D} from 'three'
import {asRecord} from '../qa/bridge-walks.mjs'
import {clearance,Obstacles,type Point} from '../qa/rail-clearance.mjs'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {createRata} from '../web/stations/rail/index.js'

// City checks unpack the city in web/city.
const file=`${process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname}/paths.rc`
const paths=existsSync(file)?asRecord(JSON.parse(gunzipSync(readFileSync(file)).toString()),'paths.rc'):undefined
const routes=paths?Object.entries(asRecord(paths.routes,'routes')).map(([key,r])=>[key,asRecord(r,key)] as const):[]
const isPoint=(p:unknown):p is Point=>Array.isArray(p)&&p.length>2&&p.every(Number.isFinite)
/** Metres around a station that belong to it. */
const REACH=25

test('no part of a coast line station stands in the room of a train',{skip:!routes.some(([key])=>key==='A-0')&&'no city with trains on the coast line'},()=>{
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  const rata=createRata(paths)
  assert(rata)
  const mapped=asRecord(paths?.rata,'railway').islands,islands=Array.isArray(mapped)?mapped.map(i=>asRecord(i,'platform')):[]
  const stations=coastPlan.map(({name,decks})=>{
    const points=islands.filter(i=>Array.isArray(i.ids)&&i.ids.some(id=>decks.includes(id)))
      .flatMap(i=>Array.isArray(i.points)?i.points.filter(isPoint):[])
    assert(points.length,name)
    const [xs,zs]=[0,2].map(k=>points.map(p=>p[k]))
    return {name,x0:Math.min(...xs)-REACH,x1:Math.max(...xs)+REACH,z0:Math.min(...zs)-REACH,z1:Math.max(...zs)+REACH}
  })
  const at=(x:number,z:number)=>stations.find(s=>x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1)
  const parts=new Obstacles(),v=new Vector3()
  let found=0
  rata.group.updateMatrixWorld(true)
  rata.group.traverse((o:Object3D)=>{
    if(!(o instanceof Mesh)||'isInstancedMesh' in o)return
    const {position}=o.geometry.attributes,index=o.geometry.index,count=index?.count??position.count
    for(let i=0;i+2<count;i+=3){
      const triangle=[0,1,2].flatMap(k=>v.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld).toArray())
      if(!at(triangle[0],triangle[2]))continue
      found++
      parts.add(o.name||o.parent?.name||'model',triangle)
    }
  })
  assert(found>1e5,`only ${found} triangles`)
  const wrong=new Set<string>()
  for(const [key,{vehicle,points}] of routes){
    if(vehicle!=='sm5'||!Array.isArray(points)||!points.every(isPoint))continue
    // The parts of the line beside each station.
    const runs:Point[][]=[[]]
    for(const p of points)if(at(p[0],p[2]))runs[runs.length-1].push(p);else if(runs[runs.length-1].length)runs.push([])
    for(const run of runs)for(const {what,at:[x,y,z],reach} of clearance(run,parts,()=>-Infinity))
      wrong.add(`${at(x,z)?.name}: ${what} is ${reach.toFixed(2)} m in the way of ${key} at ${[x,y,z].map(n=>n.toFixed(1))}`)
  }
  assert.deepEqual([...wrong],[])
})

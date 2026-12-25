import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {reach} from '../qa/world/clear.mjs'
import {triangles} from '../qa/world/ground.mjs'
import {trainSpace} from '../web/stations/tunnel/train-space.js'
import {branchTracks} from '../web/stations/metro/vuosaari/scene.js'
import type {MetroData} from '../web/travel/metro/data.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {metroRooms} from './fixtures/metro-rooms.mjs'
import {skip} from './fixtures/baseline.mjs'

type Way=Pick<MetroData['directions'][number],'points'>
// From the middle of the track, and above the rails. Lower down M2 crosses M1 at almost the same height in the map.
const OUTLINE=[1.5,1,3.6] as const,CELL=8

/** Everything drawn that stands in the way of a train, with the first place where it does. */
function inTheWay(models:Iterable<readonly [string,Group]>,ways:readonly Way[]){
  const bins=new Map<string,[string,Float64Array,number][]>(),found=new Map<string,string>(),seen=new Set<string>()
  const cell=(v:number)=>Math.floor(v/CELL)
  for(const [room,group] of models)triangles(group,(name,q)=>{
    for(let k=0;k+8<q.length;k+=9)
      for(let i=cell(Math.min(q[k],q[k+3],q[k+6]));i<=cell(Math.max(q[k],q[k+3],q[k+6]));i++)
        for(let j=cell(Math.min(q[k+2],q[k+5],q[k+8]));j<=cell(Math.max(q[k+2],q[k+5],q[k+8]));j++){
          const row=bins.get(i+'_'+j)
          if(row)row.push([room+' '+name,q,k])
          else bins.set(i+'_'+j,[[room+' '+name,q,k]])
        }
  })
  for(const {points} of ways){
    // A wall closes both ends of the line.
    const end=points.at(-1)![0]
    for(let i=1;i<points.length;i++){
      const [s,x,y,z]=points[i-1],[t,u,v,w]=points[i],length=Math.hypot(u-x,w-z)
      for(let at=Math.max(4,2*Math.ceil(s/2));at<Math.min(t,end-4);at+=2){
        const f=(at-s)/(t-s),p:Point=[x+f*(u-x),y+f*(v-y),z+f*(w-z)],key=p.map(n=>Math.round(n/1.5)).join('_')
        if(!length||seen.has(key))continue
        seen.add(key)
        for(const place of new Set([-2.5,2.5].flatMap(a=>[-2.5,2.5].map(b=>cell(p[0]+a)+'_'+cell(p[2]+b)))))
          for(const [name,q,k] of bins.get(place)??[]){
            if(found.has(name)||Math.min(q[k+1],q[k+4],q[k+7])>p[1]+OUTLINE[2]||Math.max(q[k+1],q[k+4],q[k+7])<p[1]+OUTLINE[1])continue
            const into=OUTLINE[0]-reach(q,k,p,(u-x)/length,(w-z)/length,OUTLINE)
            if(into>.1)found.set(name,into.toFixed(2)+' m at '+p.map(n=>n.toFixed(1)).join(', '))
          }
      }
    }
  }
  return Object.fromEntries(found)
}

const straight=(id:0|1,x:number,z:number,y=0)=>({id,stops:[],points:[[0,-100*x,y,-100*z],[200,100*x,y,100*z]] as MetroData['directions'][number]['points'],
  corridorSections:[{kind:'covered' as const,fromS:0,toS:200}]})

test('the tunnel of one line leaves room for the trains of another',()=>{
  const ways=[straight(0,1,0),straight(1,Math.cos(.2),Math.sin(.2))]
  const build=(taken?:ReturnType<typeof trainSpace>)=>{
    const group=new Group()
    branchTracks(ways,group,true,false,taken)
    return [['tunnel',group]] as const
  }
  assert.notDeepEqual(inTheWay(build(),ways),{})
  assert.deepEqual(inTheWay(build(trainSpace(ways)),ways),{})
})

test('a tunnel of its own keeps every wall',()=>{
  const ways=[straight(0,1,0)],count=(taken?:ReturnType<typeof trainSpace>)=>{
    let n=0
    const group=new Group()
    branchTracks(ways,group,true,false,taken)
    triangles(group,(_,q)=>{n+=q.length})
    return n
  }
  assert.equal(count(trainSpace(ways)),count())
})

test('nothing stands in the way of a train on the whole Metro',{skip},async()=>{
  const was=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
  try{
    const {rooms,metro}=await metroRooms('light')
    const ways=[...metro.directions,...(metro as MetroData&{vuosaariDirections?:Way[]}).vuosaariDirections??[]]
    assert.equal(ways.length,4)
    assert.deepEqual(inTheWay(rooms,ways),{})
  }finally{
    if(was)Object.defineProperty(globalThis,'document',was)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

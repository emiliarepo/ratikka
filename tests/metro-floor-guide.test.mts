import assert from 'node:assert/strict'
import {test} from 'node:test'
import {floorGuide,guideBend,guideRibs} from '../web/stations/parts/platforms/floor-guide.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

type Face=[Point,Point,Point,Point]
function draw(path:Point[],...args:[Parameters<typeof floorGuide>[2],number?]){
  const faces:Face[]=[]
  floorGuide({quad:(a:Point,b:Point,c:Point,d:Point)=>{faces.push([a,b,c,d])}} as Parameters<typeof floorGuide>[0],path,...args)
  return faces
}
const near=(a:Point,b:Point)=>a.every((v,i)=>Math.abs(v-b[i])<1e-9)

test('Floor guides keep their width and share an edge at every turn',()=>{
  const path:Point[]=[[0,2,0],[4,2,0],[4,2,3],[7,2,6],[2,2,9]]
  const faces=draw(path,[[-.5,.5,1]],.01)
  assert.equal(faces.length,4)
  faces.forEach(([a,b,c,d],i)=>{
    const [x,,z]=path[i],[u,,v]=path[i+1],length=Math.hypot(u-x,v-z)
    const offset=(p:Point)=>((p[2]-z)*(u-x)-(p[0]-x)*(v-z))/length
    for(const p of [a,b])assert(Math.abs(offset(p)+.5)<1e-9)
    for(const p of [c,d])assert(Math.abs(offset(p)-.5)<1e-9)
    for(const p of [a,b,c,d])assert.equal(p[1],2.01)
    if(i)assert(near(faces[i-1][1],a)&&near(faces[i-1][2],d),'gap at turn '+i)
  })
})

test('Guide ribs stay parallel, repeated points vanish and a hairpin stays finite',()=>{
  const ribs=guideRibs([-.09,0,.09],.04,2)
  assert.equal(draw([[0,0,0],[0,0,0],[1,0,0],[1,0,1]],ribs).length,6)
  assert.deepEqual(draw([[3,0,3],[3,0,3]],ribs),[])
  for(const face of draw([[0,0,0],[2,0,0],[0,0,.001]],ribs))for(const p of face)assert(p.every(Number.isFinite)&&Math.abs(p[0])<2.1)
})

test('a guide bend joins both legs and turns in even steps',()=>{
  const path:Point[]=[[0,1,0],...guideBend([0,1,0],[10,1,0],[10,1,8],3),[10,1,8]]
  assert.deepEqual(path[1],[7,1,0])
  assert.deepEqual(path.at(-2),[10,1,3])
  const heading=path.slice(1).map(([x,,z],i)=>Math.atan2(z-path[i][2],x-path[i][0]))
  for(let i=1;i<heading.length;i++)assert.ok(heading[i]-heading[i-1]>-1e-9&&heading[i]-heading[i-1]<.3)
  // Short legs clamp the bend, so neighbouring bends never overlap.
  assert.deepEqual(guideBend([0,0,0],[1,0,0],[1,0,9],3)[0],[0,0,0])
})

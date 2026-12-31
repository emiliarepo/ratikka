import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {BoxGeometry,type Mesh} from 'three'
import {complete} from '../web/core/works.js'
import {startGraphics} from '../web/render/levels.js'
import {Daylight,exitOf,nothingSeen,seenOutside} from '../web/vehicles/desk/openings.js'
import {LEFT} from '../web/vehicles/desk/console.js'
import {legend} from '../web/vehicles/desk/legends.js'
import {fragmentOf,handedOn,vertexOf} from './fixtures/shader-uniforms.mjs'

const cab={rake:.32,bow:.18,width:1.06,foot:1.4,top:2.5,side:1.3,hood:[.5,1.57,.77] as const},GAP=.1,LOW=[-1.3,.3,-.1],[A,B,C]=[27,25,21]
/** The four ways out at the point of the grid nearest to a place, each as the way to its light and its share of the sphere. */
const look=(seen:Float32Array,...at:readonly [number,number,number])=>{
  const [i,j,k]=at.map((v,n)=>Math.max(0,Math.min([A,B,C][n]-1,Math.floor((v-LOW[n])/GAP))))
  return [0,1,2,3].map(way=>[...seen.subarray((i+A*way+A*4*(j+B*k))*4).slice(0,4)])
}
const share=(ways:number[][])=>ways.reduce((sum,[,,,w])=>sum+w,0)
const slab=(w:number,h:number,d:number,x:number,y:number,z:number)=>new BoxGeometry(w,h,d).translate(x,y,z)

test('a ray leaves through the glass and through nothing else',()=>{
  const eye=[0,1.9,1.4]
  assert.equal(exitOf(cab,eye,[0,.2,-.98])?.[1],0)
  assert.equal(exitOf(cab,eye,[0,-.1,-.995])?.[1],1)
  assert.equal(exitOf(cab,eye,[-.98,0,-.2])?.[1],2)
  assert.equal(exitOf(cab,eye,[.98,0,-.2])?.[1],3)
  assert.equal(exitOf(cab,eye,[0,1,0]),undefined,'the roof')
  assert.equal(exitOf(cab,eye,[0,0,1]),undefined,'the wall behind')
  assert.equal(exitOf(cab,[0,.8,.5],[0,0,-1]),undefined,'below the windscreen')
})

test('a desk keeps the day out of the room for the knees, and daylight fades towards the back',()=>{
  const seen=complete(seenOutside(slab(2.6,.06,.8,0,1.33,.55),cab))
  const top=share(look(seen,0,1.5,.5)),knees=share(look(seen,0,.9,.4)),back=share(look(seen,0,1.5,1.7))
  assert.ok(top>.15&&top<.6,`${top}`)
  assert.ok(knees<top*.1,`${knees}`)
  assert.ok(back<top*.7,`${back} beside ${top}`)
})

test('light keeps its direction: the left window lights from the left, and a post takes away only its side',()=>{
  const open=complete(seenOutside(slab(.01,.01,.01,0,.4,1.8),cab)),[,,left,right]=look(open,0,1.7,1)
  assert.ok(left[0]<0&&right[0]>0&&Math.abs(left[0]+right[0])<.03)
  const shut=complete(seenOutside(slab(.04,1.6,2,-1.02,1.9,.9),cab)),[,,wall,free]=look(shut,0,1.7,1)
  assert.ok(wall[3]<.002&&Math.abs(free[3]-right[3])<.002)
})

test('the light of a cab comes in short steps, and then fades in over a second',()=>{
  const light=new Daylight(slab(2.6,.06,.8,0,1.33,.55),cab)
  let clock=0,pictures=0,before=0
  // A clock that a look at it moves on by a millisecond allows few steps in each picture.
  const now=()=>clock++
  for(;light.map===nothingSeen;pictures++)light.bring(now)
  assert.ok(pictures>50,`${pictures}`)
  assert.equal(light.there.value,0,'no light before the map is whole')
  for(pictures=0;!light.done;pictures++){
    clock+=16
    light.bring(now)
    assert.ok(light.there.value-before<=.05)
    before=light.there.value
  }
  assert.ok(pictures>50&&pictures<70,`${pictures}`)
  clock+=5000
  light.dispose()
})

test('the desk and the arms of Ultra hand on no more values than a card takes, and a phone knows nothing of the windows',async()=>{
  const noop=()=>{},brush:object=new Proxy({createLinearGradient:()=>({addColorStop:noop}),measureText:()=>({width:1})},{get:(own,key)=>Reflect.get(own,key)??noop,set:()=>true})
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>brush})}})
  startGraphics(process.env.CAB_STEP==='0'?0:5)
  const {createTram}=await import('../web/vehicles/artic/index.js'),cabs:Mesh[]=[]
  for(const {group} of createTram().sections)group.traverse(o=>{if(o.name==='Cab interior')cabs.push(o as Mesh)})
  const [cab]=cabs,{close}=cab as unknown as {close():readonly Mesh[]}
  for(const mesh of [cab,...close.call(cab)]){
    assert.ok(handedOn(mesh,true)<=16,`${mesh.name}: ${handedOn(mesh,true)}`)
    if(process.env.CAB_STEP==='0')assert.doesNotMatch(vertexOf(mesh)+fragmentOf(mesh),/texture_3d/)
  }
  if(process.env.CAB_STEP==='0')return
  // The sheet before the hood lies on the desk, and the glass mirrors it where it lies.
  const {position,uv}=cab.geometry.attributes,[left,low,right,high]=legend.sheet,own:number[]=[]
  for(let i=0;i<position.count;i++)if(uv.getX(i)>=left&&uv.getX(i)<=right&&uv.getY(i)>=low&&uv.getY(i)<=high&&position.getZ(i)<.7)own.push(i)
  const middle=own.find(i=>Math.hypot(position.getX(i)-LEFT.x,position.getZ(i)-LEFT.z)<.005)
  assert.ok(middle!==undefined&&Math.abs(position.getY(middle)-LEFT.y-.005)<.003)
  assert.ok(own.every(i=>Math.abs(position.getX(i)-LEFT.x)<.11&&Math.abs(position.getZ(i)-LEFT.z)<.11))
  assert.match(vertexOf(cab),/texture_3d/)
  // The step is known once for each run, so the phone gets one of its own.
  execFileSync(process.execPath,['--test-name-pattern','the desk and the arms',fileURLToPath(import.meta.url)],{env:{...process.env,CAB_STEP:'0',NODE_TEST_CONTEXT:undefined},stdio:'pipe'})
})

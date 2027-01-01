import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BoxGeometry,DirectionalLight,Group,HemisphereLight,Matrix4,Mesh,MeshLambertMaterial,PerspectiveCamera,Texture} from 'three'
import {texture} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {growLump,type Grown,type Lump} from '../web/render/optics/lumps.js'

startGraphics(5)
const [{createBounce},{createCells},{cinemaUniforms},{createSpace},{opticsUniforms},{Lamplight},{Surroundings},{passPicture},{skyUniforms},{planted},{cityTree}]=await Promise.all([
  import('../web/render/optics/bounce.js'),import('../web/render/optics/cells.js'),import('../web/render/optics/cinema.js'),import('../web/render/optics/space.js'),import('../web/render/optics/steps.js'),
  import('../web/render/gpu/lamplight.js'),import('../web/render/gpu/surroundings.js'),import('../web/render/gpu/passes.js'),import('../web/render/weather.js'),
  import('../web/render/rainlight/met.js'),import('../web/render/optics/rays.js')])

class Helper{
  onmessage?:(event:{data:Grown})=>void
  postMessage(lump:Lump){queueMicrotask(()=>this.onmessage?.({data:growLump(structuredClone(lump))}))}
  terminate(){}
}

/** Two streets three kilometres apart, and the light of Ultra over them. Its maps from above are `complete` when the test says so. */
function streets(){
  type Given=Parameters<typeof createBounce>
  let complete=true
  const display={surroundings:new Surroundings(),lamps:new Lamplight(),adopt(){},compute(){}} as unknown as Given[0]
  const sky={u:{...skyUniforms(),grains:{value:new Texture()}},sun:new DirectionalLight(),fill:new HemisphereLight(),own:{sun:1,fill:1}} as unknown as Given[1]
  const buildings=new Group(),stone=new MeshLambertMaterial()
  for(const x of [0,3000])for(const z of [-20,20]){
    const house=new Mesh(new BoxGeometry(30,20,10),stone)
    house.position.set(x,10,z)
    buildings.add(house)
  }
  buildings.updateMatrixWorld(true)
  const layers={buildings,terrain:new Group(),bridges:new Group(),landmarks:new Group()},city={active:new Map(),changed:0,layers,palette:[]}
  const sun=texture(new Texture()),bounce=createBounce(display,sky,city as unknown as Given[2],{draw(){},complete:()=>complete,due:()=>false} as unknown as Given[3],
    {sun,distantSun:sun,picture:sun,lit:sun,range:sun,distant:new Matrix4()} as unknown as Given[4])
  assert.ok(bounce)
  const cells=createCells(display,createSpace(passPicture().texture,passPicture().texture),opticsUniforms(),bounce,city,cinemaUniforms()),eye=new PerspectiveCamera()
  return {cells,bounce,lack(){complete=false},picture(x:number){
    eye.position.set(x,2,0)
    bounce.update(eye,1,true)
    cells.update(eye.position,1,1)
  }}
}
/** Whether a box tied into the tree reaches `x`. */
function holds(x:number){
  const rows=cityTree().tree.value.array as Float32Array
  return [0,8].some(o=>rows[o]<=x&&x<=rows[o+4])
}

test('after a jump panes and lacquer trust the triangles only once the houses there have come, and those come while the light still waits',async t=>{
  const plain=globalThis.Worker
  Object.assign(globalThis,{Worker:Helper})
  t.after(()=>Object.assign(globalThis,{Worker:plain}))
  const {cells,bounce,lack,picture}=streets()
  t.after(()=>cells.dispose())
  const stand=async(x:number)=>{for(let i=0;i<60;i++){picture(x);await Promise.resolve()}}
  await stand(0)
  assert.equal(planted.value,1)
  assert.ok(holds(0)&&!holds(3000))
  // The maps from above wait for a shape that has no shader yet.
  lack()
  picture(3000)
  assert.ok(bounce.waiting())
  assert.equal(planted.value,0,'the walls of the old street were taken for those of the new one')
  await stand(3000)
  assert.ok(bounce.waiting())
  assert.equal(planted.value,1)
  assert.ok(holds(3000)&&!holds(0))
})

test('the hour of a picture is compared with that of the last only once a take has set its own',()=>{
  const lines=readFileSync(new URL('../src/scene/stage.ts',import.meta.url),'utf8').split('\n'),line=(text:string)=>lines.findIndex(l=>l.includes(text))
  const set=line('act.play?.('),compared=line('ctx.hour-previous.hour')
  assert.ok(set>0&&compared>0)
  assert.ok(compared>set,'A take filmed at its own hour then starts the traced light anew in every picture, and never has any')
})

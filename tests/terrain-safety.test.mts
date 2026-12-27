import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {vec2,vec4} from 'three/tsl'
import {diagonal} from '../web/town/ground/edges/shader.js'
import {calm} from './calm-sky.mjs'
import {valueOf} from './tsl-value.mjs'
import {landOf} from './far-land.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))

function sources(dir:string):string[]{
  return readdirSync(dir).flatMap(name=>{
    const path=join(dir,name)
    return statSync(path).isDirectory()?sources(path):/\.(ts|mts)$/.test(name)?[path]:[]
  })
}

test('the terrain module compiles and loads',async()=>{
  const terrain=await import('../web/town/ground/terrain.js')
  assert.ok(Object.keys(terrain).length>0)
})

test('no source calls 2D canvas getImageData, which throws InvalidStateError in WebKit',()=>{
  const calls=sources(join(root,'src')).filter(file=>
    readFileSync(file,'utf8').split('\n').some(line=>/\bgetImageData\s*\(/.test(line)&&!/^\s*\/\//.test(line)))
  assert.deepEqual(calls,[])
})



test('far terrain preserves shared strip edges and the last partial row after eviction',async()=>{
  const {terrainKit}=await import('../web/town/ground/terrain.js')
  const {Mesh}=await import('three')
  const heights=Int16Array.from({length:97*97},(_,i)=>100+i)
  const kit=terrainKit({bounds:[0,0,768,768]},
    await landOf([0,0,768,768],heights),calm())
  for(let visit=0;visit<2;visit++){
    kit.cull(384,384,1000)
    // The square went away with the first visit.
    await kit.ready()
    kit.cull(384,384,1000)
    assert.equal(kit.distant.children.length,4)
    for(const [x,z,count] of [[72,72,4],[95,95,1]] as const){
      let found=0
      for(const mesh of kit.distant.children){
        assert.ok(mesh instanceof Mesh)
        const p=mesh.geometry.attributes.position
        for(let i=0;i<p.count;i++)if(p.getX(i)===8*x&&p.getZ(i)===8*z){
          assert.ok(Math.abs(p.getY(i)-(100+97*z+x)/100)<.001)
          found++
        }
      }
      assert.equal(found,count)
    }
    kit.cull(5000,5000,100)
    assert.equal(kit.distant.children.length,0)
  }
})

test('distant ground is drawn anew when a tile loads over it or goes',async()=>{
  const {terrainKit}=await import('../web/town/ground/terrain.js')
  const {editionOf}=await import('../web/render/gpu/nodes.js')
  const {Material,Mesh}=await import('three')
  const heights=new Int16Array(97*97).fill(500)
  const kit=terrainKit({bounds:[0,0,768,768]},await landOf([0,0,768,768],heights),calm())
  kit.cull(384,384,1000)
  const [mesh]=kit.distant.children
  assert.ok(mesh instanceof Mesh&&mesh.material instanceof Material)
  const editions=[editionOf(mesh.material)]
  for(const here of [true,false]){
    kit.mark({i:1,k:2},here)
    editions.push(editionOf(mesh.material))
  }
  assert.equal(new Set(editions).size,3)
})

test('a kerb or band of stone that crosses a square of the ground grid slantwise keeps its width',()=>{
  // Crossings on the north, east, south and west side.
  const at=(id:readonly number[],u:number,v=u)=>valueOf(diagonal(vec4(...id),vec4(.6,.4,.4,.6),vec2(u,v)))[0]
  for(const strip of [12,5]){
    // The strip runs from NW to SE, and leaves one material in the corner NE and one in SW.
    const middle=(u:number)=>at([strip,1,strip,2],u,1-u)
    assert.equal(middle(.5),strip)
    assert.deepEqual([middle(.95),middle(.05)],[1,2])
    let width=0
    for(let u=.5;u<300;u++)if(middle(u/300)===strip)width+=Math.SQRT2/300
    assert.ok(width>.25,`${width} of a cell wide`)
  }
  // The other way, between equal corners.
  assert.deepEqual([at([1,12,1,12],.05),at([1,12,1,12],.5),at([1,12,1,12],.95)],[1,12,1])
})

test('the first open view finishes distant ground queued under cover',async()=>{
  const {terrainKit}=await import('../web/town/ground/terrain.js')
  const heights=new Int16Array(97*97).fill(500)
  const kit=terrainKit({bounds:[0,0,768,768]},await landOf([0,0,768,768],heights),calm())
  assert.equal(kit.cull(384,384,1000,'ahead'),0)
  assert.equal(kit.distant.children.length,0)
  assert.ok(kit.prepare(0))
  kit.cull(384,384,1000)
  assert.equal(kit.distant.children.length,4)
})

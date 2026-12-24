import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Sheet} from '../web/town/ground/carve.js'
import {complete} from '../web/core/works.js'
import {readHoles} from '../web/town/ground/holes.js'
import {root} from './fixtures/baseline.mjs'
import {startGame} from './fixtures/game.mjs'
import {compareGround,goneBy,spots} from './fixtures/ground-holes.mjs'

// `GROUND_PART=0/2` and `GROUND_PART=1/2` in two processes take half as long.
const [part,parts]=(process.env.GROUND_PART??'0/1').split('/').map(Number)

test('all near ground of the city opens where its stations say',{skip:root?false:'needs a compiled city'},async t=>{
  const {stage:{city},stop}=await startGame()
  t.after(stop)
  const {terrain}=city,idle=()=>Promise.resolve(),load=async(key:string)=>(await city.fetchTile(key,()=>1000,idle,()=>true))!
  const sheet=({geometry:g}:ReturnType<typeof terrain.create>)=>({position:g.attributes.position.array,normal:g.attributes.normal.array,index:g.index!.array}) as Sheet
  const keys:string[]=[],wrong:string[]=[]
  let plain:string|undefined
  for(const key of city.ground.keys){
    const [i,k]=key.split('_').map(Number)
    if(terrain.texts(i*192,k*192).trim())keys.push(key)
    else plain??=key
  }
  assert.ok(keys.length&&plain,'no openings in the near ground')
  const whole=sheet(terrain.create(await load(plain),0)).index
  let old=0
  for(const v of whole)old=Math.max(old,v+1)
  let compared=0,inHole=0,cut=0,own=0
  for(const [n,key] of keys.entries()){
    if(n%parts!==part)continue
    const tile=await load(key),field=terrain.create(tile,0),after=sheet(field),text=String(field.material.userData.cuts)
    if(!text.trim())continue
    const area=[tile.x-1,tile.z-1,tile.x+193,tile.z+193] as const,{solids,rest}=complete(readHoles(text,area))
    if(rest)own++
    if(after.index===whole)continue
    cut++
    const before:Sheet={position:after.position.slice(0,3*old),normal:after.normal.slice(0,3*old),index:whole}
    const got=compareGround(before,after,goneBy(text),goneBy(rest),800,spots(area,solids))
    compared+=got.compared
    inHole+=got.inHole
    if(got.faults.length)wrong.push(`${key}: ${got.faults.length} faults, first ${got.faults.slice(0,3).join(', ')}`)
    field.geometry.dispose()
  }
  t.diagnostic(`${keys.length} tiles with openings, ${cut} cut here, ${own} with a shader of their own, ${compared} points, ${inHole} in holes, after ${Math.round(performance.now()/1000)} s`)
  assert.deepEqual(wrong,[])
  assert.ok(own*5<cut,`${own} tiles still need a shader of their own`)
})

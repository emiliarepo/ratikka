import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LAWN_METRES,wearPicture,wearTexture} from '../web/town/ground/wear.js'

test('the wear of asphalt is the same each time, mostly plain, and repeats without a seam',()=>{
  const data=wearPicture(),side=Math.sqrt(data.length/2)
  assert.deepEqual(wearPicture(),data)
  let dark=0,mended=0
  const across=[0,0]
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=(y*side+x)*2
    if(data[i]>40)dark++
    if(data[i+1]!==128)mended++
    // Neighbours over the edge differ no more than neighbours inside.
    const next=(y*side+(x+1)%side)*2,step=Math.abs(data[i]-data[next])
    if(x===side-1)across[0]+=step/side
    else across[1]+=step/side/(side-1)
  }
  const share=(n:number)=>n/side/side
  assert.ok(share(dark)>.02&&share(dark)<.12,`${share(dark)} dark`)
  assert.ok(share(mended)>.02&&share(mended)<.15,`${share(mended)} mended`)
  assert.ok(across[0]<across[1]*3+1,`${across}`)
})

test('phone asphalt resolves small chips in a dark grey road that leaves the blue to the sky, with the cycleway still distinct',async()=>{
  const {ASPHALT,METRES}=await import('../web/render/materials.js')
  const {groundColours}=await import('../web/town/ground/colours.js')
  // At least two texels across a 4 mm aggregate chip in the compact scan.
  assert.ok(METRES[ASPHALT]/512<=.002)
  const [red,green,blue]=groundColours()[7]
  assert.ok(red>=green&&green>=blue&&red<blue*1.25&&red<.16)
  assert.ok(groundColours()[8][0]>groundColours()[8][2])
  assert.ok(groundColours()[24][1]>green)
})

test('the lawn shares the road map, with sub-centimetre blades and scattered clover',()=>{
  const road=wearPicture(),map=wearTexture(),pixels=map.image.data!
  assert.ok(LAWN_METRES/map.image.width<.01)
  let roots=0,tips=0,clover=0
  for(let i=0;i<road.length/2;i++){
    assert.equal(pixels[i*4],road[i*2])
    assert.equal(pixels[i*4+1],road[i*2+1])
    if(pixels[i*4+2]<65)roots++
    if(pixels[i*4+2]>174)tips++
    if(pixels[i*4+3])clover++
  }
  const area=road.length/2
  assert.ok(roots>area*.1&&tips>area*.1)
  assert.ok(clover>area*.03&&clover<area*.15)
  map.dispose()
})

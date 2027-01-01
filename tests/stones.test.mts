import test from 'node:test'
import assert from 'node:assert/strict'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {groundColours} from '../web/town/ground/colours.js'
import {DIRT,DRIVEN,GREY,LARGE,RED,SAND,SMALL,YELLOW} from '../web/town/ground/stones.js'

type Colour=readonly number[]
const light=([r,g,b]:Colour)=>.2126*r+.7152*g+.0722*b,mix=(a:Colour,b:Colour,t:number)=>a.map((v,i)=>v+(b[i]-v)*t)

test('granite is brown grey, and sand in a joint is no black line',()=>{
  for(const stone of [GREY,RED,YELLOW]){
    assert.ok(stone[0]>stone[1]&&stone[1]>stone[2],'the sky makes shade blue, not the stone')
    assert.ok(light(stone)>.1&&light(stone)<.15,'worn granite gives back an eighth of the light, more than asphalt')
  }
  assert.ok(light(mix(SAND,DIRT,.45))>.6*light(GREY))
})

test('the cubes of a square are lighter than the setts that wheels run over',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  try{
    const map=groundColours()
    for(const id of [13,17,22])assert.ok(light(map[11])>1.1*light(map[id]),`${id}`)
  }finally{startGraphics(before)}
})

test('a street keeps its brightness where the stones fade into the colour of the map',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  try{
    const map=groundColours()
    // The mean joint is 11.5 mm wide. Dirt on the rims and black mica take a sixth off the stones.
    for(const [id,size] of [[22,LARGE],[17,LARGE],[11,SMALL]] as const){
      const joint=.0115/size[0]+.0115/size[1],street=mix(mix(GREY,RED,.45).map(v=>v*.84),mix(SAND,DIRT,.45),joint).map(v=>v*(size===SMALL?1:DRIVEN)),share=light(map[id])/light(street)
      assert.ok(share>.85&&share<1.15,`${id} is ${share.toFixed(2)} times as bright from afar`)
      assert.ok(Math.abs(map[id][0]/map[id][2]/(street[0]/street[2])-1)<.15,`${id} has another colour from afar`)
    }
  }finally{startGraphics(before)}
})

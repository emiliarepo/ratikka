import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {ALONG,afterglow,createClouds,deckOf,heapsOf} from '../web/render/clouds.js'
import {initialLevel,levels as presets,startGraphics} from '../web/render/levels.js'
import {createSky,skyUniforms,sunPosition} from '../web/render/weather.js'
import {LOOKS,SHOWER,passingSky} from '../web/render/passing.js'
import type {Display} from '../web/render/gpu/display.js'

const FRAMES=96
function setup(){
  const u=skyUniforms(),work:string[]=[]
  const display={compute:(node:{name:string})=>{work.push(node.name)},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display
  u.film.value=1
  u.cloud.value=.59
  u.sunDir.value.set(.3,.6,.2)
  return {u,work,clouds:createClouds(display,u,{across:1024,frames:FRAMES,cells:64})}
}
const eye=new Vector3()

test('no picture of the sky is drawn while it is on show',()=>{
  const {clouds,u,work}=setup(),{now}=clouds
  clouds.update(eye,1,false)
  for(let i=0;i<500;i++){
    const shown=[now.youngAt.value,...now.blend.value<1?[now.oldAt.value]:[]]
    work.length=0
    u.cloudPhase.value+=i<250?.01:.6
    clouds.update(eye,1,false)
    if(work.includes('Clouds'))assert.ok(!shown.includes(now.picture.value))
  }
})

test('clouds drift by the clock alone, also where one picture takes over from another',()=>{
  const {clouds,u}=setup(),{now}=clouds
  // Where a cloud of the first picture stands in each later picture, seen from the ground.
  let place=0,before=0,turns=0
  clouds.update(eye,1,false)
  let shown=now.youngAt.value
  for(let i=0;i<500;i++){
    u.cloudPhase.value+=i<250?.01:.6
    clouds.update(eye,1,false)
    if(now.youngAt.value!==shown){
      // The picture that was the newer one is the older one now, and has not jumped.
      assert.equal(now.oldAt.value,shown)
      shown=now.youngAt.value
      assert.ok(now.blend.value<.05)
      place=0
      before=now.young.value.length()
      turns++
      continue
    }
    place=now.young.value.length()
    const step=place-before
    if(i)assert.ok(Math.abs(step-(i<250?.01:.6)*9*Math.hypot(...ALONG))<1e-6)
    before=place
  }
  assert.ok(turns>3)
})

test('clouds shine at their edges until sunset, and not a quarter of an hour after it',()=>{
  const height=(hour:number)=>sunPosition(hour,'winter').y
  let sunset=12
  while(height(sunset)>0)sunset+=1/60
  assert.equal(afterglow(height(sunset-1/6)),0)
  assert.equal(afterglow(height(sunset+1/4)),1)
})

test('fast clouds are drawn faster, so that no picture of them moves far',()=>{
  const {clouds,u}=setup(),{now}=clouds
  let far=0
  for(let i=0;i<600;i++){
    u.cloudPhase.value+=260/60/9
    clouds.update(eye,1,false)
    if(i>100)far=Math.max(far,now.young.value.length())
  }
  assert.ok(far<520,`${far} m`)
})

test('a new weather redraws the sky at once, and under the ground it costs nothing',()=>{
  const {clouds,u,work}=setup()
  clouds.update(eye,1,false)
  assert.deepEqual(work.splice(0),['Cloud shapes','Cloud plan','Clouds'])
  clouds.update(eye,1,false)
  assert.deepEqual(work.splice(0),['Cloud plan'])
  clouds.update(eye,1,false)
  assert.deepEqual(work.splice(0),['Clouds'])
  u.cloud.value=.934
  clouds.update(eye,1,false)
  assert.deepEqual(work.splice(0),['Cloud plan','Clouds'])
  clouds.update(eye,0,false)
  assert.deepEqual(work.splice(0),[])
  assert.equal(clouds.shading.value,0)
  // A short tunnel leaves the sky as it was.
  clouds.update(eye,1,false)
  assert.deepEqual(work.splice(0),['Cloud plan'])
  clouds.update(eye,0,false)
  clouds.update(new Vector3(900,0,0),1,false)
  assert.deepEqual(work.splice(0),['Cloud plan','Clouds'])
})

test('a passing shower turns the sky picture by picture, never all at once',()=>{
  const {clouds,u,work}=setup()
  u.cloud.value=LOOKS.clouds.cloud
  clouds.update(eye,1,false)
  work.length=0
  let pictures=0
  for(let t=0;t<SHOWER;t+=1/15){
    u.cloud.value=passingSky(t,'clouds')!.cloud
    clouds.update(eye,1,false)
    // One row of the next picture each time.
    const drawn=work.splice(0)
    assert.ok(drawn.filter(name=>name==='Clouds').length<2)
    if(drawn.includes('Cloud plan'))pictures++
  }
  assert.ok(Math.abs(pictures-SHOWER*15/(FRAMES*1.25+1))<=1,`${pictures} pictures`)
})

test('when a day ends at its beginning, the clouds stay where they are and slowly become the old ones',()=>{
  const {clouds,u}=setup(),{now}=clouds
  u.cloudPhase.value=1000
  for(let i=0;i<200;i++){u.cloudPhase.value+=.4;clouds.update(eye,1,false)}
  const seen=now.young.value.x
  u.cloudPhase.value=20
  clouds.update(eye,1,false)
  assert.equal(now.young.value.x,seen)
  // A normal change of pictures takes 24 frames.
  let longest=0,fading=0
  for(let i=0;i<400;i++){
    u.cloudPhase.value+=.4
    clouds.update(eye,1,false)
    fading=now.blend.value<1?fading+1:0
    longest=Math.max(longest,fading)
  }
  assert.ok(longest>44&&longest<50,`${longest} frames`)
})

test('a street lies in the shadow of the cloud that hides its sun, wherever the eye has gone',()=>{
  const {clouds,u}=setup(),{now}=clouds,walker=new Vector3(120,2,-340)
  for(let i=0;i<400;i++){
    u.cloudPhase.value+=.02
    walker.x+=.4
    walker.z-=.15
    clouds.update(walker,1,false)
    // The sky is looked up from the eye and the shadow from the ground below it. Both must end at one place in the picture.
    for(const [seen,from] of [[now.old.value,now.oldFrom.value],[now.young.value,now.youngFrom.value]]){
      assert.ok(Math.abs(seen.x-(walker.x-from.x))<1e-6)
      assert.ok(Math.abs(seen.y-(walker.z-from.y))<1e-6)
    }
  }
})

test('fair weather has a few heaps, broken cloud many, and overcast one closed deck without a step between them',()=>{
  const {clear,clouds,overcast,rain,snow}=LOOKS
  assert.ok(heapsOf(clear.cloud)>.2&&heapsOf(clear.cloud)<.45&&deckOf(clear.cloud)===0)
  assert.ok(heapsOf(clouds.cloud)>.7&&deckOf(clouds.cloud)<.1)
  for(const {cloud} of [overcast,rain,snow])assert.ok(deckOf(cloud)>.9&&heapsOf(cloud)<.1)
  for(let c=0;c<1;c+=.001)for(const of of [heapsOf,deckOf])assert.ok(Math.abs(of(c+.001)-of(c))<.007,`a step at ${c}`)
})

test('a smaller level never draws a larger sky, or draws it faster',()=>{
  const skies=presets.map(({sky})=>sky||{across:0,frames:1}),texels=({across,frames}:typeof skies[number])=>across**2/frames
  for(let i=1;i<skies.length;i++){
    assert.ok(skies[i-1].across<=skies[i].across)
    assert.ok(texels(skies[i-1])<=texels(skies[i]))
  }
})

test('a level without clouds of its own keeps no picture of them, and nothing mirrors them',()=>{
  const before=presets.indexOf(initialLevel)
  const display={api:'WebGPU',toneMappingExposure:0,shadowMap:{enabled:true},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display
  try{
    for(const [index,level] of presets.entries()){
      startGraphics(index)
      const {clouds,u}=createSky(new Scene(),display),real=!!level.sky
      assert.deepEqual([!!clouds,!!u.clouds.value,!!u.mirrored.value],[real,real,real])
    }
  }finally{startGraphics(before)}
})

test('only one of the last pass and the walls takes the sun away',()=>{
  const {clouds}=setup()
  clouds.update(eye,.7,false)
  assert.deepEqual([clouds.shading.value,clouds.bare.value],[.7,.7])
  clouds.update(eye,.7,true)
  assert.deepEqual([clouds.shading.value,clouds.bare.value],[.7,0])
})

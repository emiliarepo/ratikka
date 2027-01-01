import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,ConstantAlphaFactor,CustomBlending,DirectionalLight,Group,HemisphereLight,Matrix4,PerspectiveCamera,Texture,ZeroFactor,type Material,type Mesh} from 'three'
import {float,texture} from 'three/tsl'
import {whiteSky} from '../web/render/daylight.js'
import {createBounce,measured} from '../web/render/optics/bounce.js'
import {DRAWN,THIN,leafy,pictured,thin} from '../web/render/gpu/marks.js'
import {Surroundings,HIGH,WIDE} from '../web/render/gpu/surroundings.js'
import {bareReach,initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {skyUniforms} from '../web/render/weather.js'
import {MARK} from '../web/town/flora/shader.js'
import {WireRibbons} from '../web/town/track/wires/index.js'
import {valueOf} from './tsl-value.mjs'

type Given=Parameters<typeof createBounce>
const whole=WIDE*WIDE*HIGH/64

function setup(){
  let maps=0,points=0,lacks=false,due=false
  const surroundings=new Surroundings()
  type Work={name:string}
  const display={surroundings,unseen:false,adopt(){},compute(work:Work|Work[],size?:number[]){
    if(!size)return
    assert.ok(Array.isArray(work))
    assert.deepEqual(work.map(node=>node.name),['Surroundings','Surroundings, kept'])
    points+=size[0]*size[1]*size[2]/whole
  }}
  const sky={u:{...skyUniforms(),grains:{value:new Texture()}},sun:new DirectionalLight(),fill:new HemisphereLight(),own:{sun:1,fill:1}}
  const layers={buildings:new Group(),terrain:new Group(),bridges:new Group(),landmarks:new Group()},city={active:new Map(),changed:0,layers,palette:[]}
  const sun=texture(new Texture()),bounce=createBounce(display as unknown as Given[0],sky as unknown as Given[1],city as unknown as Given[2],
    {draw(){maps++},complete:()=>!lacks,due:()=>due} as unknown as Given[3],{sun,distantSun:sun,picture:sun,lit:sun,range:sun,distant:new Matrix4()} as unknown as Given[4])
  assert.ok(bounce)
  const eye=new PerspectiveCamera()
  return {surroundings,city,eye,display,bounce,sky,lack(shape:boolean,arrived=false){lacks=shape;due=arrived},step(fine=true){
    maps=points=0
    bounce.update(eye,1,fine)
    return {maps,points,share:surroundings.share.value}
  }}
}

test('the first light grid is gathered and published in one submission',()=>{
  const {step}=setup()
  const fills=Array.from({length:12},()=>step().points)
  assert.ok(fills.includes(1))
})

test('behind the loading cover all looks around fit into a few pictures, and the ride begins with the settled light',()=>{
  const {display,bounce,step}=setup()
  display.unseen=true
  let pictures=0
  do{step();pictures++}while(bounce.waiting()&&pictures<60)
  const share=step().share
  assert.ok(pictures<16,`${pictures} pictures`)
  display.unseen=false
  for(let i=0;i<30;i++)assert.equal(step().share,share)
})

test('no picture carries more than one map or one look around, also after a jump',()=>{
  const {eye,city,step}=setup()
  const run=(count:number)=>Array.from({length:count},()=>{
    const {maps,points,share}=step()
    assert.ok(maps<=1)
    assert.ok(points<=1.2,`${points} grids at once`)
    assert.ok(!maps||points<.5)
    return share
  })
  const settle=(what:string)=>{
    const shares=run(60)
    assert.equal(shares[1],0,what)
    assert.equal(shares[40],1,what)
    // Then it comes in little by little.
    shares.forEach((share,i)=>{assert.ok(!i||share-shares[i-1]<.11)})
  }
  settle('at the start')
  eye.position.x=900
  settle('after a jump')
  city.changed++
  assert.ok(run(60).every(share=>share===1),'new tiles')
  let drawn=0
  for(let i=0;i<600;i++){
    eye.position.x+=.3
    const {maps,points,share}=step()
    drawn+=maps
    assert.ok(maps<=1&&points<.5&&share===1)
  }
  assert.equal(drawn,8,'two maps for every 40 m of a ride')
})

test('a rocket or a strike that stands in for the moon takes no light from the shade, and another time of day does',()=>{
  const {sky,bounce,step}=setup()
  for(let i=0;i<60;i++)step()
  const {jumps}=bounce.moved,other=sky.sun.position.clone().multiplyScalar(-1).setY(40)
  for(const [place,strength,fill] of [[other,0,1],[other,3,2],[sky.sun.position.clone(),.2,1]] as const){
    sky.sun.position.copy(place)
    sky.sun.intensity=strength
    sky.fill.intensity=fill
    for(let i=0;i<5;i++)assert.equal(step().share,1)
  }
  assert.equal(bounce.moved.jumps,jumps)
  sky.u.sunDir.value.set(0,-1,0)
  sky.own.sun=0
  assert.equal(step().share,0)
  assert.equal(bounce.moved.jumps,jumps+1)
})

test('a map that lacks a roof is drawn again once the roof can be, and is not used before',()=>{
  const {step,lack}=setup(),maps=(count:number)=>Array.from({length:count},()=>step().maps).reduce((a,b)=>a+b)
  lack(true)
  assert.equal(maps(30),1,'nothing new has arrived')
  assert.equal(step().share,0)
  lack(false,true)
  assert.equal(maps(60),2,'the same once more, and the other one')
  assert.equal(step().share,1)
})

test('a map waits only so long for a shape whose shader is lost',()=>{
  const {step,lack}=setup()
  lack(true)
  for(let i=0;i<400;i++)step()
  assert.equal(step().share,1)
})

test('a cream wall stays cream in the shade under a grey sky',()=>{
  const u=skyUniforms(),fill=new HemisphereLight(0xb8cedd,0xffffff,2),light=(cloud:number,mist:number,night=0)=>{
    Object.assign(u.cloud,{value:cloud});Object.assign(u.mist,{value:mist});Object.assign(u.night,{value:night})
    return whiteSky(fill,u,new Color())
  }
  for(const [cloud,mist] of [[1,0],[0,1]] as const){
    const wall=new Color(0xe4d9c0).multiply(light(cloud,mist))
    assert.ok(wall.r>wall.b*1.3,`${wall.r} red, ${wall.b} blue`)
  }
  const clear=light(0,0),dark=light(1,0,1)
  assert.ok(clear.b>clear.r*1.3,'a clear sky is blue')
  assert.ok(dark.b>dark.r*1.3,'and so is the night')
})

test('the eye measures a street after a cloud has taken the sun, and a sunny one as it is drawn',()=>{
  const eye=(drawn:number,lit:number,hidden:number)=>valueOf(measured(float(drawn),float(lit),float(hidden)))[0]
  assert.equal(eye(.75,.25,1),.25)
  assert.equal(eye(.75,.25,0),.75,'in the sun nothing changes, whatever else the light pass did')
  assert.equal(eye(.75,.25,.5),.5)
  assert.equal(eye(.75,0,1),.75,'before the light pass has drawn anything')
})

test('a crown says that it is one, so that its card does not shade itself up to an upright line',()=>{
  const says=(mark:number)=>valueOf(leafy(float(mark)))[0]
  assert.ok(says(MARK),'leaves')
  assert.ok(says(1-(1-MARK)/4),'the edge of a crown, with leaves in one of four samples')
  assert.ok(!says(1)&&!says(THIN)&&!says(4.5),'a wall, a wire and a model that comes or goes')
})

test('the picture of a crown takes no shade from the cards beside it',()=>{
  const before=levels.indexOf(initialLevel),share=(mark:number,away:number)=>valueOf(pictured(float(mark),float(away)))[0]
  try{
    for(const level of [4,5]){
      startGraphics(level)
      // The detailed map ends 76 m away, and hands over from 63 m on.
      assert.ok(bareReach()<76)
      assert.equal(share(MARK,bareReach()),1)
      assert.equal(share(MARK,bareReach()-8),0,'a grown tree, whose branches are in the map')
      assert.equal(share(1,200),0,'a wall')
    }
    startGraphics(1)
    assert.equal(share(MARK,200),0,'phones have no grown trees')
  }finally{startGraphics(before)}
})

test('on Ultra a wire marks every point that it touches, and nothing else looks like one',()=>{
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(5)
    const ribbon=new WireRibbons()
    ribbon.wire([0,6,0],[0,6,30],.006,0x222222)
    const wire=ribbon.finish('contact wire')!,{blending,blendSrcAlpha,blendDstAlpha,blendAlpha,depthWrite}=(wire.children[0] as Mesh).material as Material
    // The ribbon of a far wire is much wider than the wire, so only what a near one leaves behind has a depth.
    assert.deepEqual([(wire.material as Material).depthWrite,depthWrite],[false,true])
    assert.deepEqual([blending,blendSrcAlpha,blendDstAlpha,blendAlpha],[CustomBlending,ZeroFactor,ConstantAlphaFactor,THIN])
  }finally{startGraphics(before)}
  const seen=(mark:number)=>!!valueOf(thin(float(mark)))[0],half=2**-11
  // One wire or three, in one of the four samples of a point or in all, as the picture rounds it.
  for(const wires of [1,2,3])for(const samples of [1,2,4])assert.ok(seen(1-samples/4*(1-THIN**wires)+half),`${wires} wires in ${samples} samples`)
  // Houses have a picture that the page draws. Not known for wires, those before a house cut a bar out of the haze.
  for(const wires of [1,2,3,4,5])for(const samples of [1,2,4])assert.ok(seen(DRAWN*(1-samples/4*(1-THIN**wires))),`${wires} wires in ${samples} samples before a house`)
  // Plain walls, print, a house and its edge before a wall, a pane with a room behind it and a model that comes. The edge of a crown has one to four samples of leaf.
  for(const mark of [1,1-half,DRAWN,DRAWN-2**-11,...[1,2,3].map(n=>1+n/4*(DRAWN-1)),2,4.5,...[1,2,3,4].map(leaves=>1-leaves/4*(1-MARK))])assert.ok(!seen(mark),`${mark}`)
})

test('the eye gets used to new light by the time of the game, however long a picture of a film takes',()=>{
  const {bounce,eye,step}=setup()
  for(let i=0;i<120;i++)step()
  bounce.update(eye,1,true,false,undefined,1000/30)
  const one=bounce.pace()
  assert.ok(one>.015&&one<.03,String(one))
  // Two seconds of film bring it most of the way, and half a second does not.
  assert.ok((1-one)**15>.7&&(1-one)**60<.35)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,DirectionalLight,Group,HemisphereLight,Matrix4,PerspectiveCamera,Texture} from 'three'
import {texture} from 'three/tsl'
import {createBounce,skyLight} from '../web/render/optics/bounce.js'
import {Surroundings,HIGH,WIDE} from '../web/render/gpu/surroundings.js'
import {skyUniforms} from '../web/render/weather.js'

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
  const sky={u:{...skyUniforms(),grains:{value:new Texture()}},sun:new DirectionalLight(),fill:new HemisphereLight()}
  const layers={buildings:new Group(),terrain:new Group(),bridges:new Group(),landmarks:new Group()},city={active:new Map(),changed:0,layers,palette:[]}
  const sun=texture(new Texture()),bounce=createBounce(display as unknown as Given[0],sky as unknown as Given[1],city as unknown as Given[2],
    {draw(){maps++},complete:()=>!lacks,due:()=>due} as unknown as Given[3],{sun,distantSun:sun,picture:sun,range:sun,distant:new Matrix4()} as unknown as Given[4])
  assert.ok(bounce)
  const eye=new PerspectiveCamera()
  return {surroundings,city,eye,display,bounce,lack(shape:boolean,arrived=false){lacks=shape;due=arrived},step(fine=true){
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
    return skyLight(fill,u,new Color())
  }
  for(const [cloud,mist] of [[1,0],[0,1]] as const){
    const wall=new Color(0xe4d9c0).multiply(light(cloud,mist))
    assert.ok(wall.r>wall.b*1.3,`${wall.r} red, ${wall.b} blue`)
  }
  const clear=light(0,0),dark=light(1,0,1)
  assert.ok(clear.b>clear.r*1.3,'a clear sky is blue')
  assert.ok(dark.b>dark.r*1.3,'and so is the night')
})

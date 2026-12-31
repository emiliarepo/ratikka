import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Scene,Vector3} from 'three'
import {float,vec2,vec3} from 'three/tsl'
import type {Display} from '../web/render/gpu/display.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {shadeOf} from '../web/render/optics/bounce.js'
import {SWING,foldedAt,passThin,shownAt,thinnerAt,vaultAt} from '../web/render/overcast.js'
import {LOOKS,createPassing,turningSky,type Turning} from '../web/render/passing.js'
import {createSky,skyUniforms,type SkyTime,type Weather} from '../web/render/weather.js'
import {valueOf} from './tsl-value.mjs'

const lum=({r,g,b}:Color)=>.2126*r+.7152*g+.0722*b
const from=(weather:Weather):Turning=>({...LOOKS[weather],weather})
function skyOn(level:number){
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(level)
    const display={api:'WebGPU',toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},compute(){},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display
    const sky=createSky(new Scene(),display),camera={position:new Vector3(100,8,-200)},ahead=new Vector3(0,0,-1),light={post:true,eye:true,cover:0,adaptation:0}
    return {...sky,at(time:Partial<SkyTime>&{weather:Weather},cloudSeconds=0){
      sky.update({season:'autumn',hour:12,time:0,...time},camera,ahead,light,cloudSeconds)
      return sky.u
    }}
  }finally{startGraphics(before)}
}
/** The light of the whole sky on level ground, over pi. */
function onGround(u:ReturnType<typeof skyUniforms>){
  const sum=new Color(0,0,0),steps=24
  for(let i=0;i<steps;i++)for(let k=0;k<steps*2;k++){
    // Equal steps in the square of the sine give equal shares of the light.
    const flat=Math.sqrt((i+.5)/steps),turn=(k+.5)/steps*Math.PI,y=Math.sqrt(1-flat*flat)
    const [r,g,b]=valueOf(vaultAt(u,vec3(Math.cos(turn)*flat,y,Math.sin(turn)*flat)))
    sum.add(new Color(r,g,b))
  }
  return lum(sum)/(steps*steps*2)
}

test('the closed sky that one sees gives the light that the street gets, dry, before rain, in rain and in snow',()=>{
  const sky=skyOn(5)
  for(const season of ['autumn','winter'] as const)for(const weather of ['overcast','rain','snow'] as const){
    const u=sky.at({season,weather}),shown=onGround(u),given=lum(sky.fill.color)*sky.fill.intensity/Math.PI
    assert.ok(Math.abs(shown/given-1)<.12,`${weather} in ${season}: ${shown.toFixed(3)} from the sky and ${given.toFixed(3)} in the street`)
    assert.ok(lum(u.skyTop.value)>lum(u.horizon.value),'brighter overhead than at the horizon')
    assert.ok(lum(u.horizon.value)>.5*shown,'and no dark edge')
  }
})

test('one weather becomes another without a step in the sky, the air or the street',()=>{
  const sky=skyOn(5)
  for(const [a,b] of [['clouds','overcast'],['overcast','rain'],['rain','clear'],['overcast','snow']] as const){
    let last:number[]|undefined
    for(let t=0;t<300;t+=.5){
      const turning=turningSky(t,from(a),b)!,u=sky.at({weather:turning.weather,turning,wet:0,season:b==='snow'?'winter':'autumn'})
      const now=[lum(u.vault.value),lum(u.horizon.value),lum(u.skyTop.value),lum(u.open.value),u.haze.value*400,u.air.value*400,u.folds.value,u.lid.value]
      last?.forEach((was,i)=>assert.ok(Math.abs(now[i]-was)<.03,`${a} to ${b}, number ${i} at ${t} s: ${was} to ${now[i]}`))
      last=now
    }
  }
})

test('rain leaves the houses at the end of a street grey and in sight, and snow and mist close it as before',()=>{
  const sky=skyOn(5),lost=(weather:Weather,metres:number)=>{
    const {haze,air}=sky.at({weather})
    return 1-Math.exp(-((haze.value*metres)**2))*Math.exp(-air.value*(metres-5))
  }
  assert.ok(lost('rain',150)<.2&&lost('rain',300)<.42&&lost('rain',600)>.5,[150,300,600].map(m=>lost('rain',m).toFixed(2)).join())
  assert.ok(lost('overcast',300)<.15&&lost('overcast',300)<lost('rain',300))
  assert.ok(lost('mist',150)>lost('rain',150)&&lost('snow',150)>lost('rain',150))
  assert.ok(sky.at({weather:'rain'}).banks.value<.1&&sky.at({weather:'mist'}).banks.value===LOOKS.mist.mist)
})

test('mist at noon is as white as a closed sky, and a low sun still shines through it',()=>{
  const sky=skyOn(5),noon=sky.at({weather:'mist'}),{r,b}=noon.skyTop.value
  assert.equal(noon.lid.value,1)
  assert.ok(b/r<1.1,`${b/r}`)
  assert.equal(noon.daylit.value,0,'and gets no film of a clear noon')
  for(const time of [{hour:12,season:'winter'},{hour:8,season:'autumn'}] as const)assert.ok(sky.at({weather:'mist',...time}).lid.value<.05)
})

test('a thinner place lifts the street by a third of a stop within minutes, never fast, and not while hours pass in seconds',()=>{
  const u=skyUniforms(),here={x:0,z:0},stops:number[]=[]
  for(let t=0;t<1200;t++)stops.push(Math.log2(passThin(u,here,t*LOOKS.overcast.wind,1/60)))
  const range=Math.max(...stops)-Math.min(...stops),fastest=Math.max(...stops.slice(1).map((x,i)=>Math.abs(x-stops[i])))
  assert.ok(range>.25&&range<=2*SWING,`${range} stops`)
  assert.ok(fastest<.02,`${fastest} stops in a second`)
  // Above the eye the film opens for it, so the sky there adds nothing of its own.
  assert.equal(valueOf(thinnerAt(u,vec2(0,0),float(0)))[0],1)
  for(let i=0;i<200;i++)passThin(u,here,i*30,30)
  assert.ok(Math.abs(passThin(u,here,17,30)-1)<1e-4)
})

test('by night and on a level without such clouds there is no closed sky of this kind',()=>{
  const phone=skyOn(1).at({weather:'overcast'}),night=skyOn(5).at({weather:'overcast',hour:23})
  for(const u of [phone,night])assert.equal(lum(u.vault.value),0)
  assert.equal(night.lid.value,0)
  assert.ok(phone.lid.value>.9)
})

test('without a lit picture the eye still finds a wall in the shade of a cloud darker, but not one that had no sun',()=>{
  const left=(sunlit:number)=>valueOf(shadeOf(float(sunlit),float(12),float(2)))[0]
  assert.equal(left(0),1)
  assert.ok(left(1)>.2&&left(1)<.35)
})

test('the eye for a street without lamps and the camera of a clear day never measure at the same time',()=>{
  const sky=skyOn(5)
  let days=0,nights=0,between=0
  for(const season of ['spring','summer','autumn','winter'] as const)for(const weather of ['clear','overcast','rain','snow'] as const)for(let hour=0;hour<24;hour+=.05){
    const {night,daylit}=sky.at({season,weather,hour})
    assert.ok(!night.value||!daylit.value,`${season}, ${weather}, ${hour.toFixed(2)}: night ${night.value}, day ${daylit.value}`)
    if(night.value)nights++
    else if(daylit.value)days++
    else between++
  }
  assert.ok(days&&nights&&between,'one has let go before the other begins')
})

test('a closed sky is never blank: no front stands under it, and folds stay within a stop of the lid',()=>{
  const passing=createPassing(()=>0)
  // The lot of a shower is drawn in every weather, but only one of them has any.
  for(const [weather,season,live] of [['overcast','autumn'],['rain','autumn'],['snow','winter'],['mist','spring'],['clear','summer'],['clouds','winter'],['clouds','summer',true]] as const){
    passing.step(1,{weather,season,live:!!live})
    for(let at=-1800;at<240;at+=60){passing.begin(at);assert.equal(passing.front,undefined,`${weather} in ${season}: a front in sight ${at} s before its shower`)}
  }
  passing.step(1,{weather:'clouds',season:'autumn'})
  passing.begin(-600)
  assert.ok(passing.front!>5000,'broken cloud still shows it')
  const sky=skyOn(5)
  for(const [season,weather] of [['autumn','overcast'],['autumn','rain'],['winter','snow']] as const){
    // The darkest underside of a shred gets a twelfth of the light from above.
    const u=sky.at({season,weather}),fold=(open:number)=>valueOf(foldedAt(u,float(open)))[0]!
    assert.ok(Math.log2(fold(.5)/fold(.08))<1.05&&fold(1)<1.4,`${weather}: ${fold(.08)} to ${fold(1)}`)
    assert.ok(valueOf(shownAt(u,vec3(0,0,-1)))[0]!>valueOf(shownAt(u,vec3(0,1,0)))[0]!,'paler at the edge')
  }
})

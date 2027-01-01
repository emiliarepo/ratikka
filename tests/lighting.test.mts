import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,CustomToneMapping,FogExp2,Object3D,PerspectiveCamera,Scene,Vector3} from 'three'
import {float} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {clearAir} from '../web/render/sky.js'
import {handedOn,leastOfWalls,leftByAir} from '../web/render/daylight.js'
import {openSky} from '../web/render/gpu/lit.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createLighting,type Lighting} from '../web/render/lighting.js'
import {cinemaUniforms,createCinema} from '../web/render/optics/cinema.js'
import {streetSky} from '../web/render/street-sky.js'
import {inHall} from '../web/stations/parts/access/street-portal.js'
import {createSky,sunPosition,type SkyTime,type Season,type Weather,type SkyRenderer} from '../web/render/weather.js'

const open={levels:{secondary:()=>null,at:()=>null}}
const driver=new Vector3(179,8,-242),forward=new Vector3(.8,0,-.6)
const post={post:true,eye:true,cover:0,adaptation:0}
const day:SkyTime={season:'summer',weather:'clear',hour:12.25,time:10}
const renderer:SkyRenderer&{compute():void}={toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
  getRenderTarget:()=>null,setRenderTarget(){},render(){},compute(){}}
const scene=new Scene()
const sky=createSky(scene,renderer)
const {u,sun,fill}=sky
function sample(time:SkyTime,lighting?:Lighting,position=driver){
  sky.update(time,{position},forward,lighting)
  assert.ok(scene.fog instanceof FogExp2)
  return [u.high.value,u.lowSun.value,u.night.value,u.air.value,u.amber.value,
    ...u.sunDir.value.toArray(),...u.skyMid.value.toArray(),...u.horizon.value.toArray(),
    ...fill.position.toArray(),...fill.color.toArray(),...fill.groundColor.toArray(),
    ...sun.color.toArray(),fill.intensity,sun.intensity,sun.shadow.radius,
    ...sun.target.position.toArray(),renderer.toneMappingExposure,scene.fog.density]
}

test('a roof, station or tunnel closes the sky for reflections even while time is paused',()=>{
  for(const [below,roof,cover,visible] of [[0,0,0,1],[0,1,0,0],[1,0,0,0],[0,0,1,0],[0,.25,.75,.25],[0,0,0,1]]){
    sample({...day,below,roof},{...post,cover})
    assert.equal(openSky.value,visible)
  }
})

test('the poster skips roof checks and a level change keeps the same roof at rest',()=>{
  let calls=0
  const roofs={levels:{...open.levels,at(){calls++;return null}}}
  let index=4
  const light=createLighting(roofs,()=>levels[index],true)
  assert.equal(light(driver,.02,true),undefined)
  assert.equal(calls,0)
  assert.equal(light(driver,.02,false)?.post,true)
  const probes=calls
  assert.ok(probes>0)
  index=3
  assert.equal(light(driver,.02,false)?.post,false)
  assert.equal(calls,probes)
  assert.equal(createLighting(open,()=>levels[4],false)(driver,.02,false)?.post,false)
})

test('Balanced gets the same sun and shade without the High passes',()=>{
  const light=createLighting(open,()=>levels[3],true)
  for(const time of [day,{...day,hour:.8},{...day,season:'autumn' as const,hour:19.4}]){
    sample(time,post)
    const balance=()=>[sun.intensity,fill.intensity,...fill.color.toArray(),...fill.groundColor.toArray()]
    const high=balance()
    sample(time,light(driver,.02))
    assert.deepEqual(balance(),high)
    assert.equal(u.high.value,0)
    assert.equal(u.film.value,0)
  }
})

test('the same deck shuts out sky on Light, Balanced and High',()=>{
  const deck={levels:{...open.levels,at:()=>({y:driver.y+3})}}
  for(const tier of [1,3,4]){
    sample(day,createLighting(deck,()=>levels[tier],true)(driver,.02))
    assert.equal(openSky.value,0)
  }
  sample(day)
})

test('compact lighting keeps the film balance without the final pass',()=>{
  let index=1
  const light=createLighting(open,()=>levels[index],true)
  assert.equal(light(driver,.02,false)?.post,false)
  index=4
  assert.equal(light(driver,.02,false)?.post,true)
})

test('aperture, fill, fog and sun reset even when a tier changes in the same second',()=>{
  const base=sample(day)
  assert.notDeepEqual(sample(day,post),base)
  assert.ok(u.air.value>0)
  assert.deepEqual(sample(day),base)
  for(const weather of ['clouds','clear'] as const){
    const sunset={...day,hour:21.51,weather}
    const original=sample(sunset)
    assert.deepEqual(sample(sunset,post),original)
    assert.equal(u.high.value,0)
  }
  const mist:SkyTime={...day,weather:'mist'}
  sample(mist,post)
  assert.ok(scene.fog instanceof FogExp2)
  const layered=scene.fog.density
  sample(mist,{...post,post:false})
  assert.equal(u.air.value,0)
  assert.ok(scene.fog.density>layered)
})

test('High shadows translate in whole texels, including with a clamped, shallow sun',()=>{
  for(const hour of [4.6,5.25,12.25,23.99]){
    const time={...day,hour}
    const texel=(position:Vector3)=>{
      sample(time,post,position)
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      return driver.clone().applyMatrix4(sun.shadow.matrix).multiplyScalar(sun.shadow.mapSize.x)
    }
    const delta=texel(driver.clone().add(new Vector3(1.7,.52,-1.95))).sub(texel(driver))
    for(const n of [delta.x,delta.y])assert.ok(Math.abs(n-Math.round(n))<1e-8)
  }
  const later={...day,hour:day.hour+.2/3600}
  sample(day)
  const old=u.sunDir.value.clone()
  sample(later)
  assert.deepEqual(u.sunDir.value,old)
  sample(day,post)
  sample(later,post)
  assert.notDeepEqual(u.sunDir.value,old)
  assert.deepEqual(u.sunDir.value,sunPosition(later.hour,later.season))
})

test('a station deep underground looks the same at every hour, and the street is unchanged after it',()=>{
  const street=sample({...day,hour:23},post)
  const room=()=>[fill.intensity,sun.intensity,renderer.toneMappingExposure,u.film.value,u.dusk.value]
  const lit=(['clear','rain','snow'] as const).flatMap(weather=>[3,8,12,23].map(hour=>{
    sample({...day,weather,hour,below:1},post)
    return room()
  }))
  for(const light of lit)assert.deepEqual(light,lit[0])
  assert.equal(lit[0][1],0,'no sun or moon')
  // White walls have a brightness of their own of up to about .9. They must keep their shading.
  assert.ok(lit[0][2]*lit[0][3]*.9<1)
  assert.deepEqual(sample({...day,hour:23},post),street)
  assert.equal(u.dusk.value,u.night.value)
})

test('a platform in the open keeps its white floor from glowing at night, and changes nothing by day',()=>{
  const noon=sample(day,post),night={...day,season:'autumn' as const,hour:23}
  assert.deepEqual(sample({...day,platform:1},post),noon)
  sample(night,post)
  const street=renderer.toneMappingExposure*u.film.value,light=fill.intensity
  sample({...night,platform:1},post)
  assert.ok(renderer.toneMappingExposure*u.film.value<.8*street)
  assert.equal(u.dusk.value,0)
  assert.equal(fill.intensity,light)
})

test('all weather and seasons keep the original night signal and exposure',()=>{
  for(const season of ['spring','summer','autumn','winter'] satisfies Season[]){
    for(const weather of ['clear','clouds','overcast','rain','mist','snow'] satisfies Weather[]){
      for(let hour=0;hour<24;hour+=.5){
        const time={...day,season,weather,hour}
        sample(time)
        const night=u.night.value,exposure=renderer.toneMappingExposure
        assert.ok(sample(time,{...post,cover:1,adaptation:1}).every(Number.isFinite))
        assert.equal(u.night.value,night)
        assert.equal(renderer.toneMappingExposure,exposure)
        assert.ok(u.air.value>=0&&sun.intensity>=0&&fill.intensity>=0)
      }
    }
  }
})

test('roof cover and recovery are bounded and independent of simulation cadence',()=>{
  const roofs={levels:{...open.levels,secondary:(x:number)=>x>0?{y:11}:null}}
  const run=(hz:number)=>{
    const light=createLighting(roofs,()=>levels[4],true)
    const step=(x:number,y=4)=>{const result=light(new Vector3(x,y,0),1/hz,false);assert.ok(result);return {...result}}
    assert.equal(step(-4).cover,0)
    const first=step(4)
    assert.ok(first.cover>first.adaptation&&first.cover<1)
    let inside=first
    for(let i=1;i<hz;i++)inside=step(4)
    const outside=step(-4)
    assert.ok(outside.adaptation<inside.adaptation&&outside.adaptation>0)
    for(let i=1;i<hz;i++)step(-4)
    const end=step(-4)
    assert.ok(end.adaptation<.02)
    assert.equal(step(100).adaptation,1)
    assert.equal(step(200,13).cover,0)
    assert.equal(light(driver,0,true),undefined)
    assert.equal(step(200).adaptation,1)
    return inside.adaptation
  }
  assert.ok(Math.abs(run(15)-run(60))<1e-10)
})

test('clear High daylight separates sun and shade without bleaching open foliage',()=>{
  sample(day)
  const materials=()=>[...u.wallGrain.value.toArray(),...u.canopyLight.value.toArray()]
  const original=materials()
  sample(day,post)
  const lit=({color,intensity}:{color:Color;intensity:number})=>(.2126*color.r+.7152*color.g+.0722*color.b)*intensity
  assert.ok(lit(sun)>6*lit(fill)&&lit(sun)<8*lit(fill),`${lit(sun)/lit(fill)}`)
  const {x,y,z}=u.canopyLight.value
  assert.ok(y>x&&y>z)
  const {x:floor,y:range}=u.wallGrain.value
  assert.ok(range>original[1])
  assert.ok(Math.abs(floor+range/2-(original[0]+original[1]/2))<1e-6)
  const noonBlue=sun.color.b
  for(const hour of [8.5,18.5]){
    sample({...day,hour},post)
    assert.ok(sun.color.b<noonBlue)
  }
  for(const time of [{...day,hour:21.51},{...day,hour:0},{...day,season:'winter'},
    {...day,weather:'rain'},{...day,weather:'clouds'}] satisfies SkyTime[]){
    sample(day,post)
    sample(time,post)
    assert.deepEqual(materials(),original)
  }
  sample(day,post)
  sample(day)
  assert.deepEqual(materials(),original)
})

test('a coarse shadow map keeps soft edges at noon, as soon as the size changes',()=>{
  const edge=(size:number)=>{
    sun.shadow.mapSize.set(size,size)
    sample({...day,weather:'clear'},post)
    return sun.shadow.radius
  }
  const fine=edge(2048),coarse=edge(1024)
  assert.ok(fine<1.5&&coarse>2.3,`${fine} and ${coarse}`)
  assert.equal(edge(2048),fine)
})

test('daylight contact shadows and sea tint reset on a weather or quality switch',()=>{
  const state=()=>[sun.shadow.bias,sun.shadow.normalBias,sun.shadow.radius,sky.clearSea.value]
  sample(day)
  const base=state()
  sample(day,post)
  assert.ok(sun.shadow.radius<base[2]&&sun.shadow.normalBias<base[1])
  assert.ok(sun.shadow.bias>base[0]&&sun.shadow.bias<0)
  assert.ok(state()[3]>0)
  sample({...day,weather:'rain'},post)
  assert.equal(state()[3],0)
  assert.equal(sun.shadow.bias,base[0])
  sample(day)
  assert.deepEqual(state(),base)
})

test('the mirror covers rolled windows, preserves skipped frames and stays opaque',()=>{
  const eye=new PerspectiveCamera(66,1.6,.065,8000)
  eye.position.set(2900,22,-600)
  eye.rotation.set(-.4,.28,.14,'YXZ')
  eye.updateMatrixWorld()
  const original=eye.projectionMatrix.clone()
  sky.reflect(eye,1,true)
  const saved=sky.mirrorClip.value.clone()
  for(const x of [-1,1]){
    const ray=new Vector3(x,-.75,.5).unproject(eye).sub(eye.position)
    const point=eye.position.clone().addScaledVector(ray,(.2-eye.position.y)/ray.y)
    const reflected=point.applyMatrix4(saved)
    assert.ok(Math.abs(reflected.x+x)<1e-8)
    assert.ok(Math.abs(reflected.y+.75)<1e-8)
  }
  assert.deepEqual(eye.projectionMatrix,original)
  eye.position.x+=1
  sky.reflect(eye,1,false)
  assert.deepEqual(sky.mirrorClip.value,saved)
  assert.equal(u.showMirror.value,1)
  eye.position.y=.2
  sky.reflect(eye,1,true)
  assert.equal(u.showMirror.value,0)
  assert.ok(sky.water.material.depthWrite&&sky.water.material.depthTest&&!sky.water.material.transparent)
})

test('the open sea resolves crests near the eye and reaches both sides of the horizon',()=>{
  const {geometry,material}=sky.water
  assert.ok(material.positionNode)
  const p=geometry.attributes.position
  const row=Array.from(new Set(Array.from({length:p.count},(_,i)=>p.getX(i)))).sort((a,b)=>a-b)
  assert.ok(row[0]<=-10000&&row[row.length-1]>=10000)
  const centre=row.indexOf(0)
  assert.ok(centre>0)
  for(let i=1;i<=32;i++){
    assert.equal(row[centre+i],i*.5)
    assert.equal(row[centre-i],-i*.5)
  }
  assert.ok(p.count<65536,'use 16-bit indices')
})

test('the sea follows distant cameras on its fixed world grid within one weather tick',()=>{
  for(const p of [new Vector3(-8060,8,2492),new Vector3(21500,4,-15300),driver]){
    sample(day,post,p)
    const step=sky.water.material.positionNode?4:200
    for(const axis of ['x','z'] as const){
      assert.ok(Math.abs(sky.water.position[axis]-p[axis])<=step/2)
      assert.ok(sky.water.position[axis]%step===0)
    }
    assert.equal(sky.water.position.y,.2)
  }
})

test('the glow outlasts sunset by 40 minutes, then full night is as dark as before',()=>{
  const warmth=()=>u.sunside.value.r-u.sunside.value.b
  // The autumn sun sets a little before 19:00.
  let set=17
  while(sunPosition(set,'autumn').y>0)set+=1/60
  const at=(minutes:number)=>{sample({...day,season:'autumn',hour:set+minutes/60},post);return [u.amber.value,warmth(),u.night.value]}
  const [amber,,early]=at(4),[later]=at(25)
  assert.ok(amber>.9&&later>amber*.6,`${amber} falls to ${later}`)
  assert.ok(at(40)[0]>.3&&at(40)[1]>.02)
  assert.ok(at(90)[0]===0&&at(90)[1]<0)
  // Lamps and windows read night, which keeps its curve.
  const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
  assert.ok(Math.abs(early-(1-smooth((sunPosition(set+4/60,'autumn').y+.16)/.27)))<1e-3)
  for(const season of ['autumn','winter'] as const){
    sample({...day,season,hour:23.5},post)
    assert.equal(u.skyTop.value.getHex(),0x091426)
  }
  // The short summer night is dimmer than its evening, and far lighter than one in autumn.
  sample({...day,hour:0},post)
  assert.ok(u.night.value>.5,'lamps burn')
  const midnight=u.skyTop.value.r+u.skyTop.value.g+u.skyTop.value.b
  sample({...day,hour:22.7},post)
  assert.ok(midnight<(u.skyTop.value.r+u.skyTop.value.g+u.skyTop.value.b))
  sample({...day,season:'autumn',hour:0},post)
  assert.ok(midnight>5*(u.skyTop.value.r+u.skyTop.value.g+u.skyTop.value.b))
})

test('dusk adds no glow under rain, cloud or snow',()=>{
  for(const weather of ['overcast','rain','snow'] as const){
    sample({...day,season:'autumn',weather,hour:19.3},post)
    assert.ok(u.amber.value<.05&&u.horizon.value.r<=u.horizon.value.b)
  }
})

test('only what falls from the sky closes the clouds',()=>{
  const deck=(time:Partial<SkyTime>)=>{sample({...day,...time});return u.deck.value}
  assert.equal(deck({season:'winter'}),0)
  assert.equal(deck({season:'winter',weather:'snow'}),1)
  assert.equal(deck({weather:'rain'}),1)
  // The street is still wet after the rain, under an open sky.
  assert.equal(deck({weather:'clouds',wet:1}),0)
})

test('beside a window on Ultra the bars of a railing streak into a veil, and the street ahead of the cab stays sharp',()=>{
  const before=levels.indexOf(initialLevel)
  try{
    for(const [level,front,hz,share] of [[5,false,60,1],[5,false,30,.5],[5,true,60,0],[4,false,60,0]] as const){
      startGraphics(level)
      const eye=new PerspectiveCamera(),glass=cinemaUniforms(),cinema=createCinema(sky,glass),car=new Object3D()
      let tick=0
      const frame=(speed:number)=>{
        eye.position.x-=speed/hz
        eye.updateMatrixWorld()
        const {x,y,z}=eye.position
        cinema.update({time:++tick/hz,night:1,weather:'clear',cabin:{x,y,z,tx:-1,tz:0,along:0,front,car}},eye,true,true)
      }
      frame(0)
      frame(0)
      assert.equal(glass.beside.value,0,'nothing streaks at a stop')
      frame(12.5)
      assert.ok(Math.abs(glass.beside.value-share)<1e-9,`${glass.beside.value} of a picture on step ${level} at ${hz} Hz`)
      assert.equal(glass.smear.value>0,!share,'one of both at a time')
    }
  }finally{startGraphics(before)}
})

test('the shutter closes at rest and discards the previous view after a cut',()=>{
  for(const hz of [15,60]){
    const eye=new PerspectiveCamera(),glass=cinemaUniforms(),cinema=createCinema(sky,glass)
    let tick=0
    const frame=(speed=0)=>{
      eye.position.z-=speed/hz
      eye.updateMatrixWorld()
      return cinema.update({time:++tick/hz,night:0,weather:'clear'},eye,true,true)
    }
    assert.equal(frame(),false)
    assert.equal(frame(),true)
    assert.equal(glass.smear.value,0)
    for(const jump of [
      ()=>{eye.rotation.y+=.4},
      ()=>{eye.position.x+=10},
      ()=>{eye.fov+=8;eye.updateProjectionMatrix()}
    ]){
      assert.equal(frame(40/3.6),true)
      assert.ok(glass.smear.value>0)
      jump()
      assert.equal(frame(40/3.6),false)
      assert.equal(glass.smear.value,0)
    }
  }
})

test('a slow zoom keeps the last picture, and a new lens does not',()=>{
  const cinema=createCinema(sky,cinemaUniforms()),eye=new PerspectiveCamera(50,16/9,.1,1000)
  let tick=0
  const see=(fov:number,aspect=16/9)=>{
    eye.fov=fov
    eye.aspect=aspect
    eye.updateProjectionMatrix()
    return cinema.update({time:++tick/60,night:0,weather:'clear'},eye,true,true)
  }
  see(50)
  assert.deepEqual([see(50),see(50.05),see(50.3),see(62),see(62),see(62,4/3)],[true,true,true,false,true,false])
})

test('glare fades over the same time at both cadences and starts fresh after a cut',()=>{
  sample(day,post)
  const run=(hz:number)=>{
    const eye=new PerspectiveCamera(),glass=cinemaUniforms(),cinema=createCinema(sky,glass)
    eye.lookAt(u.sunDir.value)
    eye.updateMatrixWorld()
    const frame=(tick:number)=>{
      cinema.update({time:tick/hz,night:0,weather:'clear'},eye,true,false)
      return glass.sunLens.value.w
    }
    assert.equal(frame(0),1)
    let held=1
    for(let i=1;i<=hz/15;i++)held*=1-frame(i)
    assert.ok(held>0&&held<1)
    eye.position.x+=10
    eye.updateMatrixWorld()
    assert.equal(frame(hz/15+1),1)
    return held
  }
  assert.ok(Math.abs(run(15)-run(60))<1e-8)
})

test('clear streets have cooler shade and warmer direct sun at noon and in the afternoon',()=>{
  for(const hour of [12,17]){
    for(const mode of [post,{...post,post:false}]){
      sample({...day,hour},mode)
      assert.ok(fill.color.b>fill.color.r)
      assert.ok(sun.color.r>sun.color.b)
      assert.ok(sun.intensity>fill.intensity)
      const haze=u.haze.value
      sample({...day,hour,weather:'mist'},mode)
      assert.ok(u.haze.value>haze)
    }
  }
})

test('the clear sky grades into a pale horizon with the same clear-air density on both render paths',()=>{
  sample(day,post)
  const haze=u.haze.value
  sample(day,{...post,post:false})
  assert.equal(u.haze.value,haze)
  assert.ok(u.skyTop.value.r<u.skyMid.value.r&&u.skyMid.value.r<u.horizon.value.r)
  // Keep the summer sky pale enough for the sunlit northern horizon.
  assert.ok(u.skyTop.value.r>u.skyTop.value.b*.07&&u.skyMid.value.r>u.skyMid.value.b*.2)
  const sky=u.skyMid.value.clone()
  sample({...day,weather:'mist'},post)
  sample(day,{...post,post:false})
  assert.deepEqual(u.skyMid.value,sky)
})

test('a phone gets the same clear noon as a computer',()=>{
  const direct={...post,post:false}
  const own=createSky(new Scene(),{...renderer,toneMapping:CustomToneMapping})
  const shade=(mode:Lighting)=>{
    own.update(day,{position:driver},forward,mode)
    const {color,groundColor,intensity}=own.fill
    return color.clone().add(groundColor).multiplyScalar(intensity/2)
  }
  const high=shade(post),plain=shade(direct)
  for(const c of ['r','g','b'] as const)assert.ok(Math.abs(plain[c]/high[c]-1)<.02,`${c} ${plain[c]} instead of ${high[c]}`)
})

test('only a picture with the grid of bounced light leaves shade and exposure to it on a clear day',()=>{
  const film=(mode:Lighting)=>{sample(day,mode);return [u.film.value,u.bounced.value,u.unaided.value,u.skyMid.value.clone()] as const}
  const [open,grid,,seen]=film(post),[held,none,own,kept]=film({...post,eye:false})
  assert.ok(grid>.9&&none===0&&own>.9)
  assert.ok(held<.6*open,'a phone with the light pass has no eye that closes')
  assert.ok(kept.b>.95*seen.b&&kept.r<.7*seen.r,'its sky is held back and keeps its blue')
  sample({...day,weather:'overcast'},{...post,eye:false})
  assert.ok(u.unaided.value<.1,'cloud keeps its own shade')
})

test('a wall in a low sun hands on light of its true colour, and at noon nothing changes',()=>{
  const [green,blue]=leftByAir(Math.sin(8*Math.PI/180)),bright=({r,g,b}:Color)=>.2126*r+.7152*g+.0722*b
  assert.ok(green>.72&&green<.84&&blue>.36&&blue<.5,`${green} ${blue}`)
  const gold=new Color(3,1.3,.4),hand=(from:Color,up:number,low:number,gilt=0)=>{
    const sun=from.clone(),sky=new Color(.3,.5,.9)
    handedOn(sun,sky,Math.sin(up*Math.PI/180),low,gilt)
    return {sun,sky}
  }
  const low=hand(gold,8,1)
  assert.ok(Math.abs(bright(low.sun)-bright(gold))<1e-6)
  assert.ok(low.sun.g/low.sun.r>.72&&low.sun.b/low.sun.r>.36,'a grey road before a sunny front was red')
  const gilt=hand(gold,8,1,1)
  assert.ok(bright(gilt.sun)<bright(gold)&&bright(gilt.sky)>bright(low.sky),'the shade has sky as well as sunny walls')
  assert.deepEqual(hand(gold,50,0).sun,gold)
  // The moon is bluer than any sun, and stays so.
  const moon=new Color(.32,.5,.85),kept=hand(moon,6,1).sun
  assert.ok(Math.abs(kept.b/kept.r-moon.b/moon.r)<1e-6)
})
test('a dull road mirrors a wall in a low sun without its gold, and at noon nothing changes',()=>{
  const at=(up:number,low=1)=>leastOfWalls(Math.sin(up*Math.PI/180),low),[green,blue]=at(11)
  assert.ok(green>.83&&green<.95&&blue>.6&&blue<.75,`${green} ${blue}`)
  assert.ok(at(3)[0]<green&&at(3)[1]<blue,'the last sun of an evening is redder')
  assert.deepEqual(at(50,0),[0,0])
})
test('by day the grid alone knows the shade, and every picture has the same gold in a low sun',()=>{
  const own=createSky(new Scene(),{...renderer,api:'WebGPU'} as SkyRenderer),at=(hour:number,weather:Weather,eye=true)=>{
    own.update({season:'winter',weather,hour,time:0},{position:driver},forward,{...post,eye})
    return {known:own.u.bounced.value,gold:own.sun.color.r*own.sun.intensity,blue:own.sun.color.b*own.sun.intensity,shade:own.fill.intensity}
  }
  const low=at(12.3,'clear'),plain=at(12.3,'clear',false)
  assert.ok(low.known>.9&&at(12.3,'overcast').known>.9&&plain.known===0)
  assert.ok(low.gold>8*low.blue&&Math.abs(low.gold-plain.gold)<.1*plain.gold)
  assert.ok(low.shade<.8*plain.shade)
  assert.equal(at(23,'clear').known,0)
})

test('a hall just under the street keeps the light of its lamps by day, as a deep platform does',()=>{
  const phone={...post,post:false,eye:false}
  const shown=(mode:Lighting,at:{hour?:number;below?:number;roof?:number})=>{
    const direct={...renderer,toneMapping:CustomToneMapping},sky=createSky(new Scene(),direct)
    sky.update({...day,...at},{position:driver},forward,mode)
    return {exposure:mode.post?sky.u.film.value:direct.toneMappingExposure,fill:sky.fill.intensity,daylit:sky.u.daylit.value}
  }
  for(const mode of [phone,{...post,eye:false},post])for(const hour of [9,13]){
    const deep=shown(mode,{hour,below:1,roof:1})
    for(const below of [0,.1,.4]){
      const hall=shown(mode,{hour,below,roof:1})
      assert.ok(Math.abs(hall.exposure/deep.exposure-1)<.06,`${hall.exposure} instead of ${deep.exposure} at ${hour}:00`)
      assert.ok(hall.fill<1.4*deep.fill,'the day does not blind who stands in the hall')
      assert.equal(hall.daylit,0,'the eye does not measure the day')
    }
  }
  const street=shown(phone,{})
  assert.ok(street.exposure<.6*shown(phone,{roof:1}).exposure&&street.daylit>.9,'outdoors the day decides')
})

test('a hall with the street in sight is still a hall, and a platform above the ground is not',()=>{
  const contains=([x]:readonly number[])=>x<10,sunk={contains},raised={contains,aboveGround:true}
  assert.equal(inHall([raised,sunk],[5,13,0]),true)
  assert.equal(inHall([sunk],[12,13,0]),false,'on the pavement')
  assert.equal(inHall([raised],[5,13,0]),false)
})

test('without the grid the exposure follows how much of the street lies in the sun, and never in one step',()=>{
  const street=streetSky(),skyline=new Float32Array(48*48).fill(-99),low={x:0,y:.6,z:.8}
  // A row of houses 24 m high along the south side of a street.
  for(let j=28;j<32;j++)for(let i=0;i<48;i++)skyline[j*48+i]=24
  const tile={x:0,z:0,h:new Int16Array(193*193),plants:[]}
  street.update(new Map([['0_0',{tile,house:{userData:{skyline}}}]]),{x:64,z:64},1)
  const east={x:1,z:0}
  assert.equal(street.sunlit({x:64,z:100},east,low),0,'in the shadow of the houses')
  assert.equal(street.sunlit({x:64,z:40},east,low),1,'across the street')
  let share=1
  const light=createLighting(open,()=>levels[1],true,false,()=>share),direct={...renderer,toneMapping:CustomToneMapping},own=createSky(new Scene(),direct)
  const shown=(seconds:number)=>{own.update(day,{position:driver},forward,light(driver,seconds));return direct.toneMappingExposure}
  const sunny=shown(.02)
  share=0
  const first=shown(.02)
  assert.ok(first>=sunny&&first<sunny*1.05,'no flash at the edge of a shadow')
  for(let i=0;i<300;i++)shown(.05)
  assert.ok(shown(.02)/sunny>1.6,`${shown(.02)/sunny} times as open in the shade`)
  own.update({...day,weather:'overcast'},{position:driver},forward,light(driver,.02))
  const dull=direct.toneMappingExposure
  share=1
  for(let i=0;i<300;i++)light(driver,.05)
  own.update({...day,weather:'overcast'},{position:driver},forward,light(driver,.02))
  assert.ok(Math.abs(direct.toneMappingExposure/dull-1)<.05,'cloud throws no shadows to follow')
})

test('high clouds stay in one field for the day and vary by date',()=>{
  const field=(hour:number,date:string)=>{
    sample({...day,hour,date:new Date(date)},post)
    return u.cloudField.value
  }
  const first=field(8.5,'2026-09-15T05:30Z')
  assert.equal(first,field(18.5,'2026-09-15T15:30Z'))
  assert.notEqual(first,field(8.5,'2026-09-16T05:30Z'))
  assert.equal(first,field(8.5,'2026-09-15T05:30Z'))
})

test('September sunlight warms upper walls and a closed sky lights them from above',()=>{
  const date=new Date('2026-09-15T10:00Z')
  for(const hour of [8.5,18.5]){
    sample({...day,hour,date,season:'autumn'},post)
    assert.ok(sun.color.r>sun.color.b*2&&fill.color.b>fill.color.r)
    assert.ok(u.lowSun.value>.7)
  }
  sample({...day,date,weather:'overcast'},post)
  assert.ok(fill.color.r>fill.groundColor.r*1.7)
  assert.ok(sun.intensity<fill.intensity)
  assert.equal(u.falling.value,0)
})

test('overcast closes the sky and diffuses the sun without flattening broken clouds',()=>{
  sample({...day,weather:'clouds'},post)
  const blue=u.skyTop.value.b-u.skyTop.value.r
  sample({...day,weather:'overcast'},post)
  const pale=u.skyTop.value.g
  assert.ok(u.skyTop.value.b-u.skyTop.value.r<blue*.35)
  assert.ok(sun.intensity<fill.intensity*.1)
  // What falls comes out of darker clouds.
  for(const weather of ['rain','snow'] as const){
    sample({...day,weather},post)
    assert.ok(u.skyTop.value.g<pale*.8,weather)
  }
})

test('daylight separates the colour of the air between blocks from the bright horizon',()=>{
  for(const mode of [post,{...post,post:false}]){
    sample(day,mode)
    const air=u.hazeTint.value,horizon=u.horizon.value
    assert.ok(air.r<horizon.r*.7&&air.b>air.r)
    const contrast=(metres:number)=>1-valueOf(clearAir(float(metres*u.haze.value)))[0]
    // Keep a green foreground shore, a blue middle distance and a
    // softer far skyline without a jump at the end of the mist pass.
    const samples=[50,300,1000,2000,2600,5000,10000].map(contrast)
    assert.ok(samples.every((v,i)=>!i||v<samples[i-1]))
    assert.ok(contrast(300)>.96&&contrast(1000)>.8&&contrast(2000)>.55)
    assert.ok(contrast(5000)>.15&&contrast(5000)<.4&&contrast(10000)<.1)
    sample({...day,weather:'overcast'},mode)
    assert.ok(air.r>horizon.r*.9)
  }
})

test('rising above the roofs clears the view even with the clock stopped',()=>{
  const high=new Vector3(179,287,-242)
  for(const mode of [post,{...post,post:false}]){
    sample(day,mode)
    const street=u.haze.value
    sample(day,mode,high)
    assert.ok(u.haze.value<street*.4&&u.haze.value>0)
    sample(day,mode)
    assert.equal(u.haze.value,street)
    sample({...day,weather:'mist'},mode,high)
    assert.ok(u.haze.value>street)
  }
})

test('low summer sun still rakes the street when the evening exposure takes over',()=>{
  const display={...renderer,api:'WebGPU'},outside=createSky(new Scene(),display)
  const rake=(hour:number,weather:Weather='clear')=>{
    outside.update({...day,hour,weather},{position:driver},forward,post)
    return outside.u.raking.value
  }
  assert.equal(rake(13),0)
  assert.ok(rake(20.3)>.5)
  assert.equal(outside.u.lowSun.value,0)
  assert.ok(rake(20.3,'overcast')<.15)
})

test('no light jumps while the sun crosses a clear day',()=>{
  for(const season of ['autumn','summer'] as const){
    const own=createSky(new Scene(),{...renderer,api:'WebGPU'} as SkyRenderer),at=(hour:number)=>{
      own.update({season,weather:'clear',hour,time:0},{position:driver},forward,post)
      return [own.sun.intensity,own.fill.intensity,...[own.sun.color,own.fill.color,own.fill.groundColor,own.u.sunlight.value].flatMap(c=>c.toArray())]
    }
    let last=at(5),before=last
    for(let hour=5;hour<21;hour+=1/300){
      const now=at(hour)
      // It may go fast, as at sunrise, but not start all at once.
      now.forEach((x,i)=>assert.ok(Math.abs(x-2*last[i]+before[i])<.015*Math.max(1,x),`${season}: ${i} from ${last[i]} to ${x} at ${hour.toFixed(2)}`))
      before=last
      last=now
    }
  }
})

test('snow at dusk and dawn is blue but no paint, and the ice of the bay gets the same light',()=>{
  const own=createSky(new Scene(),{...renderer,api:'WebGPU'} as SkyRenderer)
  for(const hour of [15,15.5,16,16.5,17,1,7.5,8,8.5,9,9.5,12]){
    own.update({season:'winter',weather:'clear',hour,time:0},{position:driver},forward,post)
    // At noon the low sun is warm, and only the shade is blue.
    const {open,shaded}=own.u,{r,g,b}=(hour===12?shaded:open).value
    assert.ok(b/r<4.3&&g>r&&b>g,`${(b/r).toFixed(1)} times as blue as red at ${hour}`)
    for(const part of ['r','g','b'] as const)assert.ok(shaded.value[part]<=open.value[part]&&shaded.value[part]>.04,`shade at ${hour}`)
  }
})

test('a look over the city sees farther by day and takes in more light of its lamps at night, and leaves the street as it was',()=>{
  const at=(hour:number,over?:SkyTime['over'])=>{sample({...day,hour,over},post);return [u.haze.value,u.air.value,u.shutter.value]}
  const over={x:0,z:0,sight:2,shutter:3,iris:.7,above:1,pools:1,dim:1,arcs:0}
  const [haze,air,open]=at(16.5),[far,thin,still]=at(16.5,over)
  assert.ok(Math.abs(far*2-haze)<1e-9&&Math.abs(thin*2-air)<1e-9&&open===1&&still===1)
  assert.equal(at(1,over)[2]>2,true)
  assert.deepEqual(at(16.5),[haze,air,1])
  // The eye closes over sunlit roofs, and not at night.
  const film=(hour:number,over?:SkyTime['over'])=>{at(hour,over);return u.film.value}
  assert.ok(Math.abs(film(13,over)/film(13)-.7)<.01)
  assert.ok(Math.abs(film(1,over)/film(1)-1)<.01)
  assert.ok(Math.abs(film(1,{...over,dim:.4})/film(1)-.4)<.01,'and takes in less when only lamps are left')
})

test('the light on open ground follows the sun, and snow at night still has some',()=>{
  const lit=(time:SkyTime)=>{sample(time,post);const {r,g,b}=u.open.value;return r*.3+g*.55+b*.15}
  const noon=lit(day),evening=lit({...day,hour:21}),night=lit({season:'winter',weather:'clear',hour:21,time:10})
  assert.ok(noon>3*evening&&evening>2*night&&night>.05,`${noon} ${evening} ${night}`)
})

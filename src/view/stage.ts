import {activateReviewedEast,decodeEastAsset,eastAsset} from '../metro/east-access/contract.js'
import {canSharpen,createCadence} from './cadence.js'
import {createSignals} from '../opastin/index.js'
import {createSharing} from '../sharing/index.js'
import {createMarine} from '../marine/index.js'
import {createHetki} from '../hetki/index.js'
import {createOptics} from '../optics/index.js'
import type {Lamp} from '../optics/lamps.js'
import {createRainlight} from '../rainlight/index.js'
import {createWarmup} from './warm.js'
import * as T from 'three'
import {asset,file} from '../core/files.js'
import {Session,stopPoint,type StartOptions,type JourneyInput,type Pedestrian} from '../core/session.js'
import {Cab,railAdhesion} from '../core/drive.js'
import {shortPlatforms} from '../core/stock.js'
import {routesFrom,mod} from '../core/route.js'
import {DutyTable,dutyRoutes} from '../core/duties.js'
import {fitBridges} from '../bridges/index.js'
import {createSoundscape} from '../audio/index.js'
import {stopCalls} from '../audio/speech.js'
import {createSky,type SkyTime} from './weather.js'
import {createLighting} from './lighting.js'
import {CityView} from './city.js'
import {Fleet,loadOperatorMark,loadValmet} from './fleet.js'
import {Lens,titleRear} from './lens.js'
import {showers} from './showers.js'
import {Neighbours} from './street.js'
import {decorate} from './decoration.js'
import {createTrack} from './track.js'
import {readSceneData} from './scene-data.js'
import {readMetro,readTapiolaPreview,readEastService} from '../metro/data.js'

export interface StageSettings {
  quality:0|1|2
  optics:boolean
  shadows:boolean
  reflections:boolean
  resolution:number
  fov:number
  muted:boolean
  volume:number
  effects?:number
  calls:boolean
  voices:boolean
  captions:boolean
  speech:number
  reduced:boolean
  touch:boolean
  season:SkyTime['season']
  weather:SkyTime['weather']
}
type SceneFrame=SkyTime & {
  clock:number; walker:Pedestrian|null; night:number; watery?:number
  dynamicLamps?:readonly Lamp[]
  contactHeight(p:{x:number; z:number}):number
}
type StageStart=StartOptions|{mode:'menu'}
export const nextPaint=()=>new Promise<number>(requestAnimationFrame)
export const titleStart=4306
const WEATHER_WIND:Record<SkyTime['weather'],number>={clear:.30,clouds:.48,overcast:.56,mist:.24,rain:.86,snow:.78}
const SEASON_WIND:Record<SkyTime['season'],number>={spring:1,summer:.88,autumn:1.22,winter:1.12}
function seasonalWind(season:SkyTime['season'],weather:SkyTime['weather'],t:number){
  const base=WEATHER_WIND[weather]*SEASON_WIND[season]
  return Math.max(.15,Math.min(1.35,base+.12*Math.sin(t*.19)*Math.sin(t*.07)))
}

export async function makeStage(canvas:HTMLCanvasElement,settings:StageSettings,progress:(value:number)=>void){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,8000)
  const display=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance',alpha:false})
  display.info.autoReset=false
  display.toneMapping=T.NeutralToneMapping
  display.shadowMap.enabled=true
  display.shadowMap.type=T.PCFShadowMap
  const caption=document.getElementById('speech-caption')
  const calls=stopCalls()
  const sound=createSoundscape(line=>{
    if(!caption)return
    caption.textContent=line??''
    caption.hidden=line===null||!settings.captions
  })
  progress(.08)
  // Start all startup downloads immediately (before waiting on paint) and
  // advance the loading bar smoothly as each bundle finishes, instead of
  // stalling at 8% across ~20 MB of downloads and a second extras waterfall.
  const totalWeight=24
  let loadedWeight=0
  const trackLoad=<T>(p:Promise<T>,weight:number)=>p.then(v=>{
    loadedWeight+=weight
    progress(.08+.16*Math.min(1,loadedWeight/totalWeight))
    return v
  })
  const cityP=trackLoad(file('city.json'),.5)
  const preview=new URLSearchParams(location.search)
  const localTapiola=(location.hostname==='127.0.0.1'||location.hostname==='localhost')&&
    preview.get('metro-preview')==='tapiola'
  const localEast=(location.hostname==='127.0.0.1'||location.hostname==='localhost')&&
    location.protocol==='http:'&&preview.get('metro-preview')==='east'
  async function eastMetro(){
    const approved=await activateReviewedEast(location,async name=>{
      const r=await fetch(asset(name))
      if(!r.ok)throw Error('Missing reviewed eastern '+name)
      return r.arrayBuffer()
    },async bytes=>readEastService(await decodeEastAsset(bytes)))
    if(!approved)console.warn('Eastern preview unavailable: no reviewed 16-station pack.')
    return approved
  }
  async function previewMetro(){
    const candidate=readTapiolaPreview(await file('metro-tapiola-preview.rc'),preview.get('metro-cab')==='practice')
    if(candidate.helmakuja){
      const files=[
        ['city.json',candidate.helmakuja.citySha],
        ['tiles/-41_-3.rc',candidate.helmakuja.tileSha],
      ]
      await Promise.all(files.map(async ([name,expected])=>{
        const res=await fetch(asset(name))
        const hash=res.ok&&Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await res.arrayBuffer())))
          .map(n=>n.toString(16).padStart(2,'0')).join('')
        if(hash!==expected)throw Error('Private Helmakuja proof mismatches '+name)
      }))
    }
    return candidate
  }
  const extrasP=cityP.then(cityRaw=>{
    const extras=cityRaw&&typeof cityRaw==='object'&&'extras' in cityRaw&&Array.isArray(cityRaw.extras)?cityRaw.extras:[]
    const has=(name:string)=>extras.includes(name)
    return Promise.all([
      has('piers.rc')?trackLoad(file('piers.rc'),.5):undefined,
      has('signals.rc')?trackLoad(file('signals.rc'),.5):null,
      has('marine.rc')?trackLoad(file('marine.rc'),.5):undefined,
      (has('metro.rc')||localTapiola||localEast)?trackLoad(
        (localTapiola?previewMetro():localEast?eastMetro().catch(error=>{
          console.warn('Unreviewed eastern assets refused',error)
          return undefined
        }).then(approved=>approved??(has('metro.rc')?file('metro.rc').then(readMetro):undefined)):
          file('metro.rc').then(readMetro)).catch(error=>{
        console.warn('Metro unavailable',error)
        return undefined
      }),.5):undefined
    ])
  })
  const [cityRaw,pathsRaw,horizonRaw,timetable,network,trafficRaw,walkersRaw,fronts,,[piersRaw,signalsRaw,boats,metro]]=await Promise.all([
    cityP,
    trackLoad(file('paths.rc'),4),
    trackLoad(file('horizon.rc'),11),
    trackLoad(file('timetable.rc'),1),
    trackLoad(file('network.rc'),.5),
    trackLoad(file('traffic.rc'),2),
    trackLoad(file('walkers.rc'),3),
    trackLoad(file('fronts.json').catch(()=>({tiles:{}})),.5),
    loadOperatorMark().catch(()=>false),
    extrasP
  ])
  const exactManifest=eastAsset(metro,'city.json')
  const {meta,paths,horizon,traffic,walkers}=readSceneData(exactManifest?await decodeEastAsset(exactManifest):cityRaw,
    pathsRaw,horizonRaw,trafficRaw,walkersRaw)
  if(piersRaw)paths.piers=piersRaw
  const signals=createSignals(signalsRaw)
  scene.add(signals.group)
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const rails=routesFrom(paths),routes=dutyRoutes(rails,paths.turns),table=new DutyTable(routes,timetable,paths.turns)
  table.sharing=createSharing(paths.sharing)
  progress(.26)
  await nextPaint()
  const sky=createSky(scene,display)
  const pointer=matchMedia('(pointer:coarse)')
  const city=new CityView(scene,meta,paths,horizon,sky,settings.quality,pointer.matches&&settings.quality===0,
    metro)
  city.flora.canopyLight.value=sky.u.canopyLight.value
  progress(.45)
  await nextPaint()
  const details=decorate(city,fronts)
  const lens=new Lens(camera,city.ground)
  const game=new Session(routes,table,city.ground)
  const weatherFX=showers(scene,sky)
  const track=createTrack(rails,paths,table,{mobile:pointer.matches,stream:true,streamPlatforms:true})
  const fleet=new Fleet(routes)
  fleet.setRoute('12-0')
  const optics=createOptics(display,scene,camera,sky,city)
  const lighting=createLighting(city.ground,settings,optics.supported)
  const rainlight=createRainlight(display,scene,camera,city,sky,fleet)
  const life=new Neighbours(city,routes,paths,traffic,walkers)
  game.roads=life.traffic??undefined
  const marine=createMarine(boats)
  const hetki=createHetki({paths,routes,ground:city.ground})
  scene.add(marine.group)
  life.group.add(hetki.group)
  scene.add(track.railLayer,track.wireLayer,track.stops,fleet.group,life.group)
  const layers={...city.layers,rails:track.railLayer,wires:track.wireLayer,stops:track.stops,
    fleet:fleet.group,people:life.group,water:sky.water}
  // Sub-pixel street detail and distant 600-3160 m horizon canopies do not read
  // in the 544x312 planar sea reflection; active near/mid trees remain reflected.
  const mirrorHide=[city.layers.objects,city.horizon.trees,life.group,signals.group,track.wireLayer,track.railLayer]
  const forward=new T.Vector3(),gl=display.getContext()
  const lastMirrorPos=new T.Vector3(),lastMirrorQuat=new T.Quaternion()
  const lastShadowPos=new T.Vector3(),lastShadowTarget=new T.Vector3()
  const tramLamps:[number,number,number,number,number,number,number,number][]=[]
  function pushTramLamps(x:number,y:number,z:number,tx:number,tz:number,beam:number,braking:boolean){
    // Warm-white headlight pool ~19 m ahead of tram centre (~5 m past nose)
    tramLamps.push([x+tx*19,y+1.45,z+tz*19,17,beam*6.5,1,.96,.84])
    // Ruby tail / brake-light pool ~16 m behind tram centre
    tramLamps.push([x-tx*16,y+1.15,z-tz*16,braking?11:7,beam*(braking?4.8:1.8),1,.14,.08])
  }
  let lastMirrorHour=NaN,lastShadowChanged=-1,lastShadowPaused=false,shadowSkipped=0
  let tick=0,lastMirror=false,titleTime=0,time=0
  let ctx:SceneFrame
  const cadence=createCadence()
  let adaptive=false
  function resize(){
    const detail=settings.quality
    const px=innerWidth*innerHeight
    const coarse=pointer.matches
    city.setMobile(coarse&&detail<=1)
    adaptive=canSharpen(settings,coarse,devicePixelRatio,px)
    cadence.reset()
    const ceiling=[1.17e6,2.1e6,4.4e6][detail]
    const dprCap=coarse?[1,1.15,1.35][detail]:[1,1.15,1.7][detail]
    const effective=Math.min(Math.sqrt(ceiling/px),Math.min(devicePixelRatio,dprCap)*settings.resolution)
    display.setPixelRatio(effective)
    display.setSize(innerWidth,innerHeight,false)
    optics.resize()
    display.shadowMap.enabled=settings.shadows
    const shadowRes=coarse&&detail===0?768:detail===0||(coarse&&detail===1)?1024:2048
    if(sky.sun.shadow.mapSize.x!==shadowRes){
      sky.sun.shadow.mapSize.set(shadowRes,shadowRes)
      sky.sun.shadow.map?.dispose()
      sky.sun.shadow.map=null
    }
    life.detail=city.quality=detail
    life.mobile=coarse
    const actorShadows=detail>0&&!(coarse&&detail===1)
    life.life.setShadows(actorShadows)
    life.wildlife.setShadows(actorShadows)
    fleet.carriages.setShadows(actorShadows)
    city.force=true
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    lens.lastFov=0
  }
  function title(){
    game.mode='menu'
    game.walker=null
    game.controlled=game.displaced=game.parked=game.ride=null
    game.view='exterior'
    game.key='12-0'
    game.stock='x54'
    game.number=638
    game.clock=21.51*3600
    game.train={s:titleStart,speed:9.1,doors:0,doorSide:1,traction:.21,brake:0}
    game.traffic=[]
    game.rate=1
    game.paused=false
    titleTime=0
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    return game.pose
  }
  const warm=createWarmup(display,scene,camera,city,settings,rainlight)
  async function prepare(options:StageStart,report:(value:number)=>void=()=>{},all=false){
    signals.reset()
    calls.reset()
    sound.resetSpeech()
    const gameMode=options.mode
    let pos
    if(gameMode==='menu')pos=title()
    else if(gameMode==='walk')pos=options.point??stopPoint(routes[options.key],options.index??0)
    else{
      const r=routes[options.key]
      pos=r.pose(options.s??r.stops[options.index??0].s)
    }
    await city.prepare(pos,report,all)
    if(gameMode!=='menu')city.halli.update({clock:options.time??game.clock})
    if(gameMode==='walk'&&!city.ground.spawn(pos.x,pos.z,options.point?51:7)){
      throw Error('Pick a pavement or a park closer to the tram line.')
    }
    if(gameMode!=='menu')game.start(options)
    if(game.stock==='valmet'||(gameMode!=='menu'&&Object.values(routes).some(r=>shortPlatforms(r.line))))await loadValmet()
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    if(gameMode!=='menu')fleet.warm(routes[game.key],game.stock,3)
    lastMirror=false
    await warm(gameMode==='menu')
    frame(0,{})
    await nextPaint()
  }
  // The door's neighbourhood has already streamed in during the walk.
  function emerge(options:StartOptions){
    signals.reset()
    calls.reset()
    sound.resetSpeech()
    game.start(options)
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    lastMirror=false
  }
  // Stream the existing street scene while approaching the portal. The
  // metro owns the clock and eye. Leave the suspended street trip alone.
  function surface(eye:T.PerspectiveCamera,clock:number,dt:number,draw:boolean){
    const outdoor:SceneFrame={time:clock,clock,hour:mod(clock/3600,24),walker:null,season:settings.season,
      contactHeight:track.clearances.height,weather:settings.weather,wind:settings.weather==='rain'?.86:.47,night:0}
    eye.getWorldDirection(forward)
    outdoor.night=sky.update(outdoor,eye,forward,lighting(eye.position,dt,false),dt)
    city.update(eye,forward,outdoor)
    details.update(outdoor)
    track.update(eye,outdoor)
    if(draw){
      marine.update(outdoor,eye.position)
      weatherFX(outdoor,{view:'exterior'})
      sky.reflect(eye,false,false)
      lastMirror=false
      // Old street actors have no place at the new eye or service time.
      const traffic=[fleet.group,life.group,signals.group]
      const flags=traffic.map(o=>o.visible)
      for(const o of traffic)o.visible=false
      try{display.render(scene,eye)}
      finally{traffic.forEach((o,i)=>o.visible=flags[i])}
    }
    return outdoor.night
  }
  function frame(dt:number,inputs:Partial<JourneyInput>){
    if(adaptive){
      const ratio=cadence.sample(dt)
      if(ratio!==undefined)display.setDrawingBufferSize(innerWidth,innerHeight,ratio)
    }
    display.info.reset()
    const menu=game.mode==='menu'
    const step=game.paused?0:dt
    let heavyAdvance=false
    if(menu){
      if(!settings.reduced){
        titleTime=mod(titleTime+step,84)
        game.train.s=titleStart+(titleTime%28)*8.15
      }
      game.clock=21.51*3600+titleTime%28
    }else{
      if(!game.paused&&!lens.free){
        if(game.train instanceof Cab)game.train.adhesion=railAdhesion(settings.season,settings.weather)
        const tAdv=performance.now()
        game.advance(dt,inputs)
        heavyAdvance=performance.now()-tAdv>2.5
      }
      if((!game.walking&&fleet.player.route.key!==game.key)||fleet.player.fleetNumber!==game.number||fleet.player.stock!==game.stock)fleet.setRoute(game.key,game.number,game.stock)
    }
    const elapsed=step*game.rate
    time+=elapsed
    const activeSeason=menu?'summer':settings.season,activeWeather=menu?'clouds':settings.weather
    ctx={time,contactHeight:track.clearances.height,hour:mod(game.clock/3600,24),clock:game.clock,walker:game.walker,season:activeSeason,
      weather:activeWeather,wind:seasonalWind(activeSeason,activeWeather,time),night:sky.u.night.value}
    if(lens.bird?.sunset)Object.assign(ctx,{hour:21.51,season:'summer',weather:'clouds'})
    // Place the eye before the environment, then submit actors with current light.
    if(!game.walking)fleet.player.pose(game.train.s,game.train,ctx)
    lens.update(game,fleet,dt,settings,inputs,titleTime)
    camera.getWorldDirection(forward)
    // The camera can fly across a covered area while the timetable is paused.
    ctx.night=sky.update(ctx,camera,forward,lighting(camera.position,dt,menu,lens.bird?.sunset),elapsed)
    const p=camera.position
    const wet=p.x>725&&p.x<4020||p.z< -671&&p.z> -897||p.y>31
    const mirror=settings.reflections&&wet
    city.update(camera,forward,ctx,heavyAdvance)
    const tileBuilt=city.busy
    details.update(ctx)
    track.update(camera,ctx)
    fleet.update(game,ctx,camera,true,forward,settings.quality,mirror,heavyAdvance||tileBuilt)
    life.update(game,ctx,camera,forward)
    signals.update(ctx,camera.position,game,life.roadUsers)
    const speaker=hetki.update({...ctx,people:life.people},camera.position,game)
    const silent=menu||game.paused||settings.muted||lens.free||lens.bird
    const speech=sound.speaking(silent?0:settings.volume*settings.speech)
    if(speech){
      if(game.walking)calls.reset()
      else if(settings.calls&&game.train.doors<.01){
        const code=calls.next(game.key,game.route.stops,game.route.serviceCount,game.next,
          game.train.s,game.train.speed,game.train.direction??1)
        if(code)speech.sayStop(code)
      }
      if(speaker&&settings.voices){
        const dx=speaker.x-camera.position.x,dz=speaker.z-camera.position.z
        const distance=Math.hypot(dx,speaker.y+1.5-camera.position.y,dz)
        const inside=game.view==='cab'||game.view==='saloon'||game.view==='aisle'
        const side=camera.matrixWorld.elements
        const pan=(dx*side[0]+dz*side[2])/Math.max(distance,.1)
        speech.visit(speaker.role,distance,inside,pan,speaker.visible)
      }else speech.cancelVisit()
    }
    marine.update(ctx,camera.position)
    weatherFX(ctx,game)
    rainlight.update(ctx,settings.quality,settings.reflections,heavyAdvance||tileBuilt)
    const mirrorMoved=!lastMirror||lastMirrorPos.distanceToSquared(p)>.0025||
      Math.abs(camera.quaternion.dot(lastMirrorQuat))<.99998||Math.abs(ctx.hour-lastMirrorHour)>1e-4
    const coarse=pointer.matches
    const mirrorStride=mirrorMoved?(coarse?(settings.quality===2?7:9):(settings.quality===2?6:7)):(coarse?20:18)
    const drawMirror=mirror&&(!lastMirror||(game.paused&&!lens.bird&&mirrorMoved)||(!heavyAdvance&&!tileBuilt&&tick%mirrorStride===0))
    sky.reflect(camera,mirror,drawMirror,mirrorHide)
    if(drawMirror){
      lastMirrorPos.copy(p)
      lastMirrorQuat.copy(camera.quaternion)
      lastMirrorHour=ctx.hour
    }
    lastMirror=mirror
    const shadowSamePos=lastShadowPos.distanceToSquared(sky.sun.position)<.0225&&
      lastShadowTarget.distanceToSquared(sky.sun.target.position)<.0225
    const shadowStatic=settings.shadows&&game.paused&&lastShadowPaused&&lastShadowChanged===city.changed&&
      lastShadowPos.distanceToSquared(sky.sun.position)<1e-4&&
      lastShadowTarget.distanceToSquared(sky.sun.target.position)<1e-4
    // Pace shadow-map redraws during smooth motion and never stack a shadow
    // redraw onto a heavy traffic-tick or tile-build frame.
    const shadowStride=shadowSamePos?(coarse?8:6):(coarse?(settings.quality===0?6:5):(settings.quality===0?5:4))
    const shadowDefer=(heavyAdvance||tileBuilt)&&shadowSkipped<4&&lastShadowChanged>=0
    // On the close title rear shot the moving cab receives its own shadow.
    // Reusing the previous caster pose blacks out the new rear face until
    // the next map refresh. Keep the other views on their existing budget.
    const liveRearShadow=settings.shadows&&menu&&step>0&&!settings.reduced&&titleRear(titleTime)
    const shadowSkip=!liveRearShadow&&(shadowStatic||shadowDefer||(settings.shadows&&!game.paused&&lastShadowChanged===city.changed&&
      lastShadowPos.distanceToSquared(sky.sun.position)<25&&tick%shadowStride!==0))
    display.shadowMap.autoUpdate=!shadowSkip
    if(!shadowSkip){
      lastShadowPos.copy(sky.sun.position)
      lastShadowTarget.copy(sky.sun.target.position)
      lastShadowChanged=city.changed
      lastShadowPaused=game.paused
      shadowSkipped=0
    }else shadowSkipped++
    tramLamps.length=0
    const beam=ctx.night>.04?Math.max(ctx.night,ctx.weather==='rain'?.55:0):0
    if(beam>.04&&settings.quality>=1){
      if(!game.walking){
        const gp=game.pose
        const braking=(game.train.brake??0)>.08||game.train.speed<.15
        pushTramLamps(gp.x,gp.y,gp.z,gp.tx,gp.tz,beam,braking)
      }
      for(let i=0;i<fleet.visible.length&&tramLamps.length<14;i++){
        const v=fleet.visible[i]
        if(v.dist>6400)continue
        pushTramLamps(v.pos.x,v.pos.y,v.pos.z,v.pos.tx,v.pos.tz,beam,v.entry.speed<.2)
      }
      if(tramLamps.length)ctx.dynamicLamps=tramLamps
    }
    optics.render(ctx,settings.optics===false||(coarse&&settings.quality<2)?0:settings.quality)
    tick++
    if(!menu&&!lens.bird){
      let close=null,distance=1e3
      if(game.walking){
        for(const v of fleet.visible)if(v.dist<distance*distance){close=v;distance=Math.sqrt(v.dist)}
      }else distance=Math.hypot(game.pose.x-p.x,game.pose.z-p.z)
      const t=game.walking?close?.entry:game.train
      const route=close?.train.route??game.route
      ctx.watery=wet?.83:.04
      sound.update({...ctx,stock:game.walking?close?.entry.stock:game.stock,dt:step,view:game.walking?'walk':game.view==='cab'?'cab':
        game.view==='saloon'||game.view==='aisle'?'saloon':'exterior',speed:t?.speed||0,traction:t&&'traction' in t&&typeof t.traction==='number'?t.traction||0:0,
        brake:t&&'brake' in t&&typeof t.brake==='number'?t.brake||0:0,doors:t?.doors||0,curvature:t?route.pose(t.s).curvature:0,
        bridge:!!(t&&route.bridgeAt(t.s)),walking:game.pace,distance,
        volume:settings.volume*(settings.effects??1),muted:settings.muted,watery:wet?.83:.04,city:p.x<670?.93:p.x>4100?.48:.23})
    }
  }
  resize()
  progress(.65)
  await nextPaint()
  await prepare({mode:'menu'},v=>progress(.65+v*.27))
  progress(.97)
  await nextPaint()
  return {scene,camera,display,sky,city,game,paths,routes,table,network,meta,metro,surface,fleet,life,marine,hetki,signals,track,layers,forward,
    lens,sound,frame,resize,prepare,emerge,title,gl,optics,rainlight,get ctx(){return ctx},get tick(){return tick},get titleTime(){return titleTime}}
}

export type Stage=Awaited<ReturnType<typeof makeStage>>

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,Group,PerspectiveCamera,Scene,Vector2} from 'three'
import {uniform} from 'three/tsl'
import {levels} from '../web/render/levels.js'
import {Clearance} from '../web/scene/clearance.js'
import type {NightPlayer} from '../web/scene/hours/index.js'

const noop=()=>{}
class Page {
  classList={add:noop,remove:noop}
  hidden=false
  style={}
  append(){}
  remove(){}
  focus(){}
  setAttribute(){}
  querySelector(){return null}
}
class Canvas extends Page {}
Object.assign(globalThis,{HTMLElement:Page,HTMLCanvasElement:Canvas,Element:Page,addEventListener:noop,
  document:{hidden:false,body:new Page(),createElement:()=>new Page(),getElementById:()=>new Canvas(),querySelector:()=>new Page(),addEventListener:noop,removeEventListener:noop}})
const {Night}=await import('../web/scene/hours/index.js'),{LENGTH}=await import('../web/scene/hours/pace.js')

/** A tram at a stop with the player in it, in a city without houses. */
function journey(weather:'clear'|'snow'='clear'){
  const pose=(s:number)=>({x:0,y:4,z:-s,tx:0,tz:-1,curvature:0,grade:0})
  const route={line:'12',length:4000,pose,points:{length:401,x:()=>0,z:(i:number)=>-10*i},stops:[{s:240,name:'Hakaniemi'}]},clock=86400+16.5*3600
  const game={pose:pose(245),paused:false,clock,walking:false,view:'saloon',mode:'drive',key:'12-0',route,train:{s:245,speed:7,doors:0,direction:1},car:{s:245},
    traffic:[{uid:'a',key:'12-0',s:600,speed:4,doors:0},{uid:'b',key:'12-0',s:1600,speed:0,doors:1}]}
  const camera=new PerspectiveCamera(62,16/9,.1,9000)
  camera.position.set(.6,6.1,-245)
  camera.rotation.set(-.05,.8,.02,'YXZ')
  camera.updateMatrixWorld()
  const ground={meta:{bounds:[-1e5,-1e5,1e5,1e5],sea:0},tiles:new Map(),surface:()=>({y:4,blocked:false})}
  const lens={bird:null as InstanceType<typeof Night>|null,cut:false,clearance:new Clearance(ground),eye:camera,frame(fov:number,_x:number,_y:number,near:number){
    Object.assign(camera,{fov,near})
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }}
  const u={cloudPhase:uniform(12.5),night:uniform(0),sunBright:uniform(1),haze:uniform(0),sunlight:uniform(new Color()),skyMid:uniform(new Color())}
  const stage={camera,lens,scene:new Scene(),sky:{u},relief:()=>4,routes:{'12-0':route},life:{blur:undefined},midnight:{lots:{on:()=>false}},
    table:{routes:{'12-0':route},runs:{'12-0':[[],[],[],[],[],[],[]]},charts:{},at:()=>[]},
    level:levels[levels.length-1],ctx:{season:'autumn',weather,time:33,hour:16.5},city:{ground,prepare:async()=>{},overlook(){},raiseSkyline(){}},
    display:{domElement:new Canvas(),getDrawingBufferSize:(size:Vector2)=>size.set(1280,720)},
    sound:{suspend:noop,resume:noop,context:noop},fleet:{player:{group:new Group(),pose:noop},passengers:[]}}
  const settings={touch:false,fov:62,season:'autumn',weather:'clear',volume:0,muted:true,reduced:false} as const
  const player={game,settings,stage,input:{clear:noop,draw:noop},pages:{hide:noop},hud:{refresh:noop},
    hidden:false,loading:false,playing:true,stale:false,last:0,save:noop,open:noop}
  return {game,camera,lens,u,stage,settings,player:player as unknown as NightPlayer}
}

test('the player is back in the same seat at the same moment, after the whole night or a part of it',()=>{
  for(const [step,seen] of [[1/15,LENGTH],[1/60,-.8],[1/60,.4],[1/60,4],[1/30,11]]){
    const {game,camera,lens,u,stage,settings,player}=journey(),before=structuredClone(game.traffic),train={...game.train},{clock}=game
    lens.frame(62,0,0,.1)
    const eye=camera.matrixWorld.toArray(),picture=camera.projectionMatrix.toArray(),night=new Night(player)
    let highest=0,since=0,clouds=0,height=Infinity,low=90
    while(lens.bird){
      if(night.t>=seen)night.action('escape')
      night.update(lens,step,{},settings)
      night.hours.drawn()
      if(night.t>=seen)since+=step
      highest=Math.max(highest,camera.position.y)
      const now=night.sky.turning?.cloud??0
      assert.ok(Math.abs(now-(clouds||now))<(since?.12:.03),'clouds come and go slowly')
      clouds=now
      if(night.t>0&&!since)low=Math.min(low,Math.abs(night.sky.hour-24))
      assert.ok(since<2.9,'the way home is short')
      if(since>step*2&&seen>2)assert.ok(camera.position.y<=height+.01,'the camera falls straight home')
      height=camera.position.y
    }
    if(seen>10){
      assert.ok(highest>280)
      assert.ok(low<1,'it passed through midnight')
    }
    assert.equal(clouds,.23,'the sky of the seat is clear again')
    assert.deepEqual(camera.matrixWorld.toArray(),eye)
    assert.deepEqual(camera.projectionMatrix.toArray(),picture)
    assert.deepEqual(game.traffic,before)
    assert.deepEqual(game.train,train)
    assert.equal(game.clock,clock)
    assert.equal(u.cloudPhase.value,12.5)
    assert.equal(stage.scene.children.length,0)
    assert.equal(stage.life.blur,undefined)
    assert.equal(lens.cut,false)
    assert.equal(game.paused,false)
  }
})

test('snow and grey clouds make way for the city, and are back at the seat',()=>{
  const {lens,settings,player}=journey('snow'),night=new Night(player),seen:string[]=[]
  let last=1
  while(lens.bird){
    night.update(lens,1/30,{},settings)
    night.hours.drawn()
    const {turning,weather}=night.sky,now=turning?.fall??0
    assert.equal(weather,turning?.weather)
    assert.ok(Math.abs(now-last)<.2,`${last} to ${now}`)
    if(night.t>4&&night.t<14)assert.ok(turning&&turning.cloud<.5&&turning.mist<.01&&!now)
    if(seen.at(-1)!==weather)seen.push(weather)
    last=now
  }
  assert.deepEqual(seen,['snow','clear','snow'])
  assert.equal(last,1)
})

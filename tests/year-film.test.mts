import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,PerspectiveCamera,Scene,Vector2} from 'three'
import {uniform} from 'three/tsl'
import {FILM} from '../web/render/year.js'
import {levels} from '../web/render/levels.js'
import type {YearPlayer} from '../web/scene/year/index.js'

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
const {YearFilm}=await import('../web/scene/year/index.js')
const {cleared}=await import('../web/life/people/clear.js'),{CALLS,callAt,callsNear,exposedAt}=await import('../web/scene/year/trams.js')

/** A tram every ten minutes, which stands at 300 m for 25 seconds. */
function timetable(clock:number){
  const run=Math.floor(clock/600),t=clock-run*600,s=t<100?t*3:t<125?300:300+(t-125)*8
  return [{uid:`r${run}`,key:'4-0',s,speed:t<100?3:t<125?0:8,doors:0}]
}
test('two trams stand at the stop for a moment, and the seasons in between are free',()=>{
  const calls=callsNear({at:timetable},86400+14*3600,(_,s)=>Math.abs(s-300)<30)
  assert.equal(calls.length,CALLS.length)
  assert.ok(calls.every(c=>c.to-c.from>=23&&c.to-c.from<=25))
  let front=0,longest=0,before:number|undefined
  for(let i=0;i<=900;i++){
    const call=callAt(calls,i/30),s=call&&timetable(call.clock)[0].s
    front=s!==undefined&&Math.abs(s-300)<20?front+1/30:0
    longest=Math.max(longest,front)
    if(s!==undefined&&before!==undefined&&before<=s)assert.ok(s-before<4,`${s-before} m in one picture`)
    before=s
    if(i>7.5*30&&i<15.5*30||i>25*30||i===0)assert.equal(call,undefined,`a tram at ${i/30} s`)
  }
  assert.ok(longest>1&&longest<2.5,`${longest} s in front`)
  assert.equal(callAt([],3),undefined)
  // What is left of a tram that went by, half a second after it is out of sight, and of everything before the last picture.
  const left=(from:number,until:number)=>{let share=1;for(let t=from;t<until;t+=1/30)share*=Math.exp(-1/30/exposedAt(calls,t));return share}
  for(const at of CALLS)assert.ok(left(at+2,at+2.5)<.06,`${left(at+2,at+2.5)} of a tram is left`)
  assert.ok(left(FILM-.6,FILM)<.02)
  assert.ok(exposedAt(calls,CALLS[1])>.8&&exposedAt(calls,12)>.8&&exposedAt([],5)>.8)
})

/** A tram on its way, with a stop of this width and an avenue near it. */
function journey(width:number){
  const pose=(s:number,q=0)=>({x:q,y:4,z:-s,tx:0,tz:-1,yaw:0,curvature:0,grade:0})
  const route={line:'4',length:4000,pose,stops:[{s:300}],nearest:(x:number,z:number)=>({...pose(-z),s:-z,distance:Math.abs(x)}),beyond:(s:number,_:number,z:number,far:number)=>Math.abs(s+z)>far}
  const game={pose:pose(245),paused:false,clock:86400+9*3600,walking:false,view:'cab',mode:'drive',key:'4-0',route,train:{s:245,speed:7,doors:0,direction:1},car:{s:245},traffic:[{uid:'a',key:'4-0',s:600,speed:4,doors:0}]}
  const camera=new PerspectiveCamera(62,16/9,.1,9000)
  camera.position.set(0,6.1,-245)
  camera.updateMatrixWorld()
  const plants=Array.from({length:20},(_,i)=>[i%2?7:-7,4,-200-i*5,12,'linden',i]),ground={meta:{bounds:[-1e5,-1e5,1e5,1e5],sea:0},tiles:new Map([['0_-2',{plants,buildings:[],props:[]}]]),surface:()=>({y:4.3,blocked:false})}
  const lens={bird:null as InstanceType<typeof YearFilm>|null,cut:false,clearance:{crossed:()=>0},eye:camera,frame(fov:number,_x:number,_y:number,near:number){Object.assign(camera,{fov,near});camera.updateProjectionMatrix();camera.updateMatrixWorld()}}
  const u={cloudPhase:uniform(12.5),sunlight:uniform(new Color())},life={blur:undefined}
  const stage={camera,lens,relief:()=>4,scene:new Scene(),sky:{u},routes:{'4-0':route},life,level:levels[levels.length-1],ctx:{season:'winter',weather:'snow',time:33,hour:9},
    track:{furniture:[{origin:pose(300,1.35),sign:{width,side:1,code:'H1'}}]},table:{at:timetable},
    city:{ground,changingStreets:false,flora:{passes:true}},hold:{busy:true},display:{domElement:new Canvas(),missed:false,getDrawingBufferSize:(size:Vector2)=>size.set(1280,720)},sound:{suspend:noop,resume:noop,context:noop}}
  const settings={touch:false,fov:62,season:'winter',weather:'snow',volume:0,muted:true,reduced:false} as const
  const player={game,settings,stage,input:{clear:noop,draw:noop},pages:{hide:noop},hud:{refresh:noop},hidden:false,loading:false,playing:true,stale:false,last:0,save:noop,open:noop}
  return {game,camera,lens,u,stage,settings,player:player as unknown as YearPlayer}
}

test('a year at a stop, whole or cut short, leaves the journey as it was',async()=>{
  for(const [width,step,until] of [[3.6,1/15,99],[1.95,1/60,99],[3.6,1/30,7]] as const){
    const {game,camera,lens,u,stage,player}=journey(width),before=structuredClone({traffic:game.traffic,train:game.train,clock:game.clock})
    const film=YearFilm.at(player)
    assert.ok(film,`a view from a platform of ${width} m`)
    assert.equal(lens.bird,film)
    assert.equal(stage.scene.children.length,1,'icicles')
    let seen=0,n=0
    const ridden=new Set<number>()
    const eye:number[][]=[]
    while(lens.bird&&n++<4000){
      if(film.t>until)await film.action('escape')
      if(!lens.bird)break
      stage.hold.busy=n<200
      film.update(lens as never,step)
      assert.ok(n>=200||film.t<0,'the film waits for shapes that are held back')
      film.hours.drawn()
      assert.equal(film.hours.exposed.step,step,'the film goes on while the journey waits')
      assert.ok(film.hours.exposed.seconds<.2||film.t>=0,'nothing half drawn stays in the first picture')
      if(film.t>0)eye.push(camera.position.toArray())
      seen=Math.max(seen,film.t)
      assert.ok(film.hours.shown.traffic.length<=1)
      if(film.t>0)ridden.add(film.hours.shown.traffic.length)
      if(lens.bird)assert.equal(cleared(camera.position.x,4.3,camera.position.z-5),true,'nobody in front of the camera')
    }
    assert.ok(seen>Math.min(until,FILM),`${seen} s seen`)
    assert.ok(eye.every(p=>p.every((v,i)=>v===eye[0][i])),'the eye never moves')
    assert.deepEqual({traffic:game.traffic,train:game.train,clock:game.clock},before)
    assert.equal(u.cloudPhase.value,12.5)
    assert.equal(stage.scene.children.length,0)
    assert.deepEqual([...ridden].sort(),[0,1],'a tram comes, and the street is empty at other times')
    assert.equal(cleared(film.x,4.3,film.z-5),false,'people come back')
  }
})

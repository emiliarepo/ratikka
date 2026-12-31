import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshLambertMaterial,PerspectiveCamera,Scene,Vector2} from 'three'
import {uniform} from 'three/tsl'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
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
const {AgesFilm}=await import('../web/scene/ages/index.js')
const {now}=await import('../web/render/standing.js')
const {FILM,FIRST,TODAY}=await import('../web/scene/ages/pace.js')

/** A tram in a street of 1908 with a lamp, a tree and a house. */
function journey(){
  const pose=(s:number,q=0)=>({x:q,y:4,z:-s,tx:0,tz:-1,yaw:0,curvature:0,grade:0})
  const route={line:'4',length:4000,pose,stops:[],nearest:(x:number,z:number)=>({...pose(-z),s:-z,distance:Math.abs(x)}),beyond:()=>false}
  const game={pose:pose(245),paused:false,clock:86400+14*3600,walking:false,view:'cab',mode:'drive',key:'4-0',route,train:{s:245,speed:7,doors:0,direction:1},car:{s:245},traffic:[{uid:'a',key:'4-0',s:600,speed:4,doors:0}]}
  const camera=new PerspectiveCamera(62,16/9,.1,9000)
  camera.position.set(0,6.1,-245)
  const square=[[[[20,-300],[40,-300],[40,-280],[20,-280]]]]
  const tile={i:0,k:-2,key:'0_-2',x:0,z:-384,plants:[[7,4,-250,12,'linden',3]],props:[],buildings:[{id:'a',year:1908,seed:1,base:4,top:22,floors:5,rings:square}]}
  const ground={meta:{bounds:[-1e5,-1e5,1e5,1e5],sea:0},tiles:new Map([[tile.key,tile]]),surface:()=>({y:4.3,kind:'grass'})}
  const thing=(name:string)=>{const root=new Group(),mesh=new Mesh(new BoxGeometry(),new MeshLambertMaterial());mesh.name=name;root.add(mesh);return root}
  const layers={buildings:thing('house'),landmarks:thing('church'),objects:thing('lamp'),bridges:thing('Line 4 bridges'),trees:new Group()}
  const loose=[thing('Windows'),thing('signal lamps')]
  const lens={bird:null as object|null,cut:false,clearance:{crossed:()=>0},eye:camera,frame:noop}
  const behind=()=>false,life={blur:undefined as unknown},u={cloudPhase:uniform(12.5)}
  const stage={camera,lens,scene:new Scene(),sky:{u},routes:{'4-0':route},life,level:levels[levels.length-1],ctx:{season:'winter',weather:'snow',time:33,hour:9},
    homes:()=>loose.slice(0,1),kerbside:()=>loose.slice(1),track:{wireLayer:thing('wire'),stops:thing('shelter')},table:{at:()=>[]},screen:{state:{on:true}},
    city:{ground,layers,changingStreets:false,flora:{makeTile:()=>new Group()}},hold:{busy:false},
    display:{domElement:new Canvas(),behind:behind as unknown,rebind:noop,missed:0,getDrawingBufferSize:(size:Vector2)=>size.set(1280,720)},sound:{suspend:noop,resume:noop,context:noop}}
  const settings={touch:false,fov:62,season:'winter',weather:'snow',volume:0,muted:true,reduced:false}
  const player={game,settings,stage,input:{clear:noop,draw:noop},pages:{hide:noop},hud:{refresh:noop},hidden:false,loading:false,playing:true,stale:false,last:0,save:noop,open:noop}
  return {game,lens,stage,behind,loose,player:player as unknown as YearPlayer}
}

test('windows go with their house and signals with their street, though they are in no layer of the city',async()=>{
  const usual=levels.indexOf(initialLevel)
  startGraphics(levels.length-1)
  const {loose,stage,player}=journey(),film=AgesFilm.at(player,undefined,true),fate=(root:Group)=>root.children[0].userData.fate as number|undefined
  assert.ok(film)
  assert.equal(fate(loose[0]),0)
  assert.ok(fate(loose[1])!>1900)
  assert.equal(stage.city.layers.landmarks.children[0].userData.built,1912,'a tower far away has a year too')
  await film.action('escape')
  assert.equal(fate(loose[0]),undefined)
  assert.equal(stage.city.layers.landmarks.children[0].userData.built,undefined)
  startGraphics(Math.max(0,usual))
})
test('the years, whole or cut short, leave the journey and the street as they were',async()=>{
  for(const [step,until] of [[1/15,99],[1/60,99],[1/30,14]] as const){
    const {game,lens,stage,behind,player}=journey(),before=structuredClone({traffic:game.traffic,train:game.train,clock:game.clock})
    const film=AgesFilm.at(player,undefined,true)
    assert.ok(film)
    assert.equal(stage.display.behind,undefined,'what a house of today hides is drawn, as the house may go')
    let n=0,lowest=TODAY,last=0,seen=0
    while(lens.bird&&n++<5000){
      if(film.t>until)await film.action('escape')
      if(!lens.bird)break
      film.update(lens as never,step)
      film.hours.drawn?.()
      lowest=Math.min(lowest,film.year)
      const {s}=film.hours.shown.train
      assert.ok(n<2||s>=last,'the tram never goes back')
      last=s
      seen=Math.max(seen,film.t)
      if(film.t>16&&film.t<18)assert.ok(stage.city.layers.trees.children.length>0,'a wood stands in the landscape')
    }
    assert.ok(seen>Math.min(until,FILM),`${seen} s seen`)
    if(until>FILM)assert.ok(lowest<FIRST+.01)
    assert.ok(last>before.train.s+80,'the tram goes on its way')
    assert.deepEqual({traffic:game.traffic,train:game.train,clock:game.clock},before)
    assert.equal(now.value,TODAY)
    assert.equal(stage.sky.u.cloudPhase.value,12.5)
    assert.equal(stage.scene.children.length,0,'no dust and no scaffold')
    assert.equal(stage.city.layers.trees.children.length,0,'no wood')
    assert.equal(stage.display.behind,behind)
    assert.equal(stage.screen.state.on,true)
    assert.equal(stage.life.blur,undefined)
    for(const root of [...Object.values(stage.city.layers),stage.track.wireLayer,stage.track.stops])root.traverse(o=>assert.equal('fate' in o.userData,false,o.name))
  }
})

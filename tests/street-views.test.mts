import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,PerspectiveCamera,RenderTarget,Scene,Vector2,Vector3} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {createSurroundings,worth} from '../web/render/rainlight/views.js'
import {sunbeam} from '../web/render/rainlight/met.js'
import {createSky} from '../web/render/weather.js'
import type {SeasonOfDay} from '../web/core/season.js'

/** How many pictures old each of the six views is at most before it is drawn anew. A view takes two pictures. */
function oldest(forward:Vector3,wet:boolean){
  const views=[1,-1].flatMap(way=>[0,1,2].map(axis=>({axis,aim:new Vector3().setComponent(axis,way),age:0,most:0})))
  for(let turn=0;turn<600;turn++){
    for(const view of views)view.age+=2
    const next=views.reduce((best,one)=>worth(one,forward,wet)>worth(best,forward,wet)?one:best)
    if(turn>60)next.most=Math.max(next.most,next.age)
    next.age=0
  }
  return (aim:Vector3)=>views.find(view=>view.aim.equals(aim))!.most
}

test('on a wet street the view ahead is a few pictures old at most, or the lamps of a tram jump along the ground',()=>{
  for(const turn of [0,.2,.5,Math.PI/4]){
    const forward=new Vector3(Math.cos(turn),-.05,Math.sin(turn)),age=oldest(forward,true)
    assert.ok(age(new Vector3(1,0,0))<=8,`${age(new Vector3(1,0,0))} pictures at ${turn}`)
    // No pane shows a street that stands still.
    for(const aim of [new Vector3(-1,0,0),new Vector3(0,0,1),new Vector3(0,0,-1)])assert.ok(age(aim)<=24,`${age(aim)} pictures aside`)
  }
})

test('on a dry street what is behind the eye comes first, as panes show that',()=>{
  const age=oldest(new Vector3(1,0,0),false)
  assert.ok(age(new Vector3(-1,0,0))<age(new Vector3(1,0,0)))
})

test('a view with holes keeps its old picture for a few turns, and nothing in it makes the game wait',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),asked:unknown[]=[]
  let target:RenderTarget|null=null,holes=0,sheets=0
  const display={api:'WebGPU',reversedDepthBuffer:false,autoClear:true,patient:false as boolean|'all',missed:0,shadowMap:{autoUpdate:true,needsUpdate:false},
    backend:{generateMipmaps(){}},rebind(){},initRenderTarget(){},getDrawingBufferSize:(size:Vector2)=>size.set(1920,1080),getRenderTarget:()=>target,setRenderTarget(next:RenderTarget|null){target=next},
    withLeast(_least:number,draw:()=>void){draw()},
    render(root:unknown){
      if(root===scene){asked.push(display.patient);display.missed+=holes}
      else if(target&&target.width>2048)sheets++
    }}
  const views=createSurroundings(display as unknown as Parameters<typeof createSurroundings>[0],scene,{showMirror:{value:0},sunBright:{value:1}},new DirectionalLight())
  /** How often the sheet of all views got something new in so many pictures, besides the streaks of light that each picture draws. */
  const ride=(pictures:number)=>{const before=sheets;for(let i=0;i<pictures;i++)views.update(camera,true,0,[],1/60);return sheets-before-pictures}
  ride(1)
  const usual=ride(48)
  assert.ok(usual>0)
  holes=1
  // Each of the six views has its turn every twelve pictures.
  const patient=ride(24)
  assert.equal(patient,0)
  assert.ok(ride(96)>0,'what never gets a shader does not stop a mirror for good')
  holes=0
  ride(60)
  assert.equal(ride(48),usual)
  assert.ok(asked.every(patient=>patient==='all'))
  assert.equal(display.patient,false)
})

// The walk took the sun from the sky, where it has a fifth of its strength. So golden houses stood pale and lilac in the side of a tram.
test('a wall that the walk of a mirror meets has the sun that lights the houses, at every hour, and none at night',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),eye={position:new Vector3(0,4,0)},ahead=new Vector3(0,0,-1)
  const display={api:'WebGPU',toneMappingExposure:0,reversedDepthBuffer:false,autoClear:true,patient:false,missed:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},backend:{generateMipmaps(){}},
    rebind(){},initRenderTarget(){},getDrawingBufferSize:(size:Vector2)=>size.set(1920,1080),getRenderTarget:()=>null,setRenderTarget(){},withLeast(_least:number,draw:()=>void){draw()},render(){},compute(){}}
  const sky=createSky(new Scene(),display as unknown as Parameters<typeof createSky>[1]),views=createSurroundings(display as unknown as Parameters<typeof createSurroundings>[0],scene,sky.u,sky.sun)
  const at=(season:SeasonOfDay,hour:number)=>{
    sky.update({season,hour,time:0,weather:'clear',wet:0},eye,ahead,{post:true,cover:0,adaptation:0})
    views.update(camera,true,0,[],1/60)
    return sunbeam.value
  }
  for(const [season,hour] of [['summer',4.9],['summer',13],['autumn',16.5],['winter',12]] as const){
    const {r,g,b}=at(season,hour),{color,intensity}=sky.sun
    assert.ok(intensity>1,`${season} ${hour}`)
    for(const [walk,lamp] of [[r,color.r],[g,color.g],[b,color.b]])assert.ok(Math.abs(walk-lamp*intensity/Math.PI)<1e-6,`${season} ${hour}`)
  }
  // At sunrise it is deep gold.
  const {r,b}=at('summer',4.9)
  assert.ok(r>3&&r>b*6)
  assert.equal(at('winter',23).r,0)
})

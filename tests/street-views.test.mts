import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,RenderTarget,Scene,Vector2,Vector3,Color} from 'three'
import {createSurroundings,worth} from '../web/render/rainlight/views.js'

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
  const views=createSurroundings(display as unknown as Parameters<typeof createSurroundings>[0],scene,{showMirror:{value:0},sunlight:{value:new Color()},sunBright:{value:1}})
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

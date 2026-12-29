import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Raycaster,Vector2,type Group,type Material,type Object3D,type Vector3} from 'three'
import {levels,startGraphics} from '../web/render/levels.js'

const pen:object=new Proxy({},{get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):key==='measureText'?()=>({width:10}):()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
// Models keep the level they are built with, so load them as a phone does.
startGraphics(levels.findIndex(level=>level.compact))
const {driverView,sights}=await import('../web/vehicles/desk/sight.js'),{Cab}=await import('../web/vehicles/desk/parts.js'),{enter}=await import('../web/vehicles/desk/driver.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{createTram:createPub}=await import('../web/vehicles/sparakoff/index.js')
const {runningTrain}=await import('../web/vehicles/commuter/service.js'),{createMetroTrain}=await import('../web/vehicles/m300/index.js')

interface Cabbed {sections:readonly {group:Object3D}[];driverEye:{position:Vector3;pitch?:number}}
const train=(stock:'sm2'|'sm4'|'sm5'|'sm7')=>()=>{
  const car=runningTrain({line:'I',destination:'Helsinki',number:7,detail:'high'},stock)
  car.inside(true)
  return car
}
const cars:Record<keyof typeof sights,()=>Cabbed&{group:Group}>={
  x54:createTram,x34:createX34,valmet:createValmet,sparakoff:createPub,sm2:train('sm2'),sm4:train('sm4'),sm5:train('sm5'),sm7:train('sm7'),
  M100:()=>createMetroTrain({stock:'M100'}),M200:()=>createMetroTrain({stock:'M200'}),M300:()=>createMetroTrain({stock:'M300'})
}
const inCab=/^(Cab interior|Driver display)$/
const clear=({material}:Mesh)=>(Array.isArray(material)?material:[material]).every((m:Material)=>m.transparent)

const built=new Map<string,ReturnType<typeof cars['x54']>>()
/** The driver's eye in a picture of this size, and all that can stand before it. */
function look(name:keyof typeof cars,w:number,h:number){
  const car=built.get(name)??cars[name](),{position,pitch=-.05}=car.driverEye,body=car.sections[0].group,solid:Object3D[]=[]
  const seen=driverView(w/h,66,sights[name]),eye=new PerspectiveCamera(seen.fov,w/h,.065,60)
  eye.setViewOffset(w,h,0,seen.shift*h,w,h)
  eye.position.copy(position)
  eye.position.y+=seen.lift
  eye.position.z+=seen.back
  eye.rotation.set(pitch-seen.tilt,0,0,'YXZ')
  built.set(name,car)
  body.add(eye)
  car.group.updateMatrixWorld(true)
  enter(car.group)
  body.traverseVisible(o=>{if(o instanceof Mesh&&!clear(o))solid.push(o)})
  return {eye,solid}
}

// The least share of the picture that shows the street: wide, on a phone held sideways, and on one held upright. All are at least those of version 3.8.0.
const street:Record<keyof typeof cars,readonly [wide:number,sideways:number,upright:number]>={
  x54:[.71,.6,.59],x34:[.64,.61,.67],valmet:[.5,.53,.57],sparakoff:[.45,.52,.42],sm2:[.31,.35,.3],sm4:[.38,.36,.7],sm5:[.4,.37,.73],sm7:[.42,.42,.71],
  M100:[.58,.49,.5],M200:[.5,.41,.33],M300:[.46,.35,.63]
}
test('no desk and no frame takes street away from the picture',()=>{
  for(const name of Object.keys(cars) as (keyof typeof cars)[])for(const [k,[w,h]] of ([[16,10],[20,9],[9,20]] as const).entries()){
    const {eye,solid}=look(name,w,h),ray=new Raycaster()
    let open=0
    for(let i=0;i<w;i++)for(let j=0;j<h;j++){
      ray.setFromCamera(new Vector2((i+.5)/w*2-1,(j+.5)/h*2-1),eye)
      if(!ray.intersectObjects(solid,false).length)open++
    }
    const share=open/(w*h)
    assert.ok(share>=street[name][k],`${name} ${w}:${h} shows ${share.toFixed(2)} of street, not ${street[name][k]}`)
  }
})

test('a phone held upright sees the street up to the edge of its picture from every cab',()=>{
  for(const name of Object.keys(cars) as (keyof typeof cars)[]){
    for(const [w,h] of [[390,844],[360,800],[390,700]]){
      const {eye,solid}=look(name,w,h),ray=new Raycaster()
      for(const x of [0,.5]){
        ray.setFromCamera(new Vector2(x,.99),eye)
        const [hit]=ray.intersectObjects(solid,false)
        assert.ok(!hit,`${name} ${w}×${h}: ${hit?.object.name} hangs into the picture at ${hit?.distance.toFixed(2)} m`)
      }
    }
  }
})

test('a phone draws the cab and its screens only for somebody inside the vehicle',()=>{
  for(const name of ['x54','x34','valmet','sparakoff','M200'] as const){
    const {group}=cars[name](),shown=()=>{let n=0;group.traverseVisible(o=>{if(inCab.test(o.name))n++});return n}
    assert.equal(shown(),0,`${name} from outside`)
    enter(group)
    assert.ok(shown()>0,`${name} from inside`)
    enter(null)
    assert.equal(shown(),0,`${name} from outside again`)
  }
})

test('a cab weighs no more on a phone than it has room for',()=>{
  for(const name of Object.keys(cars) as (keyof typeof cars)[]){
    const cab=built.get(name)??cars[name]()
    let triangles=0
    const extra:string[]=[]
    cab.group.traverse(o=>{
      if(!(o instanceof Cab)||triangles)return
      o.look(true)
      triangles=(o.geometry.index?.count??0)/3
      for(const {name} of o.children)if(!['Arms','Driver display'].includes(name))extra.push(name)
      for(const {loose} of o.loose.things)if(loose.slack!=='coffee')extra.push(loose.slack)
      o.look(false)
    })
    assert.ok(triangles>0&&triangles<=25000,`${name} has ${triangles} triangles`)
    assert.deepEqual(extra,[],`${name} draws or moves more than its desk, the arms and the coffee`)
  }
})

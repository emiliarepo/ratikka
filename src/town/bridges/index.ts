import {complete} from '../../core/works.js'
import type {RenderBridge} from './profile.js'
import type {Finish,DeckUniforms} from './finish.js'
import {barred,deckFinish,veiled,studyWeather,underDeck} from './finish.js'
import {dress,painted} from '../../render/dress.js'
import {holdsThin} from '../../render/slim.js'
import {initialLevel} from '../../render/levels.js'
import {frosts,rimed} from '../../render/rime.js'
import {seaworn} from '../../render/waterline.js'
import {Group,Mesh,MeshStandardMaterial,DoubleSide,Vector3,type Camera,type MeshStandardMaterialParameters} from 'three'
import {batch, texture, frame} from './mesh.js'
import {deck} from './deck.js'
import {supports} from './supports.js'
import {tower as diamond} from './tower.js'
import {pylon} from './profile.js'
import {floodlit} from './floodlight.js'

type Lighting={time?:number;night?:number;weather?:string}

/** From this many metres the fine work is thinner than about an eighth of a pixel, for an eye as wide as the driver's. It is three
 * quarters of a bridge, and the graphics chip of a phone stores every triangle in the view. */
const FINE=2000,WIDE=1/Math.tan(55*Math.PI/360)

export {section} from './profile.js'

export function createBridges(...args:Parameters<typeof bridgeSteps>){
  return complete(bridgeSteps(...args))
}

export function* bridgeSteps(bridges:readonly RenderBridge[],weather?:{u:DeckUniforms}|null) {
  const u=weather?.u??studyWeather()
  const group=new Group()
  group.name='Line 12 bridges'
  const material=(options?:MeshStandardMaterialParameters)=>new MeshStandardMaterial({
    vertexColors:true,side:DoubleSide,roughness:.82,...options
  })
  const glow=texture('glow')
  const paving=(kind:Exclude<Finish,'SECONDARY'>)=>deckFinish(material({lightMap:glow,lightMapIntensity:0}),kind,u)
  // The girders are warm from below, where the water is open. Stays are thin, and turn white all around. Trams shake most
  // of it off the railing, which would stripe the view from a seat in white otherwise.
  const frosted=(share:number)=>frosts()?dress(material(),{colorNode:seaworn(rimed(painted,share))}):undefined
  // Piers and abutments that stand in the sea carry the mark of its waves.
  const inSea=(own:MeshStandardMaterial)=>initialLevel.deep?dress(own,{colorNode:seaworn(painted)}):own
  const plain=frosted(.42)??material(),thin=frosted(.95)??plain,rail=frosted(.45)??plain
  const tower=material({emissive:0xffd9ae,emissiveIntensity:0}),cable=bridges.find(b=>b.kind==='cable')
  if(cable){
    const at=frame(cable,pylon(cable)),[x,y,z]=at(0),[u,v,w]=at(0,0,1)
    floodlit(tower,y,[u-x,v-y,w-z])
  }
  const materials={
    plain, fine:rail, stay:thin, hull:underDeck(material(),u), grain:paving('GRAIN'), pitka:paving('PITKA'),
    pave:paving('PAVERS'),stone:inSea(material({map:texture('stone')})),
    ...holdsThin()&&{veil:veiled(material({transparent:true,depthWrite:false,forceSinglePass:true,roughness:.49}))},
    fins:holdsThin()?barred(material({alphaToCoverage:true,roughness:.49}),texture('fins')):material({map:texture('fins'),alphaTest:.32,alphaToCoverage:true,roughness:.49}),
    tower,
    pier:inSea(material({emissive:0xffe6c1,emissiveIntensity:0})),
    beacon:material({emissive:0xff1404}),
    lamp:material({emissive:0xffe6c6,emissiveIntensity:0}),
    strip:material({emissive:0xffd9a8,emissiveMap:texture('strip'),emissiveIntensity:0})
  }
  for(const b of bridges){
    const finish=b.kind==='granite'?{...materials,grain:materials.pitka}:materials
    const m=batch(b.name,group,finish)
    deck(b,m)
    supports(b,m)
    if(b.kind==='cable')diamond(b,m)
    m.finish()
    yield
  }
  const fine=group.children.filter((o):o is Mesh=>o instanceof Mesh&&o.name.endsWith(' / fine')),eye=new Vector3()
  // The cables stay as long as the fine work around them, whose box reaches farther.
  const stays=new Map(fine.map(mesh=>[mesh,['stay','cables'].map(part=>group.getObjectByName(mesh.name.replace(/fine$/,part)))]))
  function update({time=0,night=0,weather:sky}:Lighting={},camera?:Camera){
    if(camera){
      eye.setFromMatrixPosition(camera.matrixWorld)
      const reach=FINE*camera.projectionMatrix.elements[5]/WIDE
      // A bridge stands where it was built.
      for(const mesh of fine){
        mesh.visible=mesh.geometry.boundingBox!.distanceToPoint(eye)<reach
        for(const stay of stays.get(mesh)??[])if(stay)stay.visible=mesh.visible
      }
    }
    if(!weather){u.t.value=time;u.rain.value=u.falling.value=sky==='rain'?1:0}
    materials.pitka.lightMapIntensity=materials.grain.lightMapIntensity=materials.pave.lightMapIntensity=night*4.3*(1-.55*u.snow.value)
    materials.pier.emissiveIntensity=night*.14
    materials.lamp.emissiveIntensity=night*5.2
    materials.strip.emissiveIntensity=night*3.6
    materials.tower.emissiveIntensity=night*1.3
    materials.beacon.emissiveIntensity=.2+night*(Math.cos(time*Math.PI)> .78?3:.2)
  }
  function dispose(){
    group.removeFromParent()
    for(const child of group.children){
      if(child instanceof Mesh){
        const mesh:Mesh=child
        mesh.geometry.dispose()
      }
    }
    group.clear()
    glow.dispose()
    if(!weather)u.grains.value.dispose()
    for(const mat of Object.values(materials)){mat.map?.dispose();mat.emissiveMap?.dispose();mat.dispose()}
  }
  return {group,update,dispose}
}
export {fitBridges} from './fit.js'

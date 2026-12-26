import type {Level} from '../levels.js'
import {wetness} from '../wetness.js'
import {floorBelow,reflectFloor,drawReflection} from './reflection.js'
import {copyEye} from '../depth.js'
import * as T from 'three'
import type {Display} from '../gpu/display.js'
import {mirrorNormal,pane as paneProbe,street as streetProbe,tones,type Probe} from './shaders.js'
import type {Sky,Season,Weather} from '../weather.js'

type Point={x:number; z:number}
type Model={group:T.Object3D}
type TileRow={tile:Point; field:T.Object3D; house?:T.Object3D|null; trees:readonly T.Object3D[]; props?:T.Object3D|null}
type City={
  active:ReadonlyMap<string,TileRow>
  layers:Record<'terrain'|'buildings'|'trees'|'objects'|'landmarks'|'bridges',T.Object3D>
  terminus?:Model|null; square:readonly Model[]; university:Model; ring:Model; halli?:Model|null; zoo?:Model|null
  ground:{surface(x:number,z:number):{y:number}}
}
type Section={group:T.Object3D; length:number}
type Car=Model & {sections:readonly Section[]}
type Fleet={player:Car; visible:readonly {train:Car}[]}
type Frame={weather:Weather; season:Season; hour:number}
type CarData={body:T.Object3D[]; glass:boolean}

function material(object:T.Object3D){
  return 'material' in object&&object.material instanceof T.Material?object.material:undefined
}

export function createRainlight(display:Display,scene:T.Scene,camera:T.PerspectiveCamera,city:City,sky:Sky,fleet:Fleet){
  const eyes=(probe:Probe)=>({probe,eye:new T.PerspectiveCamera(),last:-100})
  const street=eyes(streetProbe),pane=eyes(paneProbe),cars=new WeakMap<Car,CarData>()
  for(const {probe} of [street,pane]){
    probe.viewer.value=camera.position
    probe.live.value=0
  }

  // Borrow only the nearby draw list. Do not reparent objects, change visibility
  // or render the terrain, water or glass back into their own texture. With the sun
  // and the fill of the city itself, its materials keep the shaders they have.
  const pass=new T.Scene()
  pass.name='Rainlight'
  pass.matrixWorldAutoUpdate=false
  const {sun,fill}=sky
  const direction=new T.Vector3(),aim=new T.Vector3(),local=new T.Vector3()
  const lastRotation=new T.Quaternion(),inverse=new T.Quaternion(),lastSide=new T.Vector3(),streetEye=new T.Vector3()
  const paneRotation=new T.Quaternion(),paneEye=new T.Vector3(),forward=new T.Vector3()
  let lastWeather:Weather|undefined,lastHour=NaN,lastQuality:Level['rainlight']|undefined
  let tick=0
  function draw(source:typeof street,w:number,body?:readonly T.Object3D[]|null){
    const {probe:{target,clip},eye}=source,h=w*9/16
    if(target.width!==w||target.height!==h){
      target.setSize(w,h)
      // Steady ground would go on reading the old one.
      display.rebind()
    }
    display.adopt(eye)
    eye.updateMatrixWorld()
    clip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    pass.fog=scene.fog
    pass.fogNode=scene.fogNode
    const list=pass.children
    list.push(sun,fill,sky.sky)
    const p=eye.position
    const isStreet=source===street
    const compact=lastQuality===0
    const houseRange=compact?75**2:isStreet?(w>1000?260:145)**2:180**2
    const treeRange=compact?32**2:isStreet?(w>1000?120:50)**2:65**2
    for(const {tile,field,house,trees,props} of city.active.values()){
      const d=Math.max(0,Math.abs(tile.x+96-p.x)-96)**2+Math.max(0,Math.abs(tile.z+96-p.z)-96)**2
      if(!isStreet&&d<(compact?32:80)**2&&field&&city.layers.terrain.visible)list.push(field)
      if(d<houseRange&&house&&city.layers.buildings.visible)list.push(house)
      if(d<treeRange&&city.layers.trees.visible)list.push(...trees)
      if(!isStreet&&!compact&&d<46**2&&props&&city.layers.objects.visible)list.push(props)
    }
    if(city.layers.landmarks.visible)for(const obj of [
      city.terminus?.group,...city.square.map(model=>model.group),city.university.group,city.ring.group,city.halli?.group,city.zoo?.group
    ]){
      if(!obj||!obj.visible)continue
      list.push(obj)
    }
    if(body)list.push(...body)
    // Nobody misses a shape in a blurred picture for a moment. Its shader would stop the whole game for that long.
    const {patient}=display
    display.patient='all'
    try{drawReflection(display,pass,eye,target)}finally{display.patient=patient}
    source.last=tick
  }

  function carData(car:Car):CarData{
    const existing=cars.get(car)
    if(existing)return existing
    const body:T.Object3D[]=[]
    let glass=false
    car.group.traverse(o=>{
      if(o.name==='glass'){
        if(material(o)?.transparent)glass=true
      }
      if(o.name==='paint'||o.name==='head'||o.name==='tail')body.push(o)
    })
    const result={body,glass}
    cars.set(car,result)
    return result
  }

  function update(ctx:Frame,quality:Level['rainlight']=1,defer=false){
    tick++
    for(const [name,tone] of Object.entries(tones))(tone.value as T.Color).copy(sky.u[name as keyof typeof tones].value as T.Color)
    const p=camera.position
    const selection:{candidate:{nearest:Car; section:T.Object3D}|null}={candidate:null}
    let distance=75**2,inside=false
    function consider(car:Car){
      if(!car.group.visible||!carData(car).glass)return
      for(const {group,length} of car.sections){
        // From a station below, no window shows the street.
        if(group.position.y-p.y>8)continue
        local.copy(p).sub(group.position).applyQuaternion(inverse.copy(group.quaternion).invert())
        const d=local.lengthSq()
        if(d<distance){
          distance=d
          selection.candidate={nearest:car,section:group}
        }
        if(Math.abs(local.x)<1.25&&Math.abs(local.z)<length*.5&&local.y>0&&local.y<3)inside=true
      }
    }
    consider(fleet.player)
    for(const {train} of fleet.visible)consider(train)
    const nearest=selection.candidate?.nearest
    const live=quality!==false,compact=quality===0
    const wet=live&&wetness(ctx)>.01&&ctx.season!=='winter'
    const high=live&&quality>=2,ultra=quality===3
    const cut=ctx.weather!==lastWeather||Math.abs(ctx.hour-lastHour)>.08||quality!==lastQuality
    lastWeather=ctx.weather;lastHour=ctx.hour;lastQuality=quality
    if(!wet)street.last=-100
    street.probe.live.value=0
    let drewStreet=false
    if(wet){
      const floor=floorBelow(city.ground,p)
      // Below the ground nobody sees the street, and drawing it would compile its shaders again.
      const strength=p.y<floor-3?0:1-T.MathUtils.smoothstep(p.y-floor,13,35)
      street.probe.live.value=strength
      const eye=street.eye
      const streetMoved=streetEye.distanceToSquared(p)>.0025||Math.abs(camera.quaternion.dot(lastRotation))<.99998
      const streetStride=streetMoved?(ultra?1:high?3:compact?7:4):compact?20:10
      const overdue=cut||tick-street.last>=streetStride+2
      if(strength>0&&(overdue||(!defer&&(tick-street.last>=streetStride||
          Math.hypot(p.x-eye.position.x,p.z-eye.position.z)>3.5||
          Math.abs(camera.quaternion.dot(lastRotation))<.995)))){
        streetEye.copy(p)
        lastRotation.copy(camera.quaternion)
        reflectFloor(camera,eye,floor)
        draw(street,ultra?1280:high?384:compact?192:288,nearest&&!inside?carData(nearest).body:null)
        drewStreet=true
      }
    }
    const exterior=live&&!inside&&(!compact||distance<32**2)&&selection.candidate
    pane.probe.live.value=exterior?1:0
    if(!exterior){pane.last=-100;return}
    // Never stack both planar reflection passes onto the same frame.
    if(drewStreet&&!cut)return
    const {section}=exterior
    const eye=pane.eye
    direction.set(1,0,0).applyQuaternion(section.quaternion)
    local.copy(p).sub(section.position)
    const side=local.dot(direction)
    // Hysteresis near the tram centerline prevents the mirror normal from
    // flipping 180 degrees back and forth as the car curves in chase views.
    if(Math.abs(side)<.35&&lastSide.lengthSq()>.5){
      if(direction.dot(lastSide)<0)direction.negate()
    }else if(side<0)direction.negate()
    // Reflect the observer at the nearest section instead of fixing an
    // environment camera to the middle of the tram. The image stays attached
    // to the street as the observer walks alongside a stopped vehicle.
    const paneMoved=paneEye.distanceToSquared(p)>.0025||Math.abs(camera.quaternion.dot(paneRotation))<.99998||
      direction.dot(lastSide)<.9999
    const paneStride=paneMoved?(ultra?1:high?2:compact?5:3):compact?20:10
    const paneOverdue=cut||tick-pane.last>=paneStride+2
    if(paneOverdue||(!defer&&(tick-pane.last>=paneStride||paneEye.distanceToSquared(p)>3.2||
       Math.abs(camera.quaternion.dot(paneRotation))<.995||
       direction.dot(lastSide)<.992))){
      lastSide.copy(direction)
      paneEye.copy(p)
      paneRotation.copy(camera.quaternion)
      mirrorNormal.value.copy(direction)
      copyEye(eye,camera)
      eye.position.addScaledVector(direction,-2*(Math.abs(side)-1.17))
      camera.getWorldDirection(forward).reflect(direction)
      eye.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(direction)
      eye.lookAt(aim.copy(eye.position).add(forward))
      eye.far=255
      eye.updateProjectionMatrix()
      const m=eye.projectionMatrix.elements
      m[0]*=.82;m[5]*=.82;m[8]*=-1
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      draw(pane,high?480:compact?192:320)
    }
  }
  /** Draw both pictures anew in the next frame. */
  function again(){street.last=pane.last=-100}
  function dispose(){
    street.probe.target.dispose()
    pane.probe.target.dispose()
  }
  return {update,again,dispose}
}

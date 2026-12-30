import type {Level} from '../levels.js'
import {cleared} from '../winter-day.js'
import {wetness} from '../wetness.js'
import {floorBelow,reflectFloor,drawReflection,spread,type PolishedHall} from './reflection.js'
import {copyEye} from '../depth.js'
import * as T from 'three'
import type {Display} from '../gpu/display.js'
import {streetSun,windowSun,shopPlane,mirrorNormal,skyIn,wideEye,hall as hallProbe,pane as paneProbe,street as streetProbe,tones,type Probe} from './shaders.js'
import {WINDOW} from '../gpu/lamplight.js'
import type {ShopLight} from '../optics/lamps.js'
import {tiltNear,type Sky,type Season,type Weather} from '../weather.js'

type Point={x:number; z:number}
type Model={group:T.Object3D}
type TileRow={tile:Point; field:T.Object3D; house?:T.Object3D|null; trees:readonly T.Object3D[]; props?:T.Object3D|null}
type City={
  active:ReadonlyMap<string,TileRow>
  layers:Record<'terrain'|'buildings'|'trees'|'objects'|'landmarks'|'bridges',T.Object3D>
  rata?:{readonly polishedHall?:PolishedHall|null}|null
  terminus?:(Model & {travellers?:T.Object3D})|null; square:readonly Model[]; university:Model; ring:Model; halli?:Model|null; zoo?:Model|null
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
  const eyes=(probe:Probe)=>({probe,eye:new T.PerspectiveCamera(),last:-100,seen:new WeakMap<T.Object3D,T.Material>()})
  const street=eyes(streetProbe),pane=eyes(paneProbe),hall=eyes(hallProbe),cars=new WeakMap<Car,CarData>()
  for(const {probe} of [street,pane,hall]){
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
  const wall=new T.Plane(),clipWall=new T.Plane(),glass=new T.Plane()
  // The mapped window lights are 5 cm in front of the glass. Use the
  // nearest shop ahead only while no vehicle needs the pane picture.
  function shopAhead(){
    if(!city.layers.objects.visible)return false
    const p=camera.position
    camera.getWorldDirection(forward)
    let best=Infinity
    for(const {props,tile} of city.active.values()){
      if(!props?.visible||Math.abs(tile.x+96-p.x)>110||Math.abs(tile.z+96-p.z)>110)continue
      const shops:readonly ShopLight[]|undefined=props.userData.shops
      if(!shops)continue
      for(const [[x,y,z,,,,,,angle]] of shops){
        const dx=x-p.x,dz=z-p.z,d=dx*dx+dz*dz
        if(angle===undefined||d>14**2||Math.abs(p.y-y)>3.5)continue
        const ahead=dx*forward.x+dz*forward.z
        if(ahead<=0||ahead*ahead<.42*d)continue
        const nx=Math.sin(angle-WINDOW),nz=Math.cos(angle-WINDOW)
        if(nx*dx+nz*dz>-.15||nx*forward.x+nz*forward.z>-.12)continue
        const score=d+3*(d-ahead*ahead)
        if(score>=best)continue
        best=score
        wall.normal.set(nx,0,nz)
        wall.constant=.05-nx*x-nz*z
      }
    }
    return best<Infinity
  }
  function fillStreets(source:typeof street){
    const list=pass.children,{eye}=source
    const p=eye.position
    const isStreet=source===street
    const compact=lastQuality===0
    const houseRange=compact?36**2:isStreet?145**2:180**2
    const treeRange=compact?0:isStreet?50**2:65**2
    for(const {tile,field,house,trees,props} of city.active.values()){
      const d=Math.max(0,Math.abs(tile.x+96-p.x)-96)**2+Math.max(0,Math.abs(tile.z+96-p.z)-96)**2
      if(!isStreet&&d<(compact?32:80)**2&&field&&city.layers.terrain.visible)list.push(field)
      if(d<houseRange&&house&&city.layers.buildings.visible)list.push(house)
      if(d<treeRange&&city.layers.trees.visible)list.push(...trees)
      if(!isStreet&&!compact&&d<46**2&&props?.visible&&city.layers.objects.visible){
        // The shop group samples this very picture, even on a tram pass.
        if(!props.userData.shops)list.push(props)
        else for(const child of props.children)if(!child.userData.shops)list.push(child)
      }
    }
    if(city.layers.landmarks.visible)for(const obj of [
      city.terminus?.group,...city.square.map(model=>model.group),city.university.group,city.ring.group,city.halli?.group,city.zoo?.group
    ]){
      if(!obj||!obj.visible)continue
      list.push(obj)
    }
  }
  function draw(source:typeof street,w:number,body?:readonly T.Object3D[]|null,pedestrians?:readonly T.Object3D[]){
    const {probe:{target,clip},eye}=source
    const h=source===hall?Math.round(w/Math.max(1,camera.aspect)):w*9/16
    if(source===hall&&camera.aspect<1)w=Math.round(h*camera.aspect)
    if(target.width!==w||target.height!==h){
      target.setSize(w,h)
      // Steady ground would go on reading the old one.
      display.rebind()
    }
    display.adopt(eye)
    eye.updateMatrixWorld()
    if(source===pane&&shopPlane.value.w===1){
      clipWall.copy(wall)
      clipWall.constant-=.15
      tiltNear(eye,clipWall.applyMatrix4(eye.matrixWorldInverse))
    }
    clip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    pass.fog=scene.fog
    pass.fogNode=scene.fogNode
    // The same light from the sky, or every wall and window needs a second shader for its own mirror.
    pass.environmentNode=scene.environmentNode
    const list=pass.children
    list.push(sun,fill,sky.sky)
    if(source===hall){
      const people=city.terminus?.travellers
      if(people?.visible)list.push(people)
      if(pedestrians)list.push(...pedestrians)
    }else fillStreets(source)
    if(body)list.push(...body)
    // Nobody misses a shape in a blurred picture for a moment. Its shader would stop the whole game for that long.
    const {patient,behind,aside}=display
    display.patient='all'
    if(aside&&source===pane){
      // On a phone the panes leave out what the houses across the street hide from them.
      aside.begin(eye,false,false,glass)
      display.behind=aside
    }
    try{spread(display,eye,source.seen,()=>{drawReflection(display,pass,eye,target)})}finally{Object.assign(display,{patient,behind})}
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

  const noShadow=streetSun.map.value
  function update(ctx:Frame,quality:Level['rainlight']=1,defer=false,pedestrians?:readonly T.Object3D[]){
    tick++
    windowSun.value=sky.u.sunBright.value*(1-sky.u.mist.value)
    const {shadow}=sky.sun,depth=shadow.map?.depthTexture
    // A cab is drawn before the shadows of its picture, so it must leave a map alone that this picture will make anew.
    const known=display.shadowMap.enabled&&shadow.intensity>0&&shadow.map?.width===shadow.mapSize.x&&depth?.compareFunction!=null
    const map=known?depth:noShadow
    if(map!==streetSun.map.value)streetSun.edition.value++
    streetSun.map.value=map
    streetSun.clip.value=shadow.matrix
    streetSun.known.value=Number(known)
    for(const [name,tone] of Object.entries(tones))(tone.value as T.Color).copy(sky.u[name as keyof typeof tones].value as T.Color)
    const {r:red,g:green,b:blue}=sky.u.vault.value,{value:low}=tones.horizon
    wideEye.value=sky.u.lid.value*(1-sky.u.snow.value)
    skyIn.value.setRGB(low.r+.75*red,low.g+.75*green,low.b+.75*blue)
    // The filter sits before the lens. What a window mirrors never went through it.
    const {r,g,b}=sky.u.held.value
    for(const {value} of [tones.skyMid,tones.skyTop])value.setRGB(value.r/r,value.g/g,value.b/b)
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
    const wet=live&&wetness(ctx)>.01&&(cleared||ctx.season!=='winter')
    const high=live&&quality>=2,ultra=quality===3
    const cut=ctx.weather!==lastWeather||Math.abs(ctx.hour-lastHour)>.08||quality!==lastQuality
    lastWeather=ctx.weather;lastHour=ctx.hour;lastQuality=quality
    if(!wet)street.last=-100
    // A polished floor uses its own room and the people crossing it.
    // The floor itself must never render back into its reflection.
    const room=high&&city.rata?.polishedHall
    hall.probe.live.value=room?1:0
    if(room){
      street.probe.live.value=pane.probe.live.value=0
      reflectFloor(camera,hall.eye,room.floor)
      draw(hall,ultra?960:640,room.objects,pedestrians)
      street.last=pane.last=-100
      return
    }
    const floor=wet?floorBelow(city.ground,p):0
    // Below the ground nobody sees the street, and drawing it would compile its shaders again.
    const strength=!wet||p.y<floor-3?0:1-T.MathUtils.smoothstep(p.y-floor,13,35)
    street.probe.live.value=strength
    // Ultra traces the street, and needs none of these pictures.
    if(ultra){
      pane.probe.live.value=0
      street.last=pane.last=-100
      return
    }
    const exterior=live&&!inside&&(!compact||distance<32**2)&&selection.candidate
    const shop=live&&!exterior&&!inside&&shopAhead()
    let drewStreet=false
    if(wet){
      const eye=street.eye
      const streetMoved=streetEye.distanceToSquared(p)>.0025||Math.abs(camera.quaternion.dot(lastRotation))<.99998
      const streetStride=streetMoved?(high?3:compact?7:4):compact?20:10
      const overdue=cut||tick-street.last>=streetStride+2
      // Leave the next frame for older glass.
      const paneTurn=!cut&&(exterior||shop)&&street.last===tick-1&&pane.last<street.last
      if(strength>0&&!paneTurn&&(overdue||(!defer&&(tick-street.last>=streetStride||
          Math.hypot(p.x-eye.position.x,p.z-eye.position.z)>3.5||
          Math.abs(camera.quaternion.dot(lastRotation))<.995)))){
        streetEye.copy(p)
        lastRotation.copy(camera.quaternion)
        reflectFloor(camera,eye,floor)
        draw(street,high?384:compact?192:288,nearest&&!inside?carData(nearest).body:null)
        drewStreet=true
      }
    }
    pane.probe.live.value=exterior||shop?1:0
    if(!exterior&&!shop){pane.last=-100;return}
    // Never stack both planar reflection passes onto the same frame.
    if(drewStreet&&!cut)return
    const eye=pane.eye
    let gap:number
    if(exterior){
      const {section}=exterior
      direction.set(1,0,0).applyQuaternion(section.quaternion)
      local.copy(p).sub(section.position)
      const side=local.dot(direction)
      // Keep the side while the camera crosses the middle of a tram.
      if(Math.abs(side)<.35&&lastSide.lengthSq()>.5&&!shopPlane.value.w){
        if(direction.dot(lastSide)<0)direction.negate()
      }else if(side<0)direction.negate()
      gap=Math.abs(side)-1.17
      glass.normal.copy(direction)
      glass.constant=-1.17-direction.dot(section.position)
    }else{
      direction.copy(wall.normal)
      gap=wall.distanceToPoint(p)
      glass.copy(wall)
    }
    const switched=shop!==!!shopPlane.value.w||shop&&Math.abs(wall.constant-shopPlane.value.z)>.1
    // Reflect the observer at the nearest section instead of fixing an
    // environment camera to the middle of the tram. The image stays attached
    // to the street as the observer walks alongside a stopped vehicle.
    const paneMoved=paneEye.distanceToSquared(p)>.0025||Math.abs(camera.quaternion.dot(paneRotation))<.99998||
      direction.dot(lastSide)<.9999
    const paneStride=paneMoved?(high?2:compact?5:3):compact?20:10
    const paneOverdue=cut||switched||tick-pane.last>=paneStride+2
    if(paneOverdue||(!defer&&(tick-pane.last>=paneStride||paneEye.distanceToSquared(p)>3.2||
       Math.abs(camera.quaternion.dot(paneRotation))<.995||
       direction.dot(lastSide)<.992))){
      lastSide.copy(direction)
      paneEye.copy(p)
      paneRotation.copy(camera.quaternion)
      mirrorNormal.value.copy(direction)
      shopPlane.value.set(direction.x,direction.z,wall.constant,shop?1:0)
      copyEye(eye,camera)
      eye.position.addScaledVector(direction,-2*gap)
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
  function again(){lastQuality=undefined}
  function dispose(){
    street.probe.target.dispose()
    pane.probe.target.dispose()
    hall.probe.target.dispose()
  }
  return {update,again,dispose}
}

import * as T from 'three'
import {paving,glazing} from './shaders.js'
import type {Sky,Season,Weather} from '../view/weather.js'

type Point={x:number; z:number}
type Model={group:T.Object3D}
type MaterialField=T.Object3D & {material:T.Material}
type TileRow={tile:Point; field:MaterialField; house?:T.Object3D|null; trees:readonly T.Object3D[]; props?:T.Object3D|null}
type City={
  crossings?:{deckMaterial:T.Material}
  active:ReadonlyMap<string,TileRow>; changed:number
  layers:Record<'terrain'|'buildings'|'trees'|'objects'|'landmarks'|'bridges',T.Object3D>
  terminus?:Model|null; square:readonly Model[]; university:Model; ring:Model; halli?:Model|null; zoo?:Model|null
  ground:{surface(x:number,z:number):{y:number}}
}
type Section={group:T.Object3D; length:number}
type Car=Model & {sections:readonly Section[]}
type Fleet={player:Car; visible:readonly {train:Car}[]}
type Frame={weather:Weather; season:Season; hour:number}
type Shader=Parameters<T.Material['onBeforeCompile']>[0]
type CarData={body:T.Object3D[]; glass:T.Material|undefined}

function material(object:T.Object3D){
  return 'material' in object&&object.material instanceof T.Material?object.material:undefined
}

function probe(sky:Sky,camera:T.PerspectiveCamera,mirror?:T.Vector3){
  const target=new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const uniforms={
    rlViewer:{value:camera.position},rlImage:{value:target.texture},rlLive:{value:0},rlClip:{value:new T.Matrix4()},
    rlHorizon:sky.u.horizon,rlTop:sky.u.skyTop,skyMid:sky.u.skyMid,
    rlHigh:sky.u.high,rlNight:sky.u.night,...(mirror?{rlMirror:{value:mirror}}:{})
  }
  return {target,uniforms,eye:new T.PerspectiveCamera(),last:-100}
}

export function createRainlight(display:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,city:City,sky:Sky,fleet:Fleet){
  const glassNormal=new T.Vector3()
  const street=probe(sky,camera),pane=probe(sky,camera,glassNormal)
  const patches=new Map<T.Material,()=>void>(),cars=new WeakMap<Car,CarData>()
  function patch(mat:T.Material,source:ReturnType<typeof probe>,extend:(shader:Shader)=>void){
    if(patches.has(mat))return
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey,base=key.call(mat)
    function restore(){
      if(display.getContext().isContextLost())return
      mat.removeEventListener('dispose',restore)
      mat.onBeforeCompile=compile
      mat.customProgramCacheKey=key
      mat.needsUpdate=true
      patches.delete(mat)
    }
    mat.addEventListener('dispose',restore)
    patches.set(mat,restore)
    mat.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      Object.assign(shader.uniforms,source.uniforms)
      extend(shader)
    }
    mat.customProgramCacheKey=()=>base+'-rainlight-1'
    mat.needsUpdate=true
  }

  // Borrow only the nearby draw list. Do not reparent objects, change visibility
  // or render the terrain, water or glass back into their own texture.
  const pass=new T.Scene()
  pass.matrixWorldAutoUpdate=false
  const sun=new T.DirectionalLight(),fill=new T.HemisphereLight()
  const direction=new T.Vector3(),aim=new T.Vector3(),local=new T.Vector3()
  const lastRotation=new T.Quaternion(),inverse=new T.Quaternion(),lastSide=new T.Vector3(),streetEye=new T.Vector3()
  const paneRotation=new T.Quaternion(),paneEye=new T.Vector3(),forward=new T.Vector3()
  let lastWeather:Weather|undefined,lastHour=NaN,lastQuality:number|undefined
  let tick=0,changed=-1
  function draw(source:ReturnType<typeof probe>,w:number,h:number,body?:readonly T.Object3D[]|null){
    const {target,eye,uniforms}=source
    target.setSize(w,h)
    eye.updateMatrixWorld()
    uniforms.rlClip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    pass.fog=scene.fog
    sun.position.copy(sky.u.sunDir.value)
    sun.color.copy(sky.sun.color)
    sun.intensity=sky.sun.intensity
    fill.position.copy(sky.fill.position)
    fill.color.copy(sky.fill.color)
    fill.groundColor.copy(sky.fill.groundColor)
    fill.intensity=sky.fill.intensity
    sun.updateMatrixWorld()
    fill.updateMatrixWorld()
    const list=pass.children
    list.push(sun,fill,sky.sky)
    const p=eye.position
    const isStreet=source===street
    const houseRange=isStreet?145**2:180**2
    const treeRange=isStreet?50**2:65**2
    for(const {tile,field,house,trees,props} of city.active.values()){
      const d=Math.max(0,Math.abs(tile.x+96-p.x)-96)**2+Math.max(0,Math.abs(tile.z+96-p.z)-96)**2
      if(!isStreet&&d<80**2&&field&&city.layers.terrain.visible)list.push(field)
      if(d<houseRange&&house&&city.layers.buildings.visible)list.push(house)
      if(d<treeRange&&city.layers.trees.visible)list.push(...trees)
      if(!isStreet&&d<46**2&&props&&city.layers.objects.visible)list.push(props)
    }
    if(city.layers.landmarks.visible)for(const obj of [
      city.terminus?.group,...city.square.map(model=>model.group),city.university.group,city.ring.group,city.halli?.group,city.zoo?.group
    ]){
      if(!obj||!obj.visible)continue
      list.push(obj)
    }
    if(body)list.push(...body)
    const previous=display.getRenderTarget(),face=display.getActiveCubeFace(),mip=display.getActiveMipmapLevel()
    const shadow=display.shadowMap,auto=shadow.autoUpdate,needs=shadow.needsUpdate
    try{
      shadow.autoUpdate=shadow.needsUpdate=false
      display.setRenderTarget(target)
      display.render(pass,eye)
      source.last=tick
    }finally{
      list.length=0
      display.setRenderTarget(previous,face,mip)
      shadow.autoUpdate=auto
      shadow.needsUpdate=needs
    }
  }

  function carData(car:Car):CarData{
    const existing=cars.get(car)
    if(existing)return existing
    const body:T.Object3D[]=[]
    let glass:T.Material|undefined
    car.group.traverse(o=>{
      if(o.name==='glass'){
        const candidate=material(o)
        if(candidate?.transparent)glass=candidate
      }
      if(o.name==='paint'||o.name==='head'||o.name==='tail')body.push(o)
    })
    if(glass)patch(glass,pane,glazing)
    const result={body,glass}
    cars.set(car,result)
    return result
  }

  // Compile the actual terrain and car shader variants during loading too.
  function terrain(material:T.Material){
    patch(material,street,paving)
  }

  // The bridge decks use the same planar reflection and uniforms as paving.
  // The secondary slabs may all be outside the initial loading radius.
  if(city.crossings)terrain(city.crossings.deckMaterial)
  city.layers.bridges.traverse(o=>{
    const deck=material(o)
    if(deck?.userData.deckFinish)terrain(deck)
  })
  function prepare(){
    if(changed!==city.changed){
      changed=city.changed
      for(const row of city.active.values())terrain(row.field.material)
    }
    carData(fleet.player)
  }

  // The pane and road use a shadowless fill + sun pair. Precompile those
  // programs before the first exterior cut, without detaching live objects.
  function compile(programs:T.Group,samples:T.Group){
    pass.fog=scene.fog
    const list=pass.children
    list.push(sun,fill,sky.sky,city.layers.landmarks,programs,samples)
    for(const row of city.active.values()){
      for(const obj of [row.field,row.house,row.props,...row.trees])if(obj)list.push(obj)
    }
    list.push(...carData(fleet.player).body)
    try{
      display.compile(pass,camera)
    }finally{
      list.length=0
    }
  }

  function update(ctx:Frame,quality=1,enabled=true,defer=false){
    tick++
    prepare()
    const p=camera.position
    const selection:{candidate:{nearest:Car; section:T.Object3D}|null}={candidate:null}
    let distance=75**2,inside=false
    function consider(car:Car){
      if(!car.group.visible||!carData(car).glass)return
      for(const {group,length} of car.sections){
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
    const live=enabled&&quality>0
    const wet=live&&ctx.weather==='rain'&&ctx.season!=='winter'
    const high=quality===2
    const cut=ctx.weather!==lastWeather||Math.abs(ctx.hour-lastHour)>.08||quality!==lastQuality
    lastWeather=ctx.weather;lastHour=ctx.hour;lastQuality=quality
    if(!wet)street.last=-100
    street.uniforms.rlLive.value=0
    let drewStreet=false
    if(wet){
      const floor=city.ground.surface(p.x,p.z).y
      const strength=1-T.MathUtils.smoothstep(p.y-floor,13,35)
      street.uniforms.rlLive.value=strength
      const eye=street.eye
      const streetMoved=streetEye.distanceToSquared(p)>.0025||Math.abs(camera.quaternion.dot(lastRotation))<.99998
      const streetStride=streetMoved?(high?3:4):10
      const overdue=cut||tick-street.last>=streetStride+2
      if(strength>0&&(overdue||(!defer&&(tick-street.last>=streetStride||
          Math.hypot(p.x-eye.position.x,p.z-eye.position.z)>3.5||
          Math.abs(camera.quaternion.dot(lastRotation))<.995)))){
        streetEye.copy(p)
        lastRotation.copy(camera.quaternion)
        eye.copy(camera,false)
        eye.position.y=2*floor-p.y
        camera.getWorldDirection(direction)
        direction.y*=-1
        eye.up.set(0,1,0).applyQuaternion(camera.quaternion)
        eye.up.y*=-1
        eye.lookAt(aim.copy(eye.position).add(direction))
        // Reflection reverses handedness. Flip the asymmetric horizontal
        // frustum too, leaving some room for motion between refreshes.
        const m=eye.projectionMatrix.elements
        m[0]*=.89;m[5]*=.89;m[8]*=-1
        eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
        draw(street,high?384:288,high?216:162,nearest&&!inside?carData(nearest).body:null)
        drewStreet=true
      }
    }
    const exterior=live&&!inside&&selection.candidate
    pane.uniforms.rlLive.value=exterior?1:0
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
    const paneStride=paneMoved?(high?2:3):10
    const paneOverdue=cut||tick-pane.last>=paneStride+2
    if(paneOverdue||(!defer&&(tick-pane.last>=paneStride||paneEye.distanceToSquared(p)>3.2||
       Math.abs(camera.quaternion.dot(paneRotation))<.995||
       direction.dot(lastSide)<.992))){
      lastSide.copy(direction)
      paneEye.copy(p)
      paneRotation.copy(camera.quaternion)
      glassNormal.copy(direction)
      eye.copy(camera,false)
      eye.position.addScaledVector(direction,-2*(Math.abs(side)-1.17))
      camera.getWorldDirection(forward).reflect(direction)
      eye.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(direction)
      eye.lookAt(aim.copy(eye.position).add(forward))
      eye.far=255
      eye.updateProjectionMatrix()
      const m=eye.projectionMatrix.elements
      m[0]*=.82;m[5]*=.82;m[8]*=-1
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      draw(pane,high?480:320,high?270:180)
    }
  }
  function dispose(){
    for(const restore of patches.values())restore()
    street.target.dispose()
    pane.target.dispose()
  }
  return {prepare,terrain,compile,update,dispose}
}

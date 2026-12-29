import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {lightMap} from '../gpu/passes.js'
import type {Sky} from '../weather.js'

const STEP=48
/** Metres to each side of the middle, from the sun to the middle, and from the eye to the middle, and the pictures between two looks at a sun that moves. */
const STREET={half:460,reach:1500,ahead:190,age:20},CITY={half:1500,reach:2600,ahead:1150,age:2}
/** `ground` holds what covers each spot, `dim` to a row and `factor` to a metre. */
interface Tile {
  tile?:{x:number;z:number;ground:Uint8Array;dim:number;height?:number;factor:number}
  house?:T.Object3D & {userData:{skyline?:Float32Array;walls?:Uint8Array}}|null
}
export interface CasterCity {
  layers:{terrain?:T.Object3D,buildings?:T.Object3D,bridges?:T.Object3D,landmarks:{visible:boolean}|T.Object3D}
  active:ReadonlyMap<string,Tile>
  /** Linear colours of what `ground` names. */
  palette:readonly (readonly number[])[]
  changed?:number
}

/** Draws houses, bridges and landmarks into a map that only holds depth. The same kind of
 * material as Three's own sun map, so that all share their shaders. */
export function createCasters(display:Display,city:CasterCity|undefined){
  const casters=new T.Scene(),flat=new NodeMaterial(),houses=new Set<T.Object3D>()
  /** The maps that lack a shape whose shader is still being built, with the display's `progress` when they were drawn. */
  const lacking=new Map<T.RenderTarget,number>()
  Object.assign(flat,{name:'ShadowMaterial',colorNode:vec4(0,0,0,1),isShadowPassMaterial:true,blending:T.NoBlending,fog:false})
  casters.matrixWorldAutoUpdate=false
  casters.overrideMaterial=flat
  return {
    get changed(){return city?.changed??0},
    /** What stands in the city, for `draw`. */
    all:()=>city?[city.layers.buildings,city.layers.bridges,city.layers.landmarks]:[],
    /** Whether this map had all of its shapes when it was last drawn. */
    complete:(map:T.RenderTarget)=>!lacking.has(map),
    /** Whether this map lacks something that may be there now, so that it should be drawn again. */
    due(map:T.RenderTarget){
      const progress=lacking.get(map)
      if(progress===undefined)return false
      if(progress!==display.progress)return true
      // Even a paused game goes on drawing until the map is complete.
      display.missed++
      return false
    },
    /** Draws `shapes`, without a wait for new shaders. `whole` is for rain: what is in it counts even if it casts no shadow,
     * and so does every mesh with `userData.roof`. */
    draw(map:T.RenderTarget,eye:T.OrthographicCamera,shapes:readonly unknown[],whole?:readonly T.Object3D[]){
      if(!city)return
      const roots=shapes.filter(o=>o instanceof T.Object3D),within=(o:T.Object3D|null):boolean=>!!o&&(roots.includes(o)||within(o.parent))
      // Railway stations hang below the bridges, and once is enough.
      casters.children=roots.filter(o=>!within(o.parent))
      // Tiles past the near ring normally cast nothing.
      for(const {house} of city.active.values())if(house)houses.add(house)
      for(const room of whole??[])room.traverse(part=>houses.add(part))
      const target=display.getRenderTarget(),paint=display.getRenderObjectFunction(),{patient,casting,missed}=display
      const keep=(object:T.Object3D)=>object.castShadow||houses.has(object)||!!(whole&&object.userData.roof)
      display.setRenderObjectFunction((...drawing)=>{
        if(keep(drawing[0]))display.renderObject(...drawing)
      })
      display.setRenderTarget(map)
      Object.assign(display,{patient:true,casting:true})
      try{display.withKeep(keep,()=>display.render(casters,eye))}
      finally{
        Object.assign(display,{patient,casting})
        casters.children=[]
        houses.clear()
        display.setRenderObjectFunction(paint)
        display.setRenderTarget(target)
      }
      if(display.missed>missed)lacking.set(map,display.progress)
      else lacking.delete(map)
    },
    dispose(){flat.dispose()},
  }
}
export type Casters=ReturnType<typeof createCasters>

// The detailed sun map follows the eye and ends 76 m away. This one covers the
// streets beyond it with buildings, landmarks and bridges only, and is redrawn
// when the eye has moved a block. The last pass applies it from scene depth, so
// no city material gains a texture or another shader.
export function createDistantSun(display:Display,sky:Sky,city:CasterCity|undefined,casters:Casters){
  const light=new T.DirectionalLight(),{shadow}=light
  let span:typeof STREET|undefined
  function fit(next:typeof STREET){
    if(next===span)return
    span=next
    const {half,reach}=next
    Object.assign(shadow.camera,{near:1,far:reach*2,left:-half,right:half,bottom:-half,top:half})
    shadow.camera.updateProjectionMatrix()
    ready=false
  }
  shadow.mapSize.set(2048,2048)
  // The same kind of picture as Three's own sun map.
  const map=lightMap(display),depth=map.depthTexture
  map.texture.name='Distant sun'
  const forward=new T.Vector3(),centre=new T.Vector3(),wanted=new T.Vector3(),direction=new T.Vector3(),drawn=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3()
  const matrix=new T.Matrix4()
  let changed=-1,age=0,ready=false
  function draw(){
    display.adopt(shadow.camera)
    shadow.updateMatrices(light)
    map.setSize(shadow.mapSize.x,shadow.mapSize.y)
    casters.draw(map,shadow.camera,casters.all())
    matrix.copy(shadow.matrix)
    ready=true
  }
  /** `city` takes in everything that an eye high above sees, while the hours pass by. */
  function update(camera:T.Camera,enabled:boolean,size=2048,whole=false){
    const {half,reach,ahead,age:rest}=whole?CITY:STREET
    fit(whole?CITY:STREET)
    if(shadow.mapSize.x!==size){
      shadow.mapSize.set(size,size)
      ready=false
    }
    const strength=sky.u.sunBright.value*(1-sky.u.mist.value)
    if(!enabled||!city||!display.shadowMap.enabled||strength<.02){ready=false;return 0}
    age++
    camera.getWorldDirection(forward)
    forward.y=0
    wanted.copy(camera.position).addScaledVector(forward.normalize(),ahead)
    direction.copy(sky.u.sunDir.value)
    direction.y=Math.max(direction.y,.09)
    direction.normalize()
    const moved=wanted.distanceToSquared(centre)>STEP**2
    const turned=direction.dot(drawn)<(whole?.9999999:.99999)
    const built=city.changed!==changed&&age>90
    if(!ready||(moved||turned)&&age>=rest||built||casters.due(map)){
      centre.copy(wanted)
      drawn.copy(direction)
      changed=city.changed??0
      age=0
      // Whole texels in the light's own axes keep edges still between redraws.
      const texel=2*half/shadow.mapSize.x
      right.crossVectors(shadow.camera.up,direction).normalize()
      up.crossVectors(direction,right)
      const target=light.target.position.set(centre.x,0,centre.z)
      const x=target.dot(right),y=target.dot(up)
      target.addScaledVector(right,Math.round(x/texel)*texel-x).addScaledVector(up,Math.round(y/texel)*texel-y)
      light.position.copy(light.target.position).addScaledVector(direction,reach)
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
      draw()
    }
    return strength
  }
  function again(){ready=false}
  function release(){
    map.dispose()
    ready=false
  }
  function dispose(){
    map.dispose()
    depth.dispose()
    light.dispose()
  }
  return {update,again,release,dispose,matrix,depth}
}

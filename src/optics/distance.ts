import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {lightDepth} from '../gpu/passes.js'
import type {Sky} from '../view/weather.js'

const HALF=460,REACH=1500,STEP=48
interface Tile {house?:T.Object3D|null}
export interface CasterCity {
  layers:{buildings?:T.Object3D,bridges?:T.Object3D,landmarks:{visible:boolean}|T.Object3D}
  active:ReadonlyMap<string,Tile>
  changed?:number
}

// The detailed sun map follows the eye and ends 76 m away. This one covers the
// streets beyond it with buildings, landmarks and bridges only, and is redrawn
// when the eye has moved a block. The last pass applies it from scene depth, so
// no city material gains a texture or another shader.
export function createDistantSun(display:Display,sky:Sky,city:CasterCity|undefined){
  const light=new T.DirectionalLight(),{shadow}=light
  Object.assign(shadow.camera,{near:1,far:REACH*2,left:-HALF,right:HALF,bottom:-HALF,top:HALF})
  shadow.camera.updateProjectionMatrix()
  shadow.mapSize.set(2048,2048)
  const depth=lightDepth(display)
  // The same kind of picture and material as Three's own sun map, so that both share their shaders.
  const map=new T.RenderTarget(1,1,{format:T.RedFormat,depthTexture:depth})
  const casters=new T.Scene(),flat=new NodeMaterial()
  Object.assign(flat,{name:'ShadowMaterial',colorNode:vec4(0,0,0,1),isShadowPassMaterial:true,blending:T.NoBlending,fog:false})
  casters.matrixWorldAutoUpdate=false
  casters.overrideMaterial=flat
  const forward=new T.Vector3(),centre=new T.Vector3(),wanted=new T.Vector3(),direction=new T.Vector3(),drawn=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3()
  const matrix=new T.Matrix4(),houses=new Set<T.Object3D>()
  let changed=-1,age=0,ready=false
  function draw(){
    if(!city)return
    const {buildings,bridges,landmarks}=city.layers
    casters.children=[buildings,bridges,landmarks].filter(o=>o instanceof T.Object3D)
    // Tiles past the near ring normally cast nothing.
    for(const {house} of city.active.values())if(house)houses.add(house)
    const target=display.getRenderTarget(),paint=display.getRenderObjectFunction()
    display.adopt(shadow.camera)
    shadow.updateMatrices(light)
    map.setSize(shadow.mapSize.x,shadow.mapSize.y)
    display.setRenderObjectFunction((...drawing)=>{
      if(drawing[0].castShadow||houses.has(drawing[0]))display.renderObject(...drawing)
    })
    display.setRenderTarget(map)
    try{display.render(casters,shadow.camera)}
    finally{
      casters.children=[]
      houses.clear()
      display.setRenderObjectFunction(paint)
      display.setRenderTarget(target)
    }
    matrix.copy(shadow.matrix)
    ready=true
  }
  function update(camera:T.Camera,enabled:boolean,size=2048){
    if(shadow.mapSize.x!==size){
      shadow.mapSize.set(size,size)
      ready=false
    }
    const strength=sky.u.sunBright.value*(1-sky.u.mist.value)
    if(!enabled||!city||!display.shadowMap.enabled||strength<.02){ready=false;return 0}
    age++
    camera.getWorldDirection(forward)
    forward.y=0
    wanted.copy(camera.position).addScaledVector(forward.normalize(),190)
    direction.copy(sky.u.sunDir.value)
    direction.y=Math.max(direction.y,.09)
    direction.normalize()
    const moved=wanted.distanceToSquared(centre)>STEP**2
    const turned=direction.dot(drawn)<.99999
    const built=city.changed!==changed&&age>90
    if(!ready||(moved||turned)&&age>20||built){
      centre.copy(wanted)
      drawn.copy(direction)
      changed=city.changed??0
      age=0
      // Whole texels in the light's own axes keep edges still between redraws.
      const texel=2*HALF/shadow.mapSize.x
      right.crossVectors(shadow.camera.up,direction).normalize()
      up.crossVectors(direction,right)
      const target=light.target.position.set(centre.x,0,centre.z)
      const x=target.dot(right),y=target.dot(up)
      target.addScaledVector(right,Math.round(x/texel)*texel-x).addScaledVector(up,Math.round(y/texel)*texel-y)
      light.position.copy(light.target.position).addScaledVector(direction,REACH)
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
      draw()
    }
    return strength
  }
  function release(){
    map.dispose()
    ready=false
  }
  function dispose(){
    map.dispose()
    depth.dispose()
    flat.dispose()
    light.dispose()
  }
  return {update,release,dispose,matrix,depth}
}

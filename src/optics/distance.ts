import * as T from 'three'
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
// no city material gains a sampler or a shader variant.
export function createDistantSun(renderer:T.WebGLRenderer,sky:Sky,city:CasterCity|undefined){
  const light=new T.DirectionalLight()
  const {shadow}=light
  Object.assign(shadow.camera,{near:1,far:REACH*2,left:-HALF,right:HALF,bottom:-HALF,top:HALF})
  shadow.camera.updateProjectionMatrix()
  shadow.mapSize.set(2048,2048)
  shadow.autoUpdate=false
  const casters=new T.Group()
  casters.matrixAutoUpdate=false
  const forward=new T.Vector3(),centre=new T.Vector3(),wanted=new T.Vector3(),direction=new T.Vector3(),drawn=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3()
  const matrix=new T.Matrix4()
  let changed=-1,age=0,ready=false,due=false
  const map=renderer.shadowMap,render=map.render
  // Three's shadow pass needs the live render state, so join the one it runs
  // at the start of the main draw.
  map.render=function(lights,scene,camera){
    render.call(map,lights,scene,camera)
    if(!due||!lights.includes(sky.sun)||!city)return
    due=false
    const {buildings,bridges,landmarks}=city.layers
    casters.children=[buildings,bridges,landmarks].filter(o=>o instanceof T.Object3D)
    // Tiles past the near ring normally cast nothing.
    const houses:T.Object3D[]=[]
    for(const {house} of city.active.values())if(house&&!house.castShadow){house.castShadow=true;houses.push(house)}
    const {autoUpdate}=map
    try{
      map.autoUpdate=true
      shadow.needsUpdate=true
      render.call(map,[light],casters as unknown as T.Scene,camera)
      matrix.copy(shadow.matrix)
      ready=true
    }finally{
      map.autoUpdate=autoUpdate
      casters.children=[]
      for(const house of houses)house.castShadow=false
    }
  }
  function update(camera:T.Camera,enabled:boolean,size=2048){
    if(shadow.mapSize.x!==size){
      shadow.mapSize.set(size,size)
      shadow.map?.dispose()
      shadow.map=null
      ready=false
    }
    const strength=sky.u.sunBright.value*(1-sky.u.mist.value)
    if(!enabled||!city||!map.enabled||strength<.02){ready=due=false;return 0}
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
      due=true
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
    }
    return ready?strength:0
  }
  function release(){
    shadow.map?.dispose()
    shadow.map=null
    ready=due=false
  }
  function dispose(){
    map.render=render
    light.dispose()
  }
  return {update,release,dispose,matrix,get map(){return ready?shadow.map?.depthTexture??null:null}}
}

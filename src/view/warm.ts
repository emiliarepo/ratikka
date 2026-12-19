import * as T from 'three'
import {cellKey,localSurface,type Ground,type Tile} from '../core/spatial.js'
import {createZoo,hall,security} from '../landmarks/zoo/index.js'
import type {TileReader} from '../core/files.js'
import type {terrainKit} from './terrain.js'
import type {createRainlight} from '../rainlight/index.js'

type City={
  ground:Pick<Ground,'tiles'|'keys'>
  reader:Pick<TileReader,'read'>
  layers:{landmarks:T.Object3D}
  terrain:Pick<ReturnType<typeof terrainKit>,'create'>
  zoo?:ReturnType<typeof createZoo>|null
  customTile?:((tile:Tile,level:0)=>T.Object3D|null)|null
}
type Settings={touch:boolean; quality:number; reflections:boolean}
type Rainlight=Pick<ReturnType<typeof createRainlight>,'terrain'|'compile'|'prepare'>
type Program=NonNullable<T.WebGLRenderer['info']['programs']>[number]

function waiting(program:Program){
  return 'isReady' in program&&typeof program.isReady==='function'&&program.isReady()===false
}


const pause=(ms=0)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

// Three releases a program with its last material. Keep one compile-only
// material for each transient terrain variant across tile evictions. Retain
// shader source alone, without the sample tile, textures or per-tile uniforms.
function keepProgram(group:T.Group,source:T.MeshLambertMaterial){
  const material=source.clone()
  const key=source.customProgramCacheKey()
  material.customProgramCacheKey=()=>key
  const {vertexShader,fragmentShader}=T.ShaderLib.lambert
  const code={vertexShader,fragmentShader,uniforms:{}}
  // Only our terrain and granite hooks reach this path. Their compile
  // adapters transform shader text/uniforms without needing a renderer or
  // Three's private program parameter object.
  Reflect.apply(source.onBeforeCompile,source,[code])
  material.onBeforeCompile=shader=>Object.assign(shader,{vertexShader:code.vertexShader,fragmentShader:code.fragmentShader})
  // The normal attribute selects smooth shading even for compile-only meshes.
  group.add(new T.Mesh(new T.PlaneGeometry(),material))
}

// Read through the normal worker. Never insert speculative tiles in the live
// ground, change the stream origin or allow late reads to start new work.
async function scenery(city:City,samples:T.Group,programs:T.Group,rainlight:Rainlight){
  const bases=[...hall,...security].map(([x,z])=>cellKey(x,z))
  const keys=new Set([...bases,'1_-4','4_-5','11_-4'])
  const tiles=new Map<string,Tile>()
  const reads=[]
  for(const key of keys){
    if(!city.ground.keys.has(key))continue
    const resident=city.ground.tiles.get(key)
    if(resident)tiles.set(key,resident)
    else reads.push(city.reader.read(key).then(tile=>tiles.set(key,tile)))
  }
  await Promise.race([Promise.allSettled(reads),pause(150)])
  if(document.hidden)return
  if(!city.zoo&&bases.every(key=>tiles.has(key))){
    city.zoo=createZoo({ground:(x,z)=>{
      const tile=tiles.get(cellKey(x,z))
      if(!tile)throw Error('Missing warmup tile '+cellKey(x,z))
      return localSurface(tile,x,z).y
    }})
    city.zoo.group.visible=false
    city.layers.landmarks.add(city.zoo.group)
  }
  // Shopfronts, waterfront, balconies and rock. Use the actual kit materials
  // so Three sees their instancing flags, maps and onBeforeCompile hooks.
  for(const key of ['1_-4','4_-5','11_-4']){
    const tile=tiles.get(key)
    if(!tile)continue
    await pause()
    const props=city.customTile?.(tile,0)
    if(props)samples.add(props)
    if(key==='11_-4'){
      props?.traverse(o=>{
        if('material' in o&&o.material instanceof T.MeshLambertMaterial&&
          o.material.customProgramCacheKey()==='line12-granite-v1')keepProgram(programs,o.material)
      })
      for(const row of tile.edgePixels?[tile,{...tile,edgePixels:null}]:[tile]){
        const mesh=city.terrain.create(row,2)
        rainlight.terrain(mesh.material)
        keepProgram(programs,mesh.material)
        mesh.userData.dispose()
      }
    }
  }
}

export function createWarmup(display:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,city:City,settings:Settings,rainlight:Rainlight,coarse:()=>boolean){
  const programs=new T.Group()
  let menuDone=false,driveDone=false
  return async function warm(menu:boolean){
    if(document.hidden||(menu?menuDone:driveDone))return
    rainlight.prepare()
    // compile() traverses even invisible station rooms and warms every
    // material. On phones, let the first ordinary draw compile only the
    // visible area instead of compiling the entire Metro up front.
    if(coarse()){
      if(menu)menuDone=true
      else driveDone=true
      return
    }
    const samples=new T.Group()
    const desktop=!settings.touch&&settings.quality>0
    try{
      if(desktop){
        if(!menuDone)await scenery(city,samples,programs,rainlight)
      }
      if(document.hidden)return
      // An ordinary render target selects linear output without tone mapping,
      // as in sky.reflect. Restore it before yielding to the event loop.
      for(const mirror of settings.reflections?[true,false]:[false]){
        const previous=display.getRenderTarget()
        const target=mirror?new T.WebGLRenderTarget(1,1):null
        try{
          display.setRenderTarget(target)
          if(mirror&&desktop&&!menu)rainlight.compile(programs,samples)
          display.compile(scene,camera)
          if(programs.children.length)display.compile(programs,camera,scene)
          if(samples.children.length)display.compile(samples,camera,scene)
        }finally{
          display.setRenderTarget(previous)
          target?.dispose()
        }
        await pause()
      }
      // compileAsync can poll indefinitely on suspended WebViews and checks
      // only the current variant. Bound the wait over both sets of programs.
      const end=performance.now()+800
      while(!document.hidden&&performance.now()<end&&
        display.info.programs?.some(waiting))await pause(10)
      if(menu)menuDone=true
      else driveDone=true
    }finally{
      for(const row of samples.children)row.userData.dispose?.()
    }
  }
}

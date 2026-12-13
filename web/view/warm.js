import * as T from 'three'
import {cellKey,localSurface} from '../core/spatial.js'
import {createZoo,hall,security} from '../landmarks/zoo/index.js'

const pause=(ms=0)=>new Promise(resolve=>setTimeout(resolve,ms))

// Three releases a program with its last material. Keep one compile-only
// material for each transient terrain variant across tile evictions. Retain
// shader source alone, without the sample tile, textures or per-tile uniforms.
function keepProgram(group,source){
  const material=source.clone()
  const key=source.customProgramCacheKey()
  material.customProgramCacheKey=()=>key
  const {vertexShader,fragmentShader}=T.ShaderLib.lambert
  const code={vertexShader,fragmentShader,uniforms:{}}
  source.onBeforeCompile(code)
  delete code.uniforms
  material.onBeforeCompile=shader=>Object.assign(shader,code)
  // The normal attribute selects smooth shading even for compile-only meshes.
  group.add(new T.Mesh(new T.PlaneGeometry(),material))
}

// Read through the normal worker. Never insert speculative tiles in the live
// ground, change the stream origin or allow late reads to start new work.
async function scenery(city,samples,programs,rainlight){
  const bases=[...hall,...security].map(([x,z])=>cellKey(x,z))
  const keys=new Set([...bases,'1_-4','4_-5','11_-4'])
  const tiles=new Map()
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
    city.zoo=createZoo({ground:(x,z)=>localSurface(tiles.get(cellKey(x,z)),x,z).y})
    city.zoo.group.visible=false
    city.layers.landmarks.add(city.zoo.group)
  }
  // Shopfronts, waterfront, balconies and rock. Use the actual kit materials
  // so Three sees their instancing flags, maps and onBeforeCompile hooks.
  for(const key of ['1_-4','4_-5','11_-4']){
    if(!tiles.has(key))continue
    await pause()
    const props=city.customTile?.(tiles.get(key),0)
    if(props)samples.add(props)
    if(key==='11_-4'){
      props?.traverse(o=>{
        if(o.material?.customProgramCacheKey()==='line12-granite-v1')keepProgram(programs,o.material)
      })
      const tile=tiles.get(key)
      for(const row of tile.edgePixels?[tile,{...tile,edgePixels:null}]:[tile]){
        const mesh=city.terrain.create(row,2)
        rainlight.terrain(mesh.material)
        keepProgram(programs,mesh.material)
        mesh.userData.dispose()
      }
    }
  }
}

async function surveys(display,city){
  await Promise.race([city.loadMonuments(),pause(600)])
  const maps=new Set()
  for(const survey of city.surveys)survey.traverse(o=>{
    if(o.material?.map)maps.add(o.material.map)
  })
  for(const map of maps){
    if(document.hidden)return
    display.initTexture(map)
    await pause()
  }
}

export function createWarmup(display,scene,camera,city,settings,rainlight){
  const programs=new T.Group()
  let menuDone=false,driveDone=false
  return async function warm(menu){
    if(document.hidden||(menu?menuDone:driveDone))return
    rainlight.prepare()
    const samples=new T.Group()
    const desktop=!settings.touch&&settings.quality>0
    try{
      if(desktop){
        if(!menuDone)await scenery(city,samples,programs,rainlight)
        if(!menu)await surveys(display,city)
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
        display.info.programs.some(p=>p.isReady?.()===false))await pause(10)
      if(menu)menuDone=true
      else driveDone=true
    }finally{
      for(const row of samples.children)row.userData.dispose?.()
    }
  }
}

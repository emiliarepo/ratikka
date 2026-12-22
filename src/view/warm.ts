import * as T from 'three'
import type {CityView} from './city.js'
import type {createRainlight} from '../rainlight/index.js'

type City=Pick<CityView,'active'>
type Settings={touch:boolean; quality:number; reflections:boolean}
type Rainlight=Pick<ReturnType<typeof createRainlight>,'compile'|'prepare'>
type Program=NonNullable<T.WebGLRenderer['info']['programs']>[number]

function waiting(program:Program){
  return 'isReady' in program&&typeof program.isReady==='function'&&program.isReady()===false
}

const pause=(ms=0)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

type Drawn=T.Mesh|T.Points|T.Line|T.Sprite
interface Pass{view:T.Camera;target:T.WebGLRenderTarget|null;planes:T.Plane[];drawn:Drawn[]}

function drawable(o:T.Object3D):o is Drawn{
  return o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line||o instanceof T.Sprite
}

/** Run one frame and list what it would draw of the scene, without drawing it.
 * Small passes of their own, such as baked textures, run as usual. */
function rehearse(display:T.WebGLRenderer,scene:T.Scene,frame:()=>void){
  const passes:Pass[]=[],render=display.render,frustum=new T.Frustum(),clip=new T.Matrix4()
  display.render=(root,view)=>{
    if(root!==scene)return render.call(display,root,view)
    root.updateMatrixWorld()
    if(!view.parent)view.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse))
    const drawn:Drawn[]=[],seen=new Set<string>()
    const look=(o:T.Object3D)=>{
      if(!o.visible)return
      if(drawable(o)&&o.layers.test(view.layers)&&(!o.frustumCulled||o instanceof T.Sprite||frustum.intersectsObject(o))){
        // The same material needs another shader for another kind of shape.
        const instanced=o instanceof T.InstancedMesh?o.instanceColor?2:1:0
        const key=[o.type,instanced,o.receiveShadow,...Object.keys(o.geometry.attributes),
          ...[o.material].flat().map(m=>m.uuid)].join()
        if(!seen.has(key)){seen.add(key);drawn.push(o)}
      }
      o.children.forEach(look)
    }
    look(root)
    passes.push({view,target:display.getRenderTarget(),planes:display.clippingPlanes,drawn})
  }
  try{frame()}finally{display.render=render}
  return passes
}

export function createWarmup(display:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,city:City,settings:Settings,rainlight:Rainlight,coarse:()=>boolean){
  let driveDone=false
  const programs=()=>display.info.programs??[]
  // Compile a few shaders at a time, and let the page breathe while the
  // graphics process works on them. The loading cover hides the scene.
  async function inSteps(passes:readonly Pass[]){
    for(const {view,target,planes,drawn} of passes){
      let next=0
      while(next<drawn.length){
        if(document.hidden)return
        const before=programs().length,end=performance.now()+12
        const one=new T.Group(),was=display.getRenderTarget(),cuts=display.clippingPlanes
        try{
          // Setting even the same target again moves the picture by a pixel at some sizes.
          if(target!==was)display.setRenderTarget(target)
          display.clippingPlanes=planes
          while(next<drawn.length&&programs().length<before+3&&performance.now()<end){
            const o=drawn[next++]
            // Offer this one shape and not what hangs below it.
            one.traverse=visit=>visit(o)
            one.traverseVisible=()=>{}
            display.compile(one,view,scene)
          }
        }finally{
          display.clippingPlanes=cuts
          if(target!==was)display.setRenderTarget(was)
        }
        const patience=performance.now()+2500
        do await pause()
        while(!document.hidden&&performance.now()<patience&&programs().some(waiting))
        // The first use reads a shader's inputs back. Do that here as well.
        for(const p of programs().slice(before))if(!waiting(p))p.getUniforms()
      }
    }
  }
  return async function warm(menu:boolean,frame:()=>void){
    if(document.hidden||menu)return
    if(coarse()){
      if(!driveDone)rainlight.prepare()
      driveDone=true
      return inSteps(rehearse(display,scene,frame))
    }
    if(driveDone)return
    rainlight.prepare()
    // Borrow resident meshes for compilation without reparenting them.
    const local=new T.Group()
    for(const row of city.active.values()){
      for(const mesh of [row.field,row.house,row.props,...row.trees])if(mesh)local.children.push(mesh)
    }
    const desktop=!settings.touch&&settings.quality>0
    // An ordinary render target selects linear output without tone mapping,
    // as in sky.reflect. Restore it before yielding to the event loop.
    for(const mirror of settings.reflections?[true,false]:[false]){
      const previous=display.getRenderTarget()
      const target=mirror?new T.WebGLRenderTarget(1,1):null
      try{
        display.setRenderTarget(target)
        if(mirror&&desktop)rainlight.compile(local)
        display.compile(local,camera,scene)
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
    driveDone=true
  }
}

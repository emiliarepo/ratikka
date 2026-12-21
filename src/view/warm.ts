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

export function createWarmup(display:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,city:City,settings:Settings,rainlight:Rainlight,coarse:()=>boolean){
  let driveDone=false
  return async function warm(menu:boolean){
    if(document.hidden||menu||driveDone)return
    rainlight.prepare()
    if(coarse()){
      driveDone=true
      return
    }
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

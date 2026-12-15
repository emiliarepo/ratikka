import {createEntrances,accessPoints} from '../src/metro/entrances/index.js'
import type {Station} from '../src/metro/stations/index.js'
import type {Stage} from '../src/view/stage.js'

export function setup(stage:Stage,stations:Station[],quality:'light'|'high'){
  const points=accessPoints(stations)
  const signs=createEntrances(stations,quality)
  const {game,city,scene,lens}=stage
  scene.add(signs.group)
  return async (i:number,hz:number,view:string)=>{
    const point=points[i],{x,y,z,bearing,key,entrance}=point
    const time=hz===15?43200:81000
    const options={mode:'walk',key,point,time} as const
    await city.prepare(point)
    game.start(options)
    lens.reset()
    const p=game.walker!
    const distance=()=>Math.hypot(p.x-x,p.z-z)
    if(distance()>.001||Math.abs(p.y-y)>.001||p.bearing!==bearing||game.clock!==time)
      throw Error(entrance+' displaced spawn '+JSON.stringify(p))
    const surfaces=new Set<string>()
    function checkPaving(){
      const hit=city.ground.surface(p.x,p.z)
      if(hit.blocked||!['granite','setts','pavement','asphalt pavement'].includes(hit.kind))
        throw Error(entrance+' unsafe approach '+JSON.stringify(hit))
      surfaces.add(hit.kind)
    }
    checkPaving()
    function walk(){
      for(let j=0;j<hz*6;j++){
        game.advance(1/hz,{forward:1})
        checkPaving()
      }
    }
    if(view==='exit'){
      signs.update(p,0)
      stage.frame(0,{})
      return {entrance,x:p.x,y:p.y,z:p.z}
    }
    walk()
    const length=distance()
    if(length<10.3)throw Error(entrance+' short walk '+length)
    p.bearing+=Math.PI
    p.pitch=.145
    if(view==='front'){
      const normal=[-.312,.976,-.064,1.53,.05,3.087][i]
      game.start({...options,point:{x:x+Math.sin(normal)*8,z:z-Math.cos(normal)*8,
        bearing:normal+Math.PI,pitch:.16}})
    }
    signs.update(game.walker!,hz===15?0:1)
    stage.frame(0,{})
    if(view==='walk'){
      walk()
      if(distance()>.25)throw Error(entrance+' could not return '+distance())
    }
    if(stage.gl.isContextLost()||stage.gl.getError()||city.failed.size)throw Error('Street render failed')
    return {entrance,length,drift:view==='walk'?distance():null,surfaces:[...surfaces]}
  }
}

import {Raycaster,Vector3,type Group,type Scene} from 'three'
import type {Stage} from '../../view/stage.js'
import type {MetroData} from '../data.js'
import type {MetroService} from '../service.js'
import type {Point} from '../stations/frame.js'
import {exactNativeTapiolaRoom} from '../tapiola/index.js'
import {fitsHApproach} from '../tapiola/h-approach.js'
import {ITAKESKUS} from '../itakeskus/layout.js'
import type {ManualTerminalReceiver} from './ordinary-manual-stage.js'

function within(group:Group,scene:Scene,visible=false){
  for(let p:Group['parent']=group;p;p=p.parent){
    if(visible&&!p.visible)return false
    if(p===scene)return true
  }
  return false
}

/** The receiving floor is the existing signed Stage object. A duplicate
 * Metro scene, loose floor, unloaded Itis tile or lifted-out room cannot
 * answer this contract. It does not supply rail permission. */
export type ManualReceiverStage=Pick<Stage,'localCorridor'|'scene'> & {
  city:Pick<Stage['city'],'east'|'tapiolaRoom'|'ground'> & {layers:Pick<Stage['city']['layers'],'landmarks'>}
}
export function nativeManualTerminalReceivers(data:MetroData,service:MetroService,stage:ManualReceiverStage){
  const scope=stage.localCorridor
  const byDir=new Map<0|1,ManualTerminalReceiver>()
  if(!scope||scope.metro!==data||!scope.manualSeal)return byDir
  for(const dir of [0,1] as const){
    const route=service.routes[dir],terminal=route.stops.at(-1),station=route.stations.at(-1)
    if(!terminal||!station)continue
    const east=stage.city.east,west=stage.city.tapiolaRoom
    const eastRoom=dir===0&&terminal.code==='H0035'&&terminal.side==='right'&&station.id===ITAKESKUS?east?.itisArtwork:undefined
    const westRoom=dir===1&&terminal.code==='E0006'&&terminal.side==='left'&&
      data.helmakuja&&fitsHApproach({helmakuja:data.helmakuja,stations:data.stations})?exactNativeTapiolaRoom(west,station):undefined
    const room=eastRoom??westRoom
    if(!room||!within(room,stage.scene))continue
    const sameRoom=()=>scope===stage.localCorridor&&within(room,stage.scene)&&
      (dir===0?!!east&&east===stage.city.east&&room===east.itisArtwork&&
        scope.itisWest.mounted(data,east,stage.city.ground,stage.scene,stage.city.layers.landmarks):
        west===stage.city.tapiolaRoom&&exactNativeTapiolaRoom(west,station)===room)
    if(!sameRoom())continue
    const ray=new Raycaster(),a=new Vector3(),b=new Vector3(),down=new Vector3(0,-1,0)
    const y=station.platform[0][1]
    function floor(x:number,z:number){
      if(!Number.isFinite(x)||!Number.isFinite(z))return
      ray.set(a.set(x,y+.16,z),down);ray.near=1e-5;ray.far=.28
      return ray.intersectObject(room!,true).find(h=>Math.abs(h.point.y-y)<=.025)?.point.y
    }
    const itis=eastRoom?east?.walker(ITAKESKUS):undefined
    function bodyClear(from:Point,to:Point){
      if(itis)return !itis.obstructed(from,to)
      for(const h of [.10,.30,.60,1.20,1.70]){
        a.set(from[0],from[1]+h,from[2]);b.set(to[0],to[1]+h,to[2]).sub(a)
        ray.far=b.length();if(ray.far<1e-5)continue
        ray.near=1e-5;ray.set(a,b.normalize())
        if(ray.intersectObject(room!,true).length)return false
      }
      return true
    }
    byDir.set(dir,{owner:room,floor:([x,y,z])=>Math.abs((floor(x,z)??Infinity)-y)<=.025,
      clearFromSill:bodyClear,handoff:()=>false,
      live:{room,floor,bodyClear,current:()=>sameRoom()&&within(room,stage.scene,true)}})
  }
  return byDir
}

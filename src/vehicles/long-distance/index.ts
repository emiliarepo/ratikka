// Shows the long-distance trains of the timetable. Nobody drives them or rides in them.
import {part} from '../../core/part.js'
import * as T from 'three'
import type {Routes} from '../../core/route.js'
import {headlight,type Lamp} from '../../render/optics/lamps.js'
import type {Coach,FarStock} from './models.js'
import {farSections,vehiclesOf,type FarRun} from './spec.js'

interface Game {routes:Routes;traffic:readonly {key:string;s:number;speed:number;uid:string;stock?:string;doors?:number;doorSide?:1|-1;run:FarRun}[]}
/** The nearest carriage of any long-distance train, for the ear. */
export interface PassingSound {speed:number;distance:number;pan:number}
interface Shown {group:T.Group;coaches:{coach:Coach;high:boolean;turn:string}[];cars:string}

const EARSHOT=260
/** Metres a second of a train that will not stop, and seconds between the warning and the train. */
const PASSING=20,WARNING=12

/** Metres before it is needed that a detailed carriage is begun, and milliseconds of a frame for that work. */
const LEAD=45,PACE=3

export function createFarTrains(pace=PACE){
  const group=new T.Group(),trains=new Map<string,Shown>()
  group.name='Kaukojunat'
  let stock:FarStock|undefined,loading=false,heard:{x:number;z:number;distance:number;speed:number}|undefined
  const warned=new Set<string>()
  const ends:{x:number;y:number;z:number;yaw:number;front:boolean;dist:number}[]=[]
  function load(){
    if(loading)return
    loading=true
    part(import('./models.js')).then(m=>{stock=m.createStock()},error=>console.warn('Long-distance trains unavailable',error))
  }
  return {
    group,
    update(game:Game,night:number,camera:T.Camera,quality:number,mobile:boolean){
      const eye=camera.position,range=quality===0?450:900,near=mobile?40:quality===0?50:75
      const using=new Set<string>()
      ends.length=0
      heard=undefined
      stock?.night(night)
      for(const entry of game.traffic){
        if(entry.stock!=='kauko')continue
        const route=game.routes[entry.key],trip=entry.run.trip,p=route.pose(entry.s)
        if(Math.hypot(p.x-eye.x,p.z-eye.z)>range+300)continue
        if(!stock){load();continue}
        const {uid}=entry,cars=trip?.cars??'',list=vehiclesOf(trip?.cars),parts=farSections(route,entry.s,entry.run)
        let shown=trains.get(uid)
        if(shown?.cars!==cars){
          shown?.group.removeFromParent()
          shown={group:new T.Group(),coaches:[],cars}
          trains.set(uid,shown)
          group.add(shown.group)
        }
        using.add(uid)
        for(const [i,part] of parts.entries()){
          const dist=Math.hypot(part.x-eye.x,part.z-eye.z)
          if(dist<(heard?.distance??EARSHOT))heard={x:part.x,z:part.z,distance:dist,speed:entry.speed}
          const known=shown.coaches[i] as Shown['coaches'][number]|undefined
          // Keep the detailed one a little longer on the way out than on the way in.
          const high=dist<near*(known?.high?1.15:1),end=i===0?1:i===list.length-1?-1:0,turn=end+'/'+list[i].cab
          let coach=known?.coach
          // Out of sight there is time to make it little by little.
          if(!coach&&dist>=range){stock.soon(list[i],false,i,dist);continue}
          if(!high&&dist<near+LEAD)stock.soon(list[i],true,i,dist)
          if(!coach||known?.high!==high||known.turn!==turn){
            coach?.group.removeFromParent()
            coach=stock.vehicle(list[i],high,end,i)
            shown.coaches[i]={coach,high,turn}
            shown.group.add(coach.group)
          }
          coach.group.visible=dist<range
          coach.pose(part)
          coach.shadow(dist<(quality===0?80:130))
          coach.doors(entry.doorSide??1,(entry.doors??0)>.5&&dist<250)
          if(end&&dist<140)ends.push({...part,front:end===1,dist})
        }
      }
      stock?.work(pace)
      for(const [uid,shown] of trains)if(!using.has(uid)){
        shown.group.removeFromParent()
        trains.delete(uid)
      }
    },
    sound(camera:T.Camera):PassingSound|undefined{
      if(!heard)return
      const {x,z,distance,speed}=heard,m=camera.matrixWorld.elements,dx=x-camera.position.x,dz=z-camera.position.z
      // The middle of a carriage is up to half its length away while its side goes by.
      return {speed,distance:Math.max(2,distance-10),pan:(dx*m[0]+dz*m[2])/Math.max(distance,.1)}
    },
    /** True once for each train that is about to pass the platform without stopping. */
    warns({routes,traffic}:Game,walker:{x:number;y:number;z:number}|null){
      if(!walker)return false
      for(const {key,s,speed,uid,stock:type} of traffic){
        // A train that is going to stop is much slower than this by now.
        if(type!=='kauko'||speed<PASSING||warned.has(uid))continue
        const p=routes[key].pose(s),reach=speed*WARNING
        if(Math.hypot(p.x-walker.x,p.z-walker.z)>reach)continue
        const near=routes[key].nearest(walker.x,walker.z,s,s+reach)
        if(Math.abs(near.lateral)>7||near.s<=s||Math.abs(routes[key].pose(near.s).y-walker.y)>2)continue
        if(warned.size>200)warned.clear()
        warned.add(uid)
        return true
      }
      return false
    },
    /** Headlights ahead of the train and red light behind it. */
    lamps(list:Lamp[],beam:number){
      for(const {x,y,z,yaw,front} of ends){
        const way=front?1:-1,dx=-Math.sin(yaw)*way,dz=-Math.cos(yaw)*way
        list.push(front?headlight(x+dx*.4,y+1.5,z+dz*.4,dx,dz,beam*1.2):[x+dx*15,y+1.2,z+dz*15,7,beam*1.6,1,.14,.08])
      }
    },
    dispose(){
      group.removeFromParent()
      stock?.dispose()
      trains.clear()
    }
  }
}

import * as T from 'three'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import type {Overlook} from '../weather.js'
import {frost} from '../frost.js'
import {initialLevel} from '../levels.js'
import type {FarLamps,LampMap} from '../gpu/far-lamps.js'
import {FULL} from '../gpu/lamplight.js'
import {createLampDots} from './lamp-dots.js'
import {createPillars} from './pillars.js'
import {createSeaLamps,type Water} from './sea-lamps.js'
import type {Lamp,LightCity} from './lamps.js'

const TILE=192
/** Lamps added to a map in one frame. */
const EACH=200
/** Lamps on the sea, and the metres from which their streaks show. */
const AFLOAT=2048,ACROSS=2200
/** Lamps with a light pillar in deep frost, and the metres from which they show. */
const PILLARS=24576,TOWERS=3400
/** The same for what moves or changes: signals, vehicles and their windows. */
const MOVING=1200
/** Metres from which the windows of a shop have one. */
const SHOPS=700

/** The lamps beyond those that light the street one by one: their pools in two maps, and their heads as dots out to `sight` metres. */
export function createDistantLamps(display:Pick<Display,'initTexture'>,city:LightCity,far:FarLamps,haze:Node<'float'>,sight:number,tint:readonly [r:number,g:number,b:number]=[1,1,1],water?:Water){
  const sea=water&&createSeaLamps(AFLOAT,haze,water,tint)
  const dots=createLampDots(sight>1500?24576:8192,haze,tint)
  if(sea)dots.mesh.add(sea.mesh)
  const pillars=water&&initialLevel.detail===2?createPillars(haze):undefined,standing=pillars?.set(PILLARS),moving=pillars?.set(MOVING)
  if(pillars)dots.mesh.add(pillars.group)
  // Lamps of tiles that were here stay lit when the tile is gone. Only a city without a list of its lamps needs this.
  const seen=new Map<string,readonly Lamp[]>()
  /** All street lamps of the tiles within `reach`, and whether their tile is too far away for posts. */
  function* around(x:number,z:number,reach:number):Generator<readonly [lamp:Lamp,far:boolean]>{
    for(let k=Math.floor((z-reach)/TILE);k<=(z+reach)/TILE;k++)for(let i=Math.floor((x-reach)/TILE);i<=(x+reach)/TILE;i++){
      const key=i+'_'+k,row=city.active.get(key)
      if(row?.lights)seen.set(key,row.lights)
      for(const lamp of city.places?.(key)??seen.get(key)??[])yield [lamp,!row||(row.level??0)>1]
    }
    // The heads on the poles of the wires are drawn this far.
    for(const lamp of city.poles??[])yield [lamp,Math.hypot(lamp[0]-x,lamp[2]-z)>550]
    for(const lamp of [...city.rata?.lamps??[],...city.square.flatMap(({lamps})=>lamps??[])])yield [lamp,false]
  }
  /** Draws its lamps again when the eye has gone `apart` metres or the city has changed. */
  function sheet(map:LampMap,apart:number){
    let drawn=-1,since=0,left:Lamp[]|undefined
    return (x:number,z:number,changed:number)=>{
      const moved=map.off(x,z),jumped=drawn<0||moved>apart*4
      since++
      if(!left||jumped){
        // Tiles come one after another on a ride, so wait for some.
        if(!jumped&&moved<=apart&&(drawn===changed||since<apart*.6))return
        drawn=changed
        since=0
        map.begin(x,z)
        left=Array.from(around(x,z,map.half),([lamp])=>lamp)
      }
      // A few in each frame, so that a ride never waits for them. After a jump all at once.
      for(const lamp of left.splice(jumped?0:-EACH))map.add(lamp,tint)
      if(left.length)return
      left=undefined
      map.end()
      display.initTexture(map.picture)
    }
  }
  const near=sheet(far.near,far.near.half*.075),wide=sheet(far.wide,200)
  let dotted=-1,x0=0,z0=0,all=false,iced=false,shutters=-1
  return {dots:dots.mesh,
    /** Call it in every frame. `night` is 0 by day and under ground. A look `over` the city shows a dot for every lamp, as the posts are too thin. */
    update(eye:{x:number;z:number},night:number,{over,time=0,closed=0,glows=[]}:{over?:Overlook;time?:number;closed?:number;glows?:readonly Lamp[]}={}){
      const {x,z}=over??eye
      far.level.value=night*(over?.pools??1)
      far.above.value=over?.above??0
      dots.night.value=night*(over?.shutter??1)
      dots.mesh.visible=night>0
      if(sea)sea.night.value=dots.night.value
      const icy=!!pillars&&frost.value>0
      if(pillars&&standing&&moving){
        pillars.group.visible=icy
        pillars.night.value=night
        pillars.time.value=time%4096
        if(icy){
          moving.begin()
          for(const [n,[lx,y,lz,reach,watt,r,g,b,ahead]] of glows.entries()){
            // The full beam goes out of the same headlights once more.
            if(reach>FULL)continue
            // A beam lights the crystals before it. Little of it goes to the sides.
            const far=Math.hypot(lx-x,lz-z)||1,faces=ahead===undefined?1:Math.max(.08,((x-lx)*Math.sin(ahead)+(z-lz)*Math.cos(ahead))/far)
            moving.add(lx,y,lz,watt*faces,r,g,b,n*.618034)
          }
          moving.end()
        }
      }
      if(!night)return
      // The list of all lamps may come later than the first street.
      const changed=(city.changed??0)*2+Number(!!city.places)
      // Shops close one after another, and their pillars go with them.
      const shut=Math.round(closed*8)
      near(x,z,changed)
      wide(x,z,changed)
      if(dotted===changed&&all===!!over&&iced===icy&&(!icy||shutters===shut)&&Math.hypot(x-x0,z-z0)<48)return
      iced=icy;shutters=shut
      dotted=changed;x0=x;z0=z;all=!!over
      dots.begin()
      sea?.begin()
      for(const [lamp,alone] of around(x,z,sight)){
        const away=Math.hypot(lamp[0]-x,lamp[2]-z)
        if((alone||all)&&away<sight)dots.add(lamp)
        if(away<ACROSS)sea?.add(lamp,eye)
      }
      dots.end()
      sea?.end()
      if(!standing||!icy)return
      standing.begin()
      for(const [[lx,y,lz,,watt,r,g,b]] of around(x0,z0,TOWERS))if(Math.hypot(lx-x0,lz-z0)<TOWERS)standing.add(lx,y,lz,watt,r*tint[0],g*tint[1],b*tint[2])
      for(const {house,props} of city.active.values())for(const shops of [house?.userData.shops,props?.userData.shops])
        for(const [[lx,y,lz,,watt,r,g,b],shuts] of shops??[])if(shuts+.004>closed&&Math.hypot(lx-x0,lz-z0)<SHOPS)standing.add(lx,y,lz,watt*.8,r,g,b)
      standing.end()
    },
    off(){far.level.value=0;dots.mesh.visible=false},
    dispose(){dots.dispose();sea?.dispose();pillars?.dispose()}}
}
export type DistantLamps=ReturnType<typeof createDistantLamps>

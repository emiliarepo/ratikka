import * as T from 'three'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import type {Overlook} from '../weather.js'
import {frost} from '../frost.js'
import {initialLevel} from '../levels.js'
import type {FarLamps,LampMap} from '../gpu/far-lamps.js'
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
const PILLARS=4096,TOWERS=3400

/** The lamps beyond those that light the street one by one: their pools in two maps, and their heads as dots out to `sight` metres. */
export function createDistantLamps(display:Pick<Display,'initTexture'>,city:LightCity,far:FarLamps,haze:Node<'float'>,sight:number,tint:readonly [r:number,g:number,b:number]=[1,1,1],water?:Water){
  const sea=water&&createSeaLamps(AFLOAT,haze,water,tint)
  const dots=createLampDots(sight>1500?24576:8192,haze,tint)
  if(sea)dots.mesh.add(sea.mesh)
  const pillars=water&&initialLevel.detail===2?createPillars(haze,PILLARS):undefined
  if(pillars)dots.mesh.add(pillars.mesh)
  // Lamps of tiles that were here stay lit when the tile is gone. Only a city without a list of its lamps needs this.
  const seen=new Map<string,readonly Lamp[]>()
  /** Visit all street lamps of the tiles within `reach`, and whether their tile is too far away for posts. */
  function eachAround(x:number,z:number,reach:number,visit:(lamp:Lamp,far:boolean)=>void){
    const k0=Math.floor((z-reach)/TILE),k1=(z+reach)/TILE
    const i0=Math.floor((x-reach)/TILE),i1=(x+reach)/TILE
    for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
      const key=i+'_'+k,row=city.active.get(key)
      if(row?.lights)seen.set(key,row.lights)
      const list=city.places?.(key)??seen.get(key)
      if(!list)continue
      const isFar=!row||(row.level??0)>1
      for(let n=0;n<list.length;n++)visit(list[n],isFar)
    }
    // The heads on the poles of the wires are drawn this far.
    const poles=city.poles
    if(poles)for(let n=0;n<poles.length;n++){
      const lamp=poles[n],dx=lamp[0]-x,dz=lamp[2]-z
      visit(lamp,dx*dx+dz*dz>550*550)
    }
    const rata=city.rata?.lamps
    if(rata)for(let n=0;n<rata.length;n++)visit(rata[n],false)
    for(let s=0;s<city.square.length;s++){
      const list=city.square[s].lamps
      if(list)for(let n=0;n<list.length;n++)visit(list[n],false)
    }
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
        left=[]
        eachAround(x,z,map.half,lamp=>left!.push(lamp))
      }
      // A few in each frame, so that a ride never waits for them. After a jump all at once.
      const from=jumped?0:Math.max(0,left.length-EACH)
      for(let i=from;i<left.length;i++)map.add(left[i],tint)
      left.length=from
      if(left.length)return
      left=undefined
      map.end()
      display.initTexture(map.picture)
    }
  }
  const near=sheet(far.near,far.near.half*.075),wide=sheet(far.wide,200)
  const sight2=sight*sight,across2=ACROSS*ACROSS,towers2=TOWERS*TOWERS
  let dotted=-1,x0=0,z0=0,all=false,iced=false
  return {dots:dots.mesh,
    /** Call it in every frame. `night` is 0 by day and under ground. A look `over` the city shows a dot for every lamp, as the posts are too thin.
     * `ground` is how much of their pools shows. */
    update(eye:{x:number;z:number},night:number,{over,time=0,ground=night}:{over?:Overlook;time?:number;ground?:number}={}){
      const {x,z}=over??eye
      far.level.value=(night&&ground)*(over?.pools??1)
      far.above.value=over?.above??0
      dots.night.value=night*(over?.shutter??1)
      dots.mesh.visible=night>0
      if(sea)sea.night.value=dots.night.value
      const icy=!!pillars&&frost.value>0
      if(pillars){
        pillars.mesh.visible=icy
        pillars.night.value=night
        pillars.time.value=time%4096
      }
      if(!night)return
      // The list of all lamps may come later than the first street.
      const changed=(city.changed??0)*2+Number(!!city.places)
      near(x,z,changed)
      wide(x,z,changed)
      if(dotted===changed&&all===!!over&&iced===icy&&Math.hypot(x-x0,z-z0)<48)return
      iced=icy
      dotted=changed;x0=x;z0=z;all=!!over
      dots.begin()
      sea?.begin()
      eachAround(x,z,sight,(lamp,alone)=>{
        const dx=lamp[0]-x,dz=lamp[2]-z,d2=dx*dx+dz*dz
        if((alone||all)&&d2<sight2)dots.add(lamp)
        if(d2<across2)sea?.add(lamp,eye)
      })
      dots.end()
      sea?.end()
      if(!pillars||!icy)return
      pillars.begin()
      const tr=tint[0],tg=tint[1],tb=tint[2]
      eachAround(x0,z0,TOWERS,lamp=>{
        const dx=lamp[0]-x0,dz=lamp[2]-z0
        if(dx*dx+dz*dz<towers2)pillars.add(lamp[0],lamp[1],lamp[2],lamp[4],lamp[5]*tr,lamp[6]*tg,lamp[7]*tb)
      })
      pillars.end()
    },
    off(){far.level.value=0;dots.mesh.visible=false},
    dispose(){dots.dispose();sea?.dispose();pillars?.dispose()}}
}
export type DistantLamps=ReturnType<typeof createDistantLamps>

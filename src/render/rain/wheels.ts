import {MathUtils,type Vector3} from 'three'
import {smoothstep,vec4} from 'three/tsl'
import {BODY} from '../../life/winter/wake.js'
import type {StreetVehicle} from '../../life/people/index.js'
import type {Display} from '../gpu/display.js'
import {SPARE,SPARE_SIDE,sheet,showing} from '../rainlight/around.js'
import {REACH,SPAN,pushed} from './cut.js'
import {createTrails} from './trails.js'

/** Half the width of a tyre, and of the waves beside it. */
const TYRE=.13,WASH=.42

/** The tracks that tyres cut into the water of a street. It closes over them again within seconds, the sooner the harder it rains. They lie in a
 * free corner of the sheet of mirrors, as the shader of the ground has no room for another picture. */
export function createWheels(){
  // Red is the water pushed aside, green the waves that still run beside it.
  const trails=createTrails('Tyre tracks',SPAN,SPAN,900,(from,ink)=>vec4(smoothstep(.6,1,from).oneMinus().mul(ink.x),smoothstep(.2,1,from).oneMinus().mul(ink.y),0,0))
  const last=new Map<string|number,{x:number;z:number;seen:number}>()
  let round=0
  return {
    /** Once a picture, after the mirrors have been drawn. */
    update(display:Display,seconds:number,wet:number,rain:number,eye:Vector3,cars:Iterable<StreetVehicle>){
      pushed.value=wet>.12&&showing.value?1:0
      if(!pushed.value||!(seconds>=0))return
      round++
      if(seconds>0&&seconds<.5)for(const {id,x,y,z,yaw,speed,type='car'} of cars){
        const body=BODY[type]
        if(!body||Math.hypot(x-eye.x,z-eye.z)>REACH||Math.abs(y-eye.y)>12)continue
        const tx=-Math.sin(yaw),tz=-Math.cos(yaw),ax=x-tx*body[0]*.62,az=z-tz*body[0]*.62,before=last.get(id),power=MathUtils.smoothstep(speed,.6,6)
        if(before&&before.seen===round-1&&power>0&&Math.hypot(ax-before.x,az-before.z)<2.5)for(const side of [-1,1]){
          const ox=-tz*side*body[1],oz=tx*side*body[1]
          trails.add(before.x+ox,before.z+oz,ax+ox,az+oz,TYRE,.35+.65*power,0)
          trails.add(before.x+ox,before.z+oz,ax+ox,az+oz,WASH,0,power)
        }
        last.set(id,{x:ax,z:az,seen:round})
      }
      if(last.size>200)for(const [id,{seen}] of last)if(seen<round-60)last.delete(id)
      sheet.viewport.set(...SPARE,SPARE_SIDE,SPARE_SIDE)
      trails.draw(display,sheet,seconds,[.3+.75*rain,1.1,1,1])
    },
    dispose(){trails.dispose()}
  }
}

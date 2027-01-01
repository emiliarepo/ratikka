import type {Object3D,Scene} from 'three'
import type {Display} from '../render/gpu/display.js'
import {createPrimer} from '../render/prime.js'
import {works} from '../core/works.js'

type Eye={x:number;y:number;z:number}
interface Stop {readonly id:string;readonly platform:readonly (readonly [number,number,number])[]}

// Metres above and below the eye, and away from it, that can be seen from a platform or a train. The eye is this far above the platform.
const HEIGHT=10,REACH=245,EYE=[1,3]
// After so many metres somebody who may go down looks again for what was left out below.
const AGAIN=20

/** Prepares the stations ahead: builds deferred rooms in slices, and warms the parts that always exist. */
export function createApproach(display:Display,scene:Scene,layer:Object3D,
                               roots:readonly (Object3D|undefined)[],stops:readonly Stop[]){
  const always=roots.filter(o=>o!==undefined),stations=new Set(always),primer=createPrimer(display,scene,layer,stations)
  // With how many pictures had left the graphics card by then. More may have to come back.
  const done=new Map<string,number>()
  const taken=()=>display.idlePictures?.taken??0
  const jobs=new Map<string,ReturnType<typeof works.add>>()
  works.prepare=primer.prepare
  const places=stops.map(({id,platform})=>({id,centre:[0,1,2].map(i=>platform.reduce((sum,p)=>sum+p[i],0)/platform.length)}))
  let behind:ReturnType<typeof works.add>|undefined
  let below:ReturnType<typeof works.add>|undefined,looked:{x:number;z:number}|undefined
  /** Halls under the street that somebody rode over. Get them ready once the player has left the street vehicle, or it goes under. */
  function descend({x,z}:Eye){
    if(display.behind?.riding){
      if(below)works.cancel(below)
      below=looked=undefined
    }else if(!below&&!(looked&&Math.hypot(looked.x-x,looked.z-z)<AGAIN)){
      looked={x,z}
      const groups=primer.under
      if(groups.length)below=works.add(function*(){
        yield* primer.inside(groups,(u,_,w,r)=>Math.hypot(u-x,w-z)-r<REACH)
        below=undefined
      },2)
    }
  }
  function forget(){
    if(below)works.cancel(below)
    below=undefined
    if(behind)works.cancel(behind)
    behind=undefined
    for(const job of jobs.values())works.cancel(job)
    jobs.clear()
  }
  return {
    /** Counts the halls of a station that was built later. */
    add(roots:readonly Object3D[]){
      for(const root of roots){always.push(root);stations.add(root)}
      done.clear()
    },
    /** Call before the rooms look at the eye. */
    follow(eye:Eye,riding:boolean){
      works.covered=riding
      works.follow(eye)
      primer.turn()
      descend(eye)
      if(!riding&&!jobs.size)return
      // Street and tunnel need different shaders. In the street, only a walker near a station sees one.
      const where=riding?'below ':'above '
      for(const {id,centre:[x,y,z]} of places){
        const key=where+id,distance=Math.hypot(eye.x-x,eye.z-z),job=jobs.get(key)
        if(distance>works.end){
          if(job)works.cancel(job)
          jobs.delete(key)
        }else if(job)job.left=works.secondsTo(distance)
        else if(riding&&distance<works.begin&&done.get(key)!==taken())jobs.set(key,works.add(function*(){
          const before=taken()
          const seen=(u:number,v:number,w:number,r:number)=>v+r>y+EYE[0]-HEIGHT&&v-r<y+EYE[1]+HEIGHT&&Math.hypot(u-x,w-z)-r<REACH
          yield* primer.inside(always,seen)
          // The platforms were made ready when they were built.
          yield* primer.inside([layer],seen,true)
          done.set(key,before)
          jobs.delete(key)
        },works.secondsTo(distance)))
      }
    },
    /** Call after them. */
    work(){
      if(primer.waiting&&!behind)behind=works.add(function*(){
        yield* primer.catchUp()
        behind=undefined
      })
      works.run()
    },
    /** Call before drawing, with the eye when it is below the ground. Other levels may wait then, and the streets
     * too, unless the eye is in a street vehicle. */
    hide(eye?:Eye,streets=true){primer.hide(eye&&{eye,height:HEIGHT,reach:REACH,streets})},
    dispose(){
      forget()
      works.prepare=undefined
      works.covered=false
      primer.dispose()
    }
  }
}

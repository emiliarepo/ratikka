import {Plane,Vector3} from 'three'
import type {Point} from '../platforms/frame.js'
import {escalatorHeight,landing,transition} from './index.js'

interface Flight {
  /** Centre of the lower comb line, at the foot. */
  foot:Point
  /** Unit direction of travel uphill, along x and z. */
  uphill:readonly [number,number]
  run:number
  rise:number
  /** Half the inside width of the tunnel. */
  half:number
  /** Tunnel floor below, and ceiling above, the steps. */
  below:number
  above:number
}

/**
 * Volumes that remove a station's shell inside a sloping escalator tunnel only.
 * The ceiling stays closed above the tunnel's roof and underneath its floor.
 */
export function flightCuts({foot,uphill:[ux,uz],run,rise,half,below,above}:Flight,from=0,to=run):Plane[][]{
  const bend=landing(run),end=bend+transition(run)
  const stops=[from,...[bend,end,run-end,run-bend].filter(d=>d>from&&d<to),to]
  const at=(d:number,h:number)=>new Vector3(foot[0]+ux*d,foot[1]+h,foot[2]+uz*d)
  const facing=(x:number,y:number,z:number,p:Vector3)=>new Plane().setFromNormalAndCoplanarPoint(new Vector3(x,y,z).normalize(),p)
  return stops.slice(1).map((b,i)=>{
    const a=stops[i],y=escalatorHeight(a,run,rise),grade=(escalatorHeight(b,run,rise)-y)/(b-a)
    return [
      facing(-ux,0,-uz,at(a,0)),facing(ux,0,uz,at(b,0)),
      ...[-1,1].map(s=>facing(-uz*s,0,ux*s,at(a,0).add(new Vector3(-uz*s*half,0,ux*s*half)))),
      facing(ux*grade,-1,uz*grade,at(a,y-below)),facing(-ux*grade,1,-uz*grade,at(a,y+above)),
    ]
  })
}

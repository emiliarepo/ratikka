import assert from 'node:assert/strict'
import type {Ground} from '../web/town/ground/spatial.js'
import type {StreetPortal,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

type Receipt={
  approachSamples:number
  returnSteps:number
  negativeControls: number
  nativeGroundOverlapAt:number[]
}
const point=({x,y,z}:{x:number;y:number;z:number}):Point=>[x,y,z]
const pose=([x,y,z]:Point)=>({x,y,z,bearing:.23,pitch:.12})
export type MouthProbe={
  entrance:string
  /** Calibrated point on this entrance's measured crossing axis. */
  at:(outward:number,across?:number)=>Point
  /** Farthest outward point the authored route genuinely owns. */
  apronEnd:number
  /** Retain this failure case independently of the nominal approach. */
  approachControl?:{from:Point;stride:number}
}
const dry=(s:ReturnType<Ground['surface']>)=>!s.missing&&!s.blocked&&s.kind!=='water'

/** Native street, real directional crossings, and a bounded return overlap.
 * A fixture drive is not a browser walk. Each station supplies its real
 * sampled threshold axis rather than assuming a fitted plane is flat. */
export function auditNativeMouth(registry:StreetPortals,ground:Pick<Ground,'surface'|'move'>,
    station:string,witness:MouthProbe):Receipt{
  const owner=registry.atStation(station).find(x=>x.entrance===witness.entrance)
  assert.ok(owner?.streetStart,witness.entrance+' is not mounted with a public approach')
  const d:StreetPortal=owner,at=witness.at,start=owner.streetStart,inner=at(-.18)
  const path=[{from:start,stride:.011},{from:start,stride:.034},{from:start,stride:.087}]
  if(witness.approachControl)path.push(witness.approachControl)
  let approachSamples=0,returnSteps=0
  for(const {from,stride} of path){
    const off=ground.surface(from[0],from[2],from[1])
    assert.ok(dry(off),d.entrance+' native approach is unsupported')
    const p=pose([from[0],off.y,from[2]])
    const n=Math.ceil(Math.hypot(inner[0]-p.x,inner[2]-p.z)/stride)
    assert.ok(n>0&&n<800)
    const dx=(inner[0]-p.x)/n,dz=(inner[2]-p.z)/n
    let owner:StreetPortal|null|undefined
    for(let i=0;i<n;i++){
      const before=point(p)
      assert.ok(ground.move(p,dx,dz),d.entrance+' native ground blocked at '+JSON.stringify(before))
      owner=registry.crossing(before,p,true,station)??owner
      approachSamples++
    }
    assert.equal(owner,d,d.entrance+' native approach failed to cross its own plane')
    assert.ok(Math.abs(p.y-inner[1])<.14)
    assert.deepEqual([p.bearing,p.pitch],[.23,.12])
  }
  const nativeGroundOverlapAt:number[]=[]
  for(const stride of [.009,.024,.061]){
    const p=pose(at(-.28)),walk=new StationWalkSurface(d.contact,{x:0,z:0})
    let crossed=false
    for(let along=-.28+stride;along<=witness.apronEnd;along+=stride){
      const [x,,z]=at(along),before=point(p)
      assert.ok(walk.move(p,x-p.x,z-p.z),d.entrance+' authored walk blocks exit at '+along)
      crossed ||= registry.crossing(before,p,false,station)===d
      returnSteps++
      const native=ground.surface(p.x,p.z,p.y)
      if(crossed&&along>=.18&&dry(native)&&Math.abs(native.y-p.y)<.15){
        nativeGroundOverlapAt.push(along)
        break
      }
    }
    assert.deepEqual([p.bearing,p.pitch],[.23,.12])
  }
  assert.equal(nativeGroundOverlapAt.length,3,d.entrance+' authored exit never meets native ground')
  let negativeControls=0
  for(const inward of [true,false])for(const side of [-1,1])for(const bad of ['outside-jamb','wrong-level'] as const){
    const across=bad==='outside-jamb'?(d.threshold.halfWidth+.13)*side:0
    const lift=bad==='wrong-level'?3.1*side:0
    const raised=([x,y,z]:Point):Point=>[x,y+lift,z]
    const [a,b]=[raised(at(inward?.32:-.32,across)),raised(at(inward?-.32:.32,across))]
    assert.equal(registry.crossing(a,pose(b),inward,station),undefined,d.entrance+' admits '+bad)
    negativeControls++
  }
  return {approachSamples,returnSteps,negativeControls,nativeGroundOverlapAt}
}

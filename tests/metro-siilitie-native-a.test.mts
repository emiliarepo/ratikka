import assert from 'node:assert/strict'
import {test} from 'node:test'
import {publishedEastDock} from '../web/stations/metro/admission/dock-study.js'
import {siiliWorld,siiliLocal,siiliStudyLevels as levels} from '../web/stations/metro/siilitie/survey.js'
import {siiliApronY,siiliSillY,siiliTerrainTile} from '../web/stations/metro/siilitie/surface.js'
import {siiliAThreshold} from '../web/stations/metro/siilitie/a-dispatch.js'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {createSiilitieStudy} from '../web/stations/metro/siilitie/model.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {siiliBThreshold} from '../web/stations/metro/siilitie/b-dispatch.js'

function canvas(){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document'),noop=()=>{},create=()=>({addColorStop:noop})
  const context=new Proxy({createLinearGradient:create,createRadialGradient:create,
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:()=>({width:18})},
    {get:(a,k)=>Reflect.get(a,k)??noop})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  return ()=>{if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')}
}

test('Siilitie A and B share a walkable hall, with two up belts, one down and a callable perpendicular lift',
  {skip:!geometryDir},async()=>{
  const {ground}=geometry(['28_-21','28_-22'])
  for(const [key,tile] of ground.tiles)ground.tiles.set(key,siiliTerrainTile(tile))
  const {fit}=await publishedEastDock(),restore=canvas()
  try{
    for(const hz of [15,60]){
      const model=createSiilitieStudy(hz===15?'light':'high',levels,fit.siili)
      const {contact}=model,walk=new StationWalkSurface(contact,{x:0,z:0})
      const seam=siiliWorld([47.592,6.09,.796])
      assert.ok(contact.floor(seam,seam[0],seam[2])!==undefined)
      const lateral=hz===15?.105:-.105,up=hz===15?.066:1.146
      const start=siiliWorld([48.5,0,1.146+lateral]),f=ground.surface(start[0],start[2])
      assert.ok(!f.blocked&&!f.missing)
      const p={x:start[0],y:f.y,z:start[2],bearing:1.74,pitch:.16}
      const at=():Point=>[p.x,p.y,p.z]
      const cross:string[]=[]
      function go(s:number,d:number){
        const [x,,z]=siiliWorld([s,0,d]),n=Math.ceil(Math.hypot(p.x-x,p.z-z)*hz/1.82)
        for(let i=n;i>0;i--){
          const from=at()
          assert.ok(walk.move(p,(x-p.x)/i,(z-p.z)/i),siiliLocal(from)+' to '+[s,d]+' '+model.probe.debug())
          for(const [name,door] of [['A',siiliAThreshold()],['B',siiliBThreshold()]] as const){
            // The game asks for a way in on the street only, and for a way out inside only.
            const entering=!cross.at(-1)?.startsWith('in ')
            if(crossedStreetPortal(door,from,at(),entering))cross.push((entering?'in ':'out ')+name)
          }
        }
      }
      function ride(){
        const before=at()
        assert.ok(contact.interaction?.(before,true)?.handled)
        for(let i=0;i<12*hz;i++){
          const prev=p.y
          walk.step(p,{},1/hz)
          assert.ok(Math.abs(p.y-prev)<1.17/hz)
          if(siiliLocal(before)[2]<0)assert.equal(model.lift.cab.position.y,p.y)
          assert.equal(p.x,before[0]);assert.equal(p.z,before[2])
          assert.equal(p.bearing,1.74);assert.equal(p.pitch,.16)
        }
      }
      function belt(direction:1|-1){
        const [s,,d]=siiliLocal(at())
        for(let i=0;i<23*hz;i++){
          model.update(i/hz)
          walk.step(p,{},1/hz)
        }
        const [end,,side]=siiliLocal(at())
        assert.ok((end-s)*direction>10,'carry from '+s+' to '+end)
        assert.ok(Math.abs(side-d)<.003)
      }
      go(44,1.146+lateral)
      go(44,5.93)
      assert.ok(contact.obstructed(at(),siiliWorld([45.37,levels.a,5.93])))
      go(42.54,5.93)
      assert.ok(contact.obstructed(at(),siiliWorld([41.37,levels.a,5.93])))
      go(44,9.3);go(44,1.146+lateral)
      assert.ok(contact.obstructed(at(),siiliWorld([44,levels.a,-3])))
      go(42.4,up+lateral);go(41,up+lateral);belt(-1)
      go(28,up+lateral);go(22,.7);go(9,.72);go(-.91,.16)
      assert.ok(Math.abs(p.y-levels.platform)<.02)
      const island=(x:number,z:number)=>siiliWorld([x,levels.platform,z])
      assert.ok(contact.obstructed(island(-60.5,-1),island(-60.5,1.3)))
      for(const z of [-.92,1.24])assert.ok(!contact.obstructed(island(-61,z),island(-58,z)))
      go(8.52+lateral,.46)
      assert.equal(contact.interaction?.(at())?.label,'Call lift')
      assert.ok(contact.obstructed(at(),siiliWorld([8.52+lateral,levels.platform,-1.28])))
      ride()
      assert.ok(Math.abs(p.y-levels.platform)<.02)
      go(8.52+lateral,-1.28+lateral);ride()
      assert.equal(p.y,levels.b)
      go(11.9,-1.28+lateral)
      go(12.1,9.79)
      const foot=siiliWorld([12.1,0,10.36]),pavement=ground.surface(foot[0],foot[2])
      assert.ok(!pavement.blocked&&Math.abs(p.y-pavement.y)<.12)
      go(11.9,-1.28+lateral)
      go(8.52+lateral,-1.28+lateral);ride()
      assert.equal(p.y,levels.platform)
      go(8.52+lateral,.72);go(-.91,.16);go(19,.74)
      go(27,2.226+lateral);go(30.6,2.226+lateral);belt(1)
      go(42.3,2.226+lateral);go(45,1.146+lateral);go(48.5,1.146+lateral)
      assert.deepEqual(cross,['in A','out B','in B','out A'])
      assert.ok(Math.abs(p.y-f.y)<.15)
      model.dispose()
    }
  }finally{restore()}
})

test('Siilitie keeps the glass wings and cycle shelter obstacles out of the street approaches',()=>{
  const model=withStationCanvas(()=>createSiilitieStudy('light'))
  try{
    const blocked=(s:number,z:number)=>model.streetBlocked(
      siiliWorld([s,(s>35?siiliSillY:siiliApronY)(s,z,levels),z]))
    for(const [s,z] of [[45.97,-.21],[45.97,2.52],[45.97,2.04],[10.45,-.49],[10.45,3.01],
      [18.41,1.93],[15.2,3.4],[15.26,6.11],[27.49,-4],[47.06,-1.524]])assert.ok(blocked(s,z),[s,z].join())
    for(const side of [-1,1]){
      for(let s=45.6;s<48.8;s+=.065)assert.ok(!blocked(s,1.146+side*.66))
      for(let s=10.16;s<12;s+=.065)assert.ok(!blocked(s,-1.268+side*.48))
      for(let z=-8;z<9.5;z+=.065)assert.ok(!blocked(12+side*.61,z))
    }
  }finally{model.dispose()}
})

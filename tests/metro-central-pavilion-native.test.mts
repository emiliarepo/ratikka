import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene} from 'three'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {centralStreetStation} from '../web/stations/metro/central/street-runtime.js'
import {centralPavilionNativeOrigin} from '../web/stations/metro/central/railway-native-depth.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const build=(openL=true)=>new StreetPortals(
  createCentralStreetPortals('light',true,true,false,false,false,true,false,openL),
  new Set([centralStreetStation]),new Set(['12-0']))

test('only separate physical K and L crossings on the mounted shared K1/A component can keep original Stage',()=>{
  const registry=build(),single=build(false),stage=new Scene(),foreign=new Scene()
  const at=(l:string)=>registry.doors.find(d=>d.label===l)!
  const k=at('K'),l=at('L'),a=at('A'),b=at('B'),o=at('O')
  try{
    registry.components.forEach(p=>stage.add(p.group))
    assert.notDeepEqual(k.threshold.point,l.threshold.point)
    assert.equal(k.group,l.group)
    assert.equal(k.contact,l.contact)
    assert.notEqual(a.contact,k.contact)
    const pick=(id:string,street=true)=>centralPavilionNativeOrigin(stage,registry.doors,id,street)
    for(const d of [k,l]){
      assert.ok(pick(d.entrance)===d,d.label+" exact native owner")
      assert.equal(pick(d.entrance,false),undefined,'menu/Continue is not a witnessed threshold')
      const {point:[x0,y0,z0],outward:h}=d.threshold,s=Math.sin(h),t=-Math.cos(h)
      // Test the visible stone flight instead of the centre handrail.
      const offset=-.86,x=x0-offset*t,z=z0+offset*s
      const to:Point=[x-.055*s,y0,z-.055*t]
      const y=d.contact.floor(to,to[0],to[2])
      assert.ok(y!==undefined,d.label+' stone flight has no support')
      const p={x:to[0],y,z:to[2],bearing:.76,pitch:-.33}
      const before:Point=[x+.055*s,y0,z+.055*t]
      assert.equal(registry.crossing(before,p,true)?.entrance,d.entrance,d.label+' physical handoff')
      assert.equal(registry.crossing([before[0],y+1,before[2]],{...p,y:y+1},true),undefined)
      assert.equal(registry.crossing([before[0]+5,before[1],before[2]],p,true),undefined)
    }
    for(const d of [a,b,o])assert.equal(pick(d.entrance),undefined,d.label)
    foreign.add(k.group)
    assert.equal(pick(k.entrance),undefined)
    stage.add(k.group)
    assert.equal(centralPavilionNativeOrigin(stage,[...registry.doors,l],k.entrance,true),undefined,'ambiguous leaf')
    assert.equal(centralPavilionNativeOrigin(stage,registry.doors.map(d=>d===k?{...d}:d),l.entrance,true),undefined,'copy without physical source identity')
    stage.remove(a.group)
    assert.equal(pick(l.entrance),undefined,'the actual upper A continuation is required')
    single.components.forEach(p=>foreign.add(p.group))
    assert.equal(centralPavilionNativeOrigin(foreign,single.doors,k.entrance,true),undefined,'no substitute sibling in older K-only fixture')
  }finally{for(const r of [registry,single])r.components.forEach(d=>d.dispose())}
})


test('shared doors animate once at either end and resume on the current clock',()=>{
  const base=build().doors[0],ticks:number[]=[]
  const door=(x:number)=>({...base,streetStart:undefined,entrance:'test'+x,threshold:{...base.threshold,point:[x,0,0] as Point},
    update(clock:number){ticks.push(clock)}})
  const registry=new StreetPortals([door(0),door(1000)],new Set([base.station]),new Set([base.surfaceKey]))
  for(const [x,clock] of [[0,1],[500,2],[4000,3],[1000,90]])registry.animateNearby({x,z:0},clock)
  assert.deepEqual(ticks,[1,2,90])
})

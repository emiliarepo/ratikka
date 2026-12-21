import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync as gunzip} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene} from 'three'
import {joinStationContact,StreetPortals} from '../web/metro/access/street-portal.js'
import {centralBankContains,createMappedCentralBank} from '../web/metro/central/mapped-bank.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {centralPavilionDoors,centralStreetStation} from '../web/metro/central/street-runtime.js'
import {centralOwnedNativeOrigin,centralPavilionNativeOrigin} from '../web/metro/central/railway-native-depth.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import type {Point} from '../web/metro/stations/frame.js'

const archive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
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
      assert.equal(centralOwnedNativeOrigin(stage,registry.doors,d),false,'no new renderer role in neutral source')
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
    assert.equal(centralOwnedNativeOrigin(stage,registry.doors,{...k}),false)
    stage.remove(a.group)
    assert.equal(pick(l.entrance),undefined,'the actual upper A continuation is required')
    single.components.forEach(p=>foreign.add(p.group))
    assert.equal(centralPavilionNativeOrigin(foreign,single.doors,k.entrance,true),undefined,'no substitute sibling in older K-only fixture')
  }finally{for(const r of [registry,single])r.components.forEach(d=>d.dispose())}
})

const saved=process.env.RATIKKA_CENTRAL_ARCHIVE
interface Mark {name:string;point:Point;radius:number;heightTolerance:number}
function walk(j:MetroJourney,marks:Mark[],hz:number){
  const p=j.person
  let steps=0
  for(const {name,point:[x,y,z],radius,heightTolerance} of marks){
    // Same body-contact dispatch as MetroJourney itself. Movement steps
    // are bounded by road-walk speed; no reseeding between waypoints.
    for(let phase=0;;phase++){
      const dx=x-p.x,dz=z-p.z,left=Math.hypot(dx,dz)
      // Finish close to the route markers; the saved ref radius describes
      // the browser's allowed motion error, not a need to hug one side.
      if(left<=.026)break
      const d=Math.min(2.15/hz,left),before=p.y
      assert.ok(phase<120*hz&&j.move(p,dx*d/left,dz*d/left),
        name+' blocked at '+JSON.stringify({x:p.x,y:p.y,z:p.z,left,radius}))
      assert.ok(Math.abs(p.y-before)<.19,name+' unexpected vertical handoff')
      assert.equal(p.bearing,.73);assert.equal(p.pitch,-.19)
      steps++
    }
    assert.ok(Math.abs(p.y-y)<=heightTolerance,name+' '+p.y+' vs '+y)
  }
  return steps
}

test('same exact station path: K and L each join the real A west bank and original island at two body-step rates',{skip:!saved},()=>{
  assert.equal(createHash('sha256').update(read(join(saved!,'release.json'))).digest('hex'),archive)
  const service=metroService(JSON.parse(gunzip(read(join(saved!,'city','metro.rc'))).toString()))
  const index=service.routes[0].stations.findIndex(s=>s.id===centralStreetStation)
  assert.ok(index>=0)
  const station=service.routes[0].stations[index]
  assert.equal(station.platform[0][1],-22)
  const registry=build(),bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const doorComponents=registry.componentsAt(centralStreetStation)
  const contact=[...doorComponents].reverse().reduce((walk,d)=>joinStationContact(d.contact,walk),bank.contact)
  const contains=(p:Point)=>centralBankContains(p)||doorComponents.some(d=>d.contains(p))
  try{
    // Nearby present-day K1 coordinates do not become a fictitious direct
    // staircase to the Compass floor. This is outside the lower west hall.
    const at:[number,number,number]=[-259.71,-4.2,-61.89]
    assert.equal(contains(at),false)
    assert.equal(contact.floor(at,at[0],at[2]),undefined)
    for(const l of ['K','L'] as const){
      const profile:Mark[]=JSON.parse(read(new URL('../qa/central-asematunneli-'+l.toLowerCase()+'-waypoints.json',import.meta.url),'utf-8'))
      const island=profile.findIndex(w=>w.name==='platform')
      assert.ok(island>10)
      const after=profile.findIndex(w=>w.name==='return-'+profile[0].name)
      assert.ok(after>island)
      for(const hz of [15,60]){
        const j=new MetroJourney(service,[],undefined,new Map([[station.id,{contact,contains}]]))
        j.start({mode:'walk',time:36000,direction:0,index,entrance:centralPavilionDoors[l]})
        const [x,y,z]=profile[0].point
        const initial=contact.floor([x,y,z],x,z)
        assert.ok(initial!==undefined)
        Object.assign(j.person,{x,y:initial,z,bearing:.73,pitch:-.19})
        const inward=walk(j,profile.slice(1,island+1),hz)
        assert.ok(j.nativePlatformFoot(0,index,[j.person.x,j.person.y,j.person.z]))
        const outward=walk(j,profile.slice(island+1,after+1),hz)
        assert.ok(inward>450&&outward>450)
        assert.equal(j.station,station)
      }
    }
  }finally{bank.dispose();registry.components.forEach(d=>d.dispose())}
})

test('shared doors animate once at either end and resume on the current clock',()=>{
  const base=build().doors[0],ticks:number[]=[]
  const door=(x:number)=>({...base,streetStart:undefined,entrance:'test'+x,threshold:{...base.threshold,point:[x,0,0] as Point},
    update(clock:number){ticks.push(clock)}})
  const registry=new StreetPortals([door(0),door(1000)],new Set([base.station]),new Set([base.surfaceKey]))
  for(const [x,clock] of [[0,1],[500,2],[4000,3],[1000,90]])registry.animateNearby({x,z:0},clock)
  assert.deepEqual(ticks,[1,2,90])
})

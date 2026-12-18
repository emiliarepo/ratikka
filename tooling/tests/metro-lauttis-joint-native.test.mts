import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Scene} from 'three'
import {createLauttasaariStreet,lauttisBankDryAt,otavantieMain} from '../web/metro/west/lauttasaari-street.js'
import {createOtavantieIncline,otavantieInclineDryAt,otavantieInclineSeaCut,otavantieIncline} from '../web/metro/west/lauttasaari-incline-b.js'
import {lauttaBInclineArchive as exact,lauttaBEntrance,lauttisUpperWest,lauttisUpperEast,
  localLauttaBIncline,localLauttisMallNative,localLauttisJointNative,lauttisJointNativeOrigin,
  lauttaBNativeOrigin,lauttisMallNativeOrigin} from '../web/metro/west/lauttasaari-b-admission.js'
import {crossedStreetPortal,streetPortalSupport} from '../web/metro/access/street-portal.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import {displaceCarrier,StationWalkSurface} from '../web/metro/access/walk-surface.js'


const mall='?qa&lauttasaari-street&lauttis-upper-qa',incline='?qa&lauttasaari-street&lauttasaari-incline-b'
const joined='?qa&lauttasaari-street&lauttis-joint-b-qa',conflict='&lauttis-continue-qa'
const local='127.0.0.1'
const station:Station={id:'1000118',fi:'Lauttasaari',sv:'Drumsö',entrances:[],platform:[
  [-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],[-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267],
]}
test('both standalone proofs stay unchanged; a joined fixture cannot borrow one profile or a public URL',()=>{
  assert(localLauttaBIncline(exact,local,incline))
  assert(localLauttisMallNative(exact,local,mall))
  assert(localLauttisJointNative(exact,local,joined))
  assert(localLauttisJointNative(exact,local,joined+conflict),'negative Continue must not disable physical gameplay')
  assert(!localLauttisJointNative(exact,'ratikka.emiliarepo.dev',joined))
  assert(!localLauttisJointNative(undefined,local,joined))
  for(const q of [joined+'&lauttis-upper-qa',joined+'&lauttasaari-incline-b',joined+'&lauttis-upper-qa&lauttasaari-incline-b',
      joined.replace('qa&',''),mall,incline,mall+'&lauttasaari-incline-b']){
    assert(!localLauttisJointNative(exact,local,q))
  }
  for(const q of [joined,joined+'&lauttis-upper-qa',joined+'&lauttasaari-incline-b']){
    assert(!localLauttaBIncline(exact,local,q))
    assert(!localLauttisMallNative(exact,local,q))
  }
})

test('only three original threshold leaves can claim the mounted joined B room and matching carrier',()=>{
  const {a,b}=createLauttasaariStreet('high',station,true,true,true)
  const scene=new Scene(),other=new Scene(),doors=[a.portal,b.portal,...b.mallPortals]
  try{
    scene.add(a.portal.group,b.portal.group)
    assert.equal(b.mallPortals.length,2)
    assert(b.portal.contact.advanceCarrier)
    for(const id of [lauttaBEntrance,lauttisUpperWest,lauttisUpperEast]){
      const d=doors.find(d=>d.entrance===id)!
      assert(lauttisJointNativeOrigin(scene,doors,id,true),id)
      assert(!lauttisJointNativeOrigin(scene,doors,id,false))
      assert(!lauttisJointNativeOrigin(other,doors,id,true))
      assert(!lauttisJointNativeOrigin(scene,[...doors,d],id,true))
      assert(!lauttisJointNativeOrigin(scene,doors.slice(0,-1),id,true))
      const foreign=new Group();scene.add(foreign)
      assert(!lauttisJointNativeOrigin(scene,doors.map(q=>q===d?{...q,group:foreign}:q),id,true))
      assert(!lauttisJointNativeOrigin(scene,doors.map(q=>q===d?{...q,contact:{...q.contact}}:q),id,true))
      const {point:[x,y,z],outward:o}=d.threshold,at=(m:number):Point=>[x+m*Math.sin(o),y,z-m*Math.cos(o)]
      const crossing=at(-.26)
      assert(crossedStreetPortal(d.threshold,at(.25),crossing,true))
      assert(crossedStreetPortal(d.threshold,crossing,at(.25),false))
      assert(streetPortalSupport(d.contact,{x:crossing[0],y:crossing[1],z:crossing[2],bearing:o+Math.PI,pitch:0}))
      assert(!crossedStreetPortal(d.threshold,[at(.25)[0],y+1,at(.25)[2]],crossing,true))
    }
    assert(!lauttisJointNativeOrigin(scene,doors,a.portal.entrance,true))
    assert(!lauttisJointNativeOrigin(scene,doors,'Otavantie',true))
    assert(lauttaBNativeOrigin(scene,b.portal,true))
    assert(!lauttisMallNativeOrigin(scene,doors,lauttisUpperWest,true),'joined mount cannot borrow standalone claim')
  }finally{a.portal.dispose();b.portal.dispose()}
})

test('both existing sea masks are independent and the qualified head fit is retained without additional tiles',()=>{
  const m=createLauttasaariStreet('high',station,true,false,true)
  const i=createLauttasaariStreet('high',station,false,true)
  const both=createLauttasaariStreet('high',station,true,true,true)
  try{
    const bank=m.b.portal.seaCut!(),lift=i.b.portal.seaCut!(),joint=both.b.portal.seaCut!()
    assert.equal(lift,otavantieInclineSeaCut())
    assert.equal(joint,lift+bank)
    assert.equal(joint.split('vec2 bBank').length,2)
    assert.equal(joint.split('vec2 bLift').length,2)
    for(let t=0;t<=1;t+=.01){
      const s=otavantieMain.run*t
      const [x,y,z]=otavantieMain.xyz(s)
      if(lauttisBankDryAt(x,y+.1,z))assert(!otavantieInclineDryAt(x,y+.1,z))
      const [a,b]=[otavantieIncline.head,otavantieIncline.toe]
      const p=a.map((v,j)=>v+(b[j]-v)*t) as Point
      if(otavantieInclineDryAt(p[0],p[1]+.1,p[2]))assert(!lauttisBankDryAt(p[0],p[1]+.1,p[2]))
    }
    for(const x of [-4032,-3840,-3648,-3456])for(const z of [768,960,1152]){
      const a=m.b.portal.terrainCut(x,z,192),b=both.b.portal.terrainCut(x,z,192)
      assert.equal(a.includes('bShaftAir'),b.includes('bShaftAir'))
      assert.equal(a.includes('bSkirtN'),b.includes('bSkirtN'))
      assert.equal(m.a.portal.terrainCut(x,z,192),both.a.portal.terrainCut(x,z,192))
    }
  }finally{for(const c of [m,i,both]){c.a.portal.dispose();c.b.portal.dispose()}}
})

test('closed Otavantie shutter must block the old straight target; the real side landing still fits normal feet',()=>{
  const y=4.690000057220459,fromBrowser:Point=[-3642.9645644082393,y,1121.143232918426]
  const old:Point=[-3643.09,y,1121.15]
  const sampledBankHead:Point=[-3639.6730327994155,y,1125.1451834963095]
  const side:Point[]=[[-3642.1,y,1122.8],[-3641.5,y,1120.125],[-3642.3,y,1117.7],[-3644.04,y,1116.15]]
  for(const hz of [15,30,60]){
    const rooms=createLauttasaariStreet(hz===30?'light':'high',station,true,true,true)
    const joint=rooms.b.portal.contact,lift=createOtavantieIncline()
    try{
      for(const contact of [joint,lift.contact]){
        const p={x:otavantieIncline.head[0],y:otavantieIncline.head[1],
          z:otavantieIncline.head[2],bearing:1.2,pitch:.1}
        assert(contact.interaction?.([p.x,p.y,p.z],true)?.handled)
        for(let n=0;n<65*hz;n++)displaceCarrier(contact,p,1/hz)
        assert(Math.abs(p.y+25)<.001)
        assert.equal(contact.interaction?.(fromBrowser)?.label,'Call inclined lift')
        assert(contact.obstructed(fromBrowser,old),'a closed physical shutter is not invisible floor failure')
      }
      assert(!joint.obstructed(fromBrowser,side[0]))
      for(const seed of [sampledBankHead,fromBrowser])for(const lateral of [-.165,0,.165]){
        const p={x:seed[0],y:seed[1],z:seed[2],bearing:0,pitch:.17}
        const w=new StationWalkSurface(joint,{x:0,z:0})
        // From the recorded blocked pose first release the shutter by
        // stepping outward, then join the same right-side public bypass.
        // The ordinary bank approach does not start inside this corner.
        const recovery:Point=[-3642.52,y,1121.004]
        for(const q of seed===fromBrowser?[recovery,...side]:side){
          let n=0
          const x=q[0]+(q===recovery?0:lateral),z=q[2]
          while(n++<12*hz){
            const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
            if(d<.095)break
            p.bearing=Math.atan2(dx,-dz)
            const before=[p.x,p.y,p.z],bearing=p.bearing
            w.step(p,{forward:Math.min(1,Math.max(.36,d/.32))},1/hz)
            assert.equal(p.bearing,bearing)
            assert.equal(p.pitch,.17)
            assert(Math.abs(p.y-y)<.004)
            assert(Math.hypot(p.x-before[0],p.z-before[2])<=2.201/hz+.0001)
          }
          assert(n<=12*hz,JSON.stringify({hz,seed,lateral,q,p}))
        }
      }
    }finally{rooms.a.portal.dispose();rooms.b.portal.dispose();lift.dispose()}
  }
})

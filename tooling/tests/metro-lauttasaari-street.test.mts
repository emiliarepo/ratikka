import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {crossedStreetPortal,StreetPortals} from '../web/metro/access/street-portal.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {createLauttasaariStreet,gyldenUpper as U,gyldenLower as L,otavantieMain as B,lauttisLink as M,
  gyldenDoor,otavantieDoor,localLauttasaariStreet} from '../web/metro/west/lauttasaari-street.js'
import {stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

const station:Station={id:'1000118',fi:'Lauttasaari',sv:'Drumsö',entrances:[],platform:[
  [-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],[-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267],
]}
const pose=([x,y,z]:Point)=>({x,y,z,bearing:0,pitch:.13})
function flight(f:typeof U,i:number){
  const d=f.lanesC[i]
  return [f.xyz(f.run+1.17,d),...Array.from({length:Math.ceil(f.run/2)+1},(_,j)=>f.xyz(Math.max(0,f.run-2*j),d)),f.xyz(-.9,d)]
}
for(const quality of ['light','high'] as const)for(const hz of [15,60]){
  test(`Both separate public entrances preserve movement to the packed island and back: ${quality}, ${hz} Hz`,()=>{
    const built=createLauttasaariStreet(quality,station)
    const dt=1/hz,lowerGrade=L.xyz(3)[1]-L.xyz(2)[1]
    try{
      for(const {portal,join} of [built.a,built.b])for(const reverse of [false,true]){
        const {point:[x,y,z],outward}=portal.threshold,west=portal.entrance===gyldenDoor,i=reverse?0:2
        const near=(d:number):Point=>[x+d*Math.sin(outward),y,z-d*Math.cos(outward)]
        assert(crossedStreetPortal(portal.threshold,near(.2),near(-.2),true))
        assert(crossedStreetPortal(portal.threshold,near(-.2),near(.2),false))
        assert(!crossedStreetPortal(portal.threshold,near(1.6),near(-1.6),true))
        assert(!crossedStreetPortal(portal.threshold,[x+.2,y+1,z],[x-.2,y+1,z],true))
        const pts:Point[]=west?[
          near(.9),near(-.52),[-3849.35,3.53,1225.45],[-3852.65,3.53,1224.2],...flight(U,i),
          [-3850.62,-5.47,1190.07],[-3845.52,-5.47,1190.44],[-3840.93,-5.47,1191.35],...flight(L,i),
          [-3808.8,-25,1180.9],L.xyz(-10.95,0),join,
        ]:[near(.9),near(-.52),[-3644.21,4.69,1112.12],[-3644.04,4.69,1116.15],[-3643.09,4.69,1121.15],
          B.xyz(B.run+4.9,B.lanesC[i]),...flight(B,i),[-3695.884,-25,1146.106],B.xyz(-10.3,0),join]
        if(reverse)pts.reverse()
        const p=pose(pts[0]),walker=new StationWalkSurface(portal.contact,{x:0,z:0})
        let frames=0
        for(const q of pts.slice(1)){
          for(let tick=0;tick<14*hz;tick++){
            const dx=q[0]-p.x,dz=q[2]-p.z,d=Math.hypot(dx,dz)
            if(d<.117){assert.ok(Math.abs(p.y-q[1])<.13,JSON.stringify({p,q}));break}
            assert(tick<14*hz-1,JSON.stringify({p,q,which:portal.label,reverse}))
            p.bearing=Math.atan2(dx,-dz)
            portal.update(frames*dt);frames++
            const old={...p}
            walker.step(p,{forward:Math.min(1,Math.max(.36,d/.32))},dt)
            assert.equal(p.pitch,.13)
            assert.equal(p.bearing,old.bearing)
            assert.ok(Math.hypot(p.x-old.x,p.z-old.z)<.204)
            const onLower=west&&p.y<L.high[1]&&p.y>L.low[1]
            const limit=onLower?lowerGrade*Math.hypot(p.x-old.x,p.z-old.z)+.0001:.146
            assert.ok(Math.abs(p.y-old.y)<=limit)
          }
        }
        assert.ok(frames>480)
      }
    }finally{built.a.portal.dispose();built.b.portal.dispose()}
  })
}

test('Modeled bank feet, handed turns, and soffits agree with actual playable depth',()=>{
  const {a,b}=createLauttasaariStreet('light',station)
  try{
    assert.equal(a.portal.entrance,gyldenDoor);assert.equal(b.portal.entrance,otavantieDoor)
    assert.ok(Math.abs(U.run-27.07)<.11&&Math.abs(L.run-25.47)<.12&&Math.abs(B.run-55.39)<.12)
    assert.ok(Math.abs((U.u[0]*L.u[0]+U.u[1]*L.u[1]))<.52)
    assert.equal(U.low[1],L.high[1]);assert.equal(L.low[1],B.low[1]);assert.ok(M.high[1]>B.high[1])
    const bankTests=[[a,U],[a,L],[b,B],[b,M]] as const
    for(const [door,f] of bankTests)for(const s of [1.05,2.3,f.run*.5-.001,f.run*.5+.001,f.run-1.3])for(const d of f.lanesC){
      const p=f.xyz(s,d)
      for(const t of [0,.13,.37,.7]){
        door.portal.update(t)
        assert.ok(Math.abs(door.probe.renderedFloor(p,p[0],p[2])!-p[1])<.205,JSON.stringify({p,t,f:f.run}))
        assert.ok(Math.abs(door.portal.contact.floor(p,p[0],p[2])!-p[1])<1e-6)
      }
      assert.ok(door.portal.contains(p))
      if(f!==M&&s<f.run-1.3)assert.equal(door.portal.streetSight?.(p),false)
    }
    const island=stationFrame(station)
    for(const it of [a,b]){
      const f=it===a?U:B
      for(const d of f.lanesC){
        const p=f.xyz(f.run-.002,d),q=f.xyz(f.run+.003,d)
        assert(it.portal.contains(p)&&it.portal.contains(q))
        assert(Math.abs(it.portal.contact.floor(q,p[0],p[2])!-p[1])<.008)
      }
      // Last owned actor position from either side still supports a complete
      // physical foot-circle on the unchanged boarding deck.
      for(const t of [1.21,1.42,1.57,1.69]){
        const p=island.world([it===a?.96+t:island.length-.96-t,0,0])
        assert(it.portal.contains(p))
        assert.equal(it.portal.contact.floor(p,p[0],p[2]),-25)
      }
      const opening=it.portal.stationRoomCut!(),perturb=(p:Point)=>new Vector3(p[0],p[1]+1,p[2]);
      // Each affects only its room end; no single corridor punch spanning the island.
      assert(opening.every(n=>n.distanceToPoint(perturb(it.join))<0))
      assert(opening.some(n=>n.distanceToPoint(perturb(it===a?b.join:a.join))>=0))
      assert(opening.some(n=>n.distanceToPoint(new Vector3(...it.join))>=0))
    }
  }finally{a.portal.dispose();b.portal.dispose()}
  assert(localLauttasaariStreet('127.0.0.1','?qa&lauttasaari-street'))
  assert(!localLauttasaariStreet('ratikka.emiliarepo.dev','?qa&lauttasaari-street'))
})

for(const [quality,hz] of [['light',60],['high',15]] as const){
  test(`Physical Lauttis west/east paths both enter the B hall: ${quality}, ${hz} Hz`,()=>{
    const {a,b}=createLauttasaariStreet(quality,station,true)
    const registry=new StreetPortals([a.portal,b.portal,...b.mallPortals],new Set([station.id]),new Set(['12-0']))
    try{
      assert.equal(registry.doors.length,4)
      assert.equal(registry.componentsAt(station.id).length,2)
      assert(!registry.doors.some(p=>p.entrance==='n14431253795'))
      for(const [index,door] of b.mallPortals.entries())for(const reverse of [false,true]){
        const {point:[x,y,z],outward}=door.threshold,d=M.lanesC[reverse?0:1]
        const at=(r:number):Point=>[x+r*Math.sin(outward),y,z-r*Math.cos(outward)]
        assert(crossedStreetPortal(door.threshold,at(.2),at(-.2),true))
        assert(crossedStreetPortal(door.threshold,at(-.2),at(.2),false))
        const gallery:Point[]=index?[[-3590.262,y,1092.837],[-3608.617,y,1096.916]]:[[-3628.873,y,1093.258]]
        const route:Point[]=[at(.86),at(-.52),...gallery,[-3611.622,y,1097.256],[-3612.219,y,1099.137],
          M.xyz(M.run+1.17,d),M.xyz(M.run-.92,d),M.xyz(M.run*.5,d),M.xyz(.92,d),M.xyz(-1.1,d),
          [-3625.89,4.69,1101.397],[-3633.811,4.69,1102.731],[-3638.029,4.69,1108.06],[-3643.848,4.69,1110.701]]
        if(reverse)route.reverse()
        const walker=new StationWalkSurface(door.contact,{x:0,z:0}),p=pose(route[0])
        let frames=0
        for(const q of route.slice(1))for(let i=0;i<hz*18;i++){
          const dx=q[0]-p.x,dz=q[2]-p.z,d=Math.hypot(dx,dz)
          if(d<.117&&Math.abs(q[1]-p.y)<.2)break
          assert.ok(i<hz*18-1,JSON.stringify({door:door.entrance,p,q}))
          p.bearing=Math.atan2(dx,-dz)
          const previous={...p}
          door.update(frames++/hz)
          walker.step(p,{forward:Math.min(1,Math.max(.36,d/.32))},1/hz)
          assert.equal(p.pitch,previous.pitch)
          assert.ok(Math.hypot(p.x-previous.x,p.z-previous.z)<.211)
        }
        assert(frames>330)
      }
    }finally{a.portal.dispose();b.portal.dispose()}
    const main=createLauttasaariStreet(quality,station)
    try{assert.deepEqual(main.b.mallPortals,[])}finally{main.a.portal.dispose();main.b.portal.dispose()}
  })
}

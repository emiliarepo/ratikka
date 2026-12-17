import {PassageWalk} from '../web/metro/passage/walk.js'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readMetro } from '../web/metro/data.js'
import { accessPoints } from '../web/metro/entrances/index.js'
import { passage } from '../web/metro/passage/index.js'
import { platformFor, stationFrame } from '../web/metro/stations/frame.js'

type Location = {x:number; z:number}
const side = (a:Location,b:Location,c:Location) => (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)

function checkOutline({sample,length}:{sample:(s:number,d:number)=>Location;length:number},width=1.8) {
  const count = Math.ceil(length/.12)
  const wall = (d:number) => Array.from({length:count+1},(_,i) => sample(length*i/count,d))
  const loop = [...wall(-width),...wall(width).reverse()]
  for (let i=0; i<loop.length; i++) {
    const a = loop[i], b = loop[(i+1)%loop.length]
    for (let j=i+2; j<loop.length; j++) {
      const c = loop[j], d = loop[(j+1)%loop.length]
      if (side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0)
        assert.fail('Passage boundary crosses itself at '+i+' and '+j)
    }
  }
}

const file = process.env.METRO_FILE ?? 'web/city/metro.rc'
test('walk every packed entrance to each deck and back',{skip:!existsSync(file)},async t => {
  const {stations} = readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString()))
  let paths = 0
  for (const station of stations) {
    for (const point of accessPoints([station])) {
      for (const deck of [0,1] as const) {
        if (deck && !station.platforms) continue
        paths++
        await t.test(station.fi+' '+point.entrance+' '+deck,() => {
          const layout = passage(station,point,deck)
          const {sample,length} = layout
          const platform = platformFor(station,deck)
          const goal = platform.entrances.find(e => e.id===point.entrance)!.landing
          const [cx,,cz] = stationFrame(platform).centre
          const a = sample(0), b = sample(length)
          const street=layout.harbour&&point.entrance===layout.harbour.b?layout.harbour.side(0):a
          assert.deepEqual([street.x,street.y,street.z,street.bearing],[point.x,point.y,point.z,point.bearing+Math.PI])
          if(layout.harbour&&point.entrance===layout.harbour.b){
            const h=layout.harbour,join=h.side(h.sideLength),same=sample(h.gateS,h.gateZ)
            assert.ok(Math.hypot(same.x-join.x,same.y-join.y,same.z-join.z)<1e-8)
            checkOutline({sample:h.side,length:h.sideLength},1.26)
          }
          assert.deepEqual([b.x,b.y,b.z],goal)
          assert.ok(Math.sin(b.bearing)*(cx-b.x)-Math.cos(b.bearing)*(cz-b.z)>0)
          checkOutline(layout)
          let previous = a, moving = 0
          const count = Math.ceil(length*20), step = length/count
          for (let i=1; i<=count; i++) {
            const s = i*step, p = sample(s), right = sample(s,.9), left = sample(s,-.9)
            assert.ok(Math.abs(Math.hypot(p.x-previous.x,p.z-previous.z)-step)<.00001)
            assert.ok(Math.abs(p.bearing-previous.bearing)<.016)
            assert.ok(Math.abs(p.y-previous.y)<.7*step)
            assert.ok((p.y-previous.y)*Math.sign(b.y-a.y)>=-1e-10)
            assert.ok(Math.abs(p.slope-(sample(s+.01).y-sample(s-.01).y)/.02)<.003)
            const maxHalf = layout.hall && s > layout.hall.start && s < layout.hall.end ? layout.hall.walkHalf : 1.54
            assert.ok(p.half>=1.38 && p.half<=maxHalf+1e-9)
            assert.ok(Math.abs((right.x-left.x)*Math.cos(p.bearing)+(right.z-left.z)*Math.sin(p.bearing)-1.8)<1e-9)
            assert.equal(right.carry,left.carry)
            if (s<=2 || s>=length-2) {
              assert.equal(p.carry,0)
              assert.equal(p.slope,0)
            }
            if (p.carry) {
              moving++
              assert.ok(p.carry>.5 && p.carry<.65)
              assert.ok(Math.abs(p.bearing-previous.bearing)<1e-9)
            } else if (point.entrance==='n2246154380' && s>layout.breaks[2] && s<layout.breaks[3]) {
              // Vilhonkatu is a static sloping pedestrian passage to the hall,
              // not the separate Opintoputki entrance.
              assert.ok(p.slope<0 && p.slope>-.13)
            } else assert.equal(p.slope,0)
            previous = p
          }
          assert.ok(moving>0)
        })
      }
    }
  }
  if (stations.length>=8) assert.equal(paths,new Map([[8,20],[9,22],[10,23],[11,27],[12,29]]).get(stations.length))
})


test('both lanes carry a stationary walker and both ends can be reached without a transfer button',
  {skip:!existsSync(file)},()=>{
    const {stations}=readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString()))
    for(const station of stations)for(const point of accessPoints([station])){
      for(const deck of [0,1] as const){
        if(deck&&!station.platforms)continue
        const route=passage(station,point,deck)
        for(const inbound of [true,false])for(const rate of [15,60]){
          const h=route.harbour,toB=h&&point.entrance===h.b
          const p={...(inbound&&toB?h.side(0):route.sample(inbound?0:route.length)),pitch:0}
          const yaw=route.sample(h?.gateS??0).bearing
          let junction='waiting'
          const walk=new PassageWalk(route,point.entrance,inbound,p)
          let rode=false
          const sign=inbound?1:-1
          for(let tick=0;!walk.reached&&tick<rate*200;tick++){
            for(let step=0;step<60/rate;step++){
              // At a physical junction, steer yourself into the shared
              // concourse or the signed B jamb instead of walking blind.
              if(h&&toB&&junction==='waiting'){
                if(inbound&&!walk.inSideCorridor&&walk.offset<.1){
                  p.bearing=yaw;junction='done'
                }else if(!inbound&&walk.s<=h.gateS+.04){
                  p.bearing=yaw+Math.PI/2;junction='done'
                }
              }
              const before={...p}
              walk.step(p,{forward:1},1/60)
              assert.ok(Math.hypot(p.x-before.x,p.y-before.y,p.z-before.z)<.09,JSON.stringify({station:station.fi,entrance:point.label,inbound,s:walk.s,offset:walk.offset,side:walk.inSideCorridor,before,p}))
              if(walk.inSideCorridor){
                assert.ok(Math.abs(walk.offset)<.953)
                continue
              }
              const q=route.sample(walk.s,walk.offset)
              assert.ok(Math.abs(walk.offset)<=q.half+.001)
              if(!q.carry)continue
              assert.ok(sign*walk.offset>=.26,station.fi+' divider')
              if(rode)continue
              rode=true
              for(let i=0;i<20;i++)walk.step(p,{},1/60)
              const start=walk.s
              for(let i=0;i<60;i++)walk.step(p,{},1/60)
              assert.ok(Math.abs((walk.s-start)*sign-q.carry)<.003,'moving steps')
            }
          }
          assert.ok(rode)
          assert.equal(walk.reached,inbound?'platform':'street')
          const end=!inbound&&toB?h.street(h.b):route.sample(inbound?route.length:0)
          assert.ok(Math.hypot(p.x-end.x,p.y-end.y,p.z-end.z)<.1)
          const back=new PassageWalk(route,point.entrance,!inbound,p)
          for(let i=0;i<40;i++)back.step(p,{forward:1},1/60)
          for(let i=0;i<60;i++)back.step(p,{forward:-1},1/60)
          assert.equal(back.reached,walk.reached,'can turn back before taking the belt')
        }
      }
    }
  })

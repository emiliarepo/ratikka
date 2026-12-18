import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep} from '../web/metro/access/walk-surface.js'
import {createHakaniemiNorthGeometry} from '../web/metro/east/hakaniemi-north-geometry.js'
import {hakaniemiNorthBank as flights,hakaniemiNorthFlightFit as profile} from '../web/metro/east/hakaniemi-north-fit.js'
import type {Point} from '../web/metro/stations/frame.js'

function samples(i:number,across=0){
  const p=profile(flights[i]),n=Math.ceil(p.run/.85)
  return Array.from({length:n+1},(_,k)=>p.frame(p.run*k/n,across))
}
function route(g:ReturnType<typeof createHakaniemiNorthGeometry>,label:'A'|'B'):Point[]{
  const i=label==='A'?0:1,start=g.doors[label].point
  return [start,...samples(i),[flights[i].to[0],.66,-1286.35],[205.6,.66,-1286.35],
    ...samples(2),[207.5,-16.6,-1235],[227,-16.6,-1235],
    ...samples(3),...samples(4),[226.1,-21,-1214.6]]
}
test('A and B support the whole walk on the same mesh, in either direction and render tier',()=>{
  for(const quality of ['light','high'] as const){
    const g=createHakaniemiNorthGeometry(quality)
    try{
      for(const label of ['A','B'] as const)for(const outbound of [false,true])for(const step of [.06,.14]){
        const path=route(g,label)
        if(outbound)path.reverse()
        const [x,y,z]=path[0]
        const p={x,y,z,bearing:1.72,pitch:-.14}
        for(const [k,end] of path.entries()){
          if(k===0)continue
          const start=path[k-1],count=Math.ceil(Math.hypot(end[0]-start[0],end[2]-start[2])/step)
          for(let i=1;i<=count;i++){
            const x=start[0]+(end[0]-start[0])*i/count,z=start[2]+(end[2]-start[2])*i/count
            const to=stationStep(g.contact,p,x,z)
            assert.ok(to,JSON.stringify({quality,label,outbound,step,waypoint:k,from:p,to:[x,z]}))
            assert.ok(Math.abs(to[1]-p.y)<.204)
            ;[p.x,p.y,p.z]=to
          }
        }
        const end=path.at(-1)!
        assert.ok(Math.hypot(end[0]-p.x,end[1]-p.y,end[2]-p.z)<.027)
        assert.equal(p.bearing,1.72)
        assert.equal(p.pitch,-.14)
      }
    }finally{g.dispose()}
  }
})
test('correct room does not invent upper-floor support or let you cross a balustrade',()=>{
  const g=createHakaniemiNorthGeometry('high')
  try{
    assert.equal(g.contact.floor([205.6,5.6,-1286.35],205.6,-1286.35),undefined)
    assert.equal(g.contact.floor([217,-21,-1059],217,-1059),undefined,'south pavilion is not part of the north component')
    const cut=profile(flights[2]),u=cut.run*.55,w=flights[2].halfWidth/3
    const a=cut.frame(u,w-.18),b=cut.frame(u,w+.18)
    assert.ok(g.contact.obstructed(a,b),'cannot walk through the separator from either side')
    assert.ok(g.contact.obstructed(b,a))
    const c=cut.frame(u,0)
    assert.ok(!g.contact.obstructed(c,cut.frame(u+.12,0)))
  }finally{g.dispose()}
})

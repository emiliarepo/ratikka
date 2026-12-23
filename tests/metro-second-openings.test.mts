import assert from 'node:assert/strict'
import {test} from 'node:test'
import {wholeMetro} from '../qa/metro_stations.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {root,skip} from './fixtures/baseline.mjs'

// Vuosaari A and Keilaniemi A and B have two openings on one line.
test('people walk in and out through both openings of a double front',{skip},async()=>{
  const {portals,ground,service,arrive,streets}=await wholeMetro(root),seen=new Set<string>()
  for(const {station,label,threshold} of portals.doors){
    const {point:[x,y,z],outward,halfWidth,secondOffset}=threshold,s=Math.sin(outward),c=Math.cos(outward)
    if(secondOffset===undefined)continue
    await streets([[x,y,z]],1)
    const {j}=arrive(station,0),fi=service.stations.find(q=>q.id===station)!.fi
    const out=(p:{x:number;z:number})=>(p.x-x)*s-(p.z-z)*c
    seen.add(fi+' '+label)
    for(const middle of [0,secondOffset])for(const aside of [-.6,0,.6])for(const step of [.022,.09]){
      const side=middle+aside*halfWidth,at=[fi,label,'opening',middle.toFixed(1),'side',side.toFixed(1),'step',step].join(' ')
      const u=x+1.5*s+side*c,v=z-1.5*c+side*s,p={x:u,y:ground.surface(u,v,y).y,z:v,bearing:0,pitch:0}
      /** One way until the door line is crossed or somebody is stuck. */
      function through(inbound:boolean){
        while(Math.abs(out(p))<2){
          const from:Point=[p.x,p.y,p.z],k=inbound?-step:step
          if(!(inbound?ground:j).move(p,k*s,-k*c))return false
          if(portals.crossing(from,p,inbound))return true
        }
        return false
      }
      assert.ok(through(true),at+': no way in')
      for(let k=0;k*step<.6;k++)assert.ok(j.move(p,-step*s,step*c),at+': stuck behind the door')
      assert.ok(through(false),at+': no way out')
      while(out(p)<1)assert.ok(ground.move(p,step*s,-step*c),at+': stuck on the street')
    }
  }
  assert.ok(seen.has('Vuosaari A')&&seen.size>1,[...seen].join())
})

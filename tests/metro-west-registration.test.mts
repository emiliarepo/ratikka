import assert from 'node:assert/strict'
import {test} from 'node:test'
import {packedEntrances} from '../qa/metro-matinkyla-entrances.mjs'
import {Ground} from '../web/town/ground/spatial.js'
import {westHall as matinkyla} from '../web/stations/metro/matinkyla/room.js'
import {westWorld} from '../web/stations/metro/matinkyla/west.js'
import {world} from '../web/stations/metro/niittykumpu/access.js'
import {westHall as niittykumpu} from '../web/stations/metro/niittykumpu/room.js'
import type {Entrance,Point,Station} from '../web/stations/parts/platforms/frame.js'
import {registeredWestHall as urheilupuisto} from '../web/stations/metro/urheilupuisto/index.js'

const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
const halls=[
  {id:'2000106',build:matinkyla,cab:westWorld([103.96,.28,19]),top:8.6},
  {id:'2000105',build:niittykumpu,cab:world([8.44,5],-2.45),top:4.25},
  {id:'2000104',build:urheilupuisto,cab:[-9218.514,-20,-545.67] as Point,top:3.74},
]

for(const {id,build,cab,top} of halls){
  const data=packedEntrances()
  const doors=data.stations.find(s=>s.id===id)!.entrances
  const points=data.points.filter(p=>p.station===id)
  const station:Station={id,fi:'',sv:'',platform:[],entrances:[]}
  for(const installed of [false,true])test(id+' hall crossings and lift with '+(installed?'packed':'empty')+' entrances',t=>{
    const entrances=installed?structuredClone(doors).reverse():[]
    const shell={...station,entrances}
    const room=build([shell],'light',ground)
    t.after(()=>room.dispose())
    if(installed)assert.equal(shell.entrances,entrances)
    assert.deepEqual(shell.entrances,installed?[...doors].reverse():doors)
    assert.deepEqual(room.points,points)
    for(const p of points)for(const inward of [true,false]){
      const dx=(inward?1:-1)*.1*Math.sin(p.bearing),dz=(inward?-1:1)*.1*Math.cos(p.bearing)
      const from:Point=[p.x+dx,p.y,p.z+dz],to={x:p.x-dx,y:p.y,z:p.z-dz}
      assert.equal(room.crossing(from,to,inward)?.id,p.entrance)
      assert.equal(room.crossing(from,to,!inward),undefined)
    }
    const {contact}=room.walk
    assert.equal(contact.interaction!(cab,true)?.handled,true)
    assert.equal(contact.advanceSupport!(cab,25),top)
    const upper:Point=[cab[0],top,cab[2]]
    assert.equal(contact.interaction!(upper,true)?.handled,true)
    assert.equal(contact.advanceSupport!(upper,25),cab[1])
  })

  test(id+' rejects corrupt hall records without replacing them',()=>{
    const [a,b]=doors
    const corrupt:Entrance[][]=[[a],[a,a],[a,b,b],[a,{...b,label:a.label}],[a,{...b,x:b.x+.001}],
      [a,{...b,landing:[0,0,0]}],[a,{...b,landings:[null,null]}]]
    for(const entrances of corrupt){
      const shell={...station,entrances}
      assert.throws(()=>build([shell],'light',ground))
      assert.equal(shell.entrances,entrances)
    }
  })
}

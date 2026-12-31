import assert from 'node:assert/strict'
import test from 'node:test'
import {Points} from '../web/core/survey.js'
import {passersOf} from '../web/life/answers/passers.js'
import {railsOf} from '../web/life/answers/rails.js'
import {settle,tracksNear} from '../web/life/winter/litter.js'
import type {Tram} from '../web/life/winter/wake.js'

const straight={pose:(s:number,_lateral:number,out:object)=>Object.assign(out,{x:s,y:0,z:0,tx:1,tz:0,bearing:0})}
const passing=passersOf({'1-0':straight} as unknown as Parameters<typeof passersOf>[0])
const tram=(s:number,speed:number):Tram=>({entry:{uid:1,key:'1-0',s,speed},train:{sections:[{length:14},{length:14}]}})
const eye={x:0,y:1.6,z:4}

test('a tram is a row of stiff pieces with one nose and one tail',()=>{
  const row=[...passing(eye,[],[tram(5,11)])].sort((a,b)=>b.x-a.x)
  assert.equal(row.length,3)
  assert.deepEqual(row.map(p=>[p.nose,p.tail]),[[true,false],[false,false],[false,true]])
  assert.ok(Math.abs(row[0].x+row[0].half-19)<1e-9&&Math.abs(row[2].x-row[2].half+9)<1e-9)
})
test('a tram that goes the other way leads with its other end',()=>{
  const nose=passing(eye,[],[tram(5,-11)]).find(p=>p.nose)
  assert.ok(nose&&nose.x<5&&nose.tx===-1&&nose.speed===11)
})
test('what stands, is far off or on another level stirs nothing',()=>{
  assert.equal(passing(eye,[],[tram(5,0)]).length,0)
  assert.equal(passing(eye,[],[tram(300,11)]).length,0)
  assert.equal(passing({...eye,y:14},[],[tram(5,11)]).length,0)
})
test('a car moves less air than a bus, and a bus less than a tram',()=>{
  const at={id:1,x:3,y:0,z:0,yaw:0,speed:9},bulk=(type:string)=>passing(eye,[{...at,type}] as unknown as Parameters<typeof passing>[1],[])[0].bulk
  assert.ok(bulk('car')<bulk('bus')&&bulk('bus')<passing(eye,[],[tram(5,11)])[0].bulk)
})
test('the rails around the eye are known to the metre, on its own level only',()=>{
  const line=(y:number,z:number)=>({points:Points.of(Array.from({length:400},(_,i)=>[i-200,y,z]))}),rails=railsOf({street:line(0,0),tunnel:line(-20,30)})
  rails.look(eye)
  assert.ok(rails.at(10,1.2)&&rails.at(-40,-1.2))
  assert.ok(!rails.at(10,3)&&!rails.at(10,30)&&!rails.at(150,0))
  rails.look({...eye,x:150})
  assert.ok(rails.at(150,0)&&!rails.at(-40,0))
})
test('leaves stay on a track beside a verge, but tyres take them from a street',()=>{
  // Asphalt with a verge from z=54 on.
  const dim=194,ground=Uint8Array.from({length:dim*dim},(_,i)=>Math.floor(i/dim)>54?1:7),tile={x:0,z:0,dim,factor:1,ground} as unknown as Parameters<typeof settle>[0]
  const share=(z:number,railed:boolean)=>{
    let kept=0,state=7
    const r=()=>(state=state*16807%2147483647)/2147483647
    for(let i=0;i<4000;i++){const at=settle(tile,50,z,r,()=>railed);if(at&&!at[2]&&at[1]===z)kept++}
    return kept/4000
  }
  assert.ok(share(51,true)>.33&&share(51,false)<.1)
  // In the middle of a wide street cars drive on the rails too.
  assert.equal(share(20,true),share(20,false))
})
test('the wind takes leaves to a track beside the tree, the near rails first, and to none that is far off',()=>{
  const railed=(_x:number,z:number)=>z>4&&z<7,near=tracksNear(100.3,.2,railed)
  assert.ok(near.length>30&&near.every(([x,z,far])=>railed(x,z)&&far<9))
  assert.ok(near[0][2]<4.6&&near.every(([,,far],i)=>!i||far>=near[i-1][2]))
  assert.equal(tracksNear(100.3,-8,railed).length,0)
})

import {Solids} from '../web/core/solids.js'
import {stepWalker} from '../web/core/stride.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial} from 'three'
import type {Berth} from '../web/rata/berths.js'
import {finish} from '../web/rata/ground-cuts.js'
import {status,timetabled,timeOf} from '../web/rata/departures.js'
import {furnish} from '../web/rata/platform-fittings.js'

const context=new Proxy({},{get:()=>()=>undefined,set:()=>true})
Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context})}})

// A straight track beside a platform from r 1.8 to 10.8, 200 m long.
const berth:Berth={key:'I-0',index:3,line:'I',name:'Malmi',sv:'Malm',track:'3',stop:0,side:1,to:['Lentoasema','Flygplatsen'],
  at:s=>({x:0,y:0,z:-s,tx:0,tz:-1})}
const deck=(x:number,z:number)=>x>=1.8&&x<=10.8&&Math.abs(z)<100?{y:.55,blocked:false,kind:'platform'}:null
function box(root:Group,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial())
  mesh.position.set(x,y,z)
  root.add(mesh)
}
const middle=6.3
const lit=(root:Group)=>finish(furnish([berth],root,deck,[]))
const filled=(f:ReturnType<typeof lit>)=>{
  let n=0
  for(let z=-100;z<100;z+=.1)if(f.blocked(middle,z))n++
  return n
}

test('an open platform gets furniture and lamp posts along its middle, clear of the edges',()=>{
  const f=lit(new Group())
  assert(f.batch.lamps.length>=6)
  assert(filled(f)>50)
  for(let z=-100;z<100;z+=.25)for(const x of [2.2,3.4,9.2,10.4])assert(!f.blocked(x,z))
  f.dispose()
})

test('a passenger goes round everything on the platform instead of stopping at it',()=>{
  const f=lit(new Group())
  const ground={rata:{standing:()=>f.standing},move(p:{x:number;z:number},dx:number,dz:number){
    if(f.blocked(p.x+dx,p.z+dz))return false
    p.x+=dx;p.z+=dz
    return true
  }}
  assert(f.standing.length>10)
  for(const hz of [60,120])for(const x of [middle,middle+.2,middle-.15])for(const way of [1,-1]){
    const solids=new Solids(ground),velocity={x:0,z:0},p={x,y:f.standing[0].y,z:-99*way,bearing:way>0?Math.PI:0}
    for(let i=0;i<hz*110;i++){
      const from={x:p.x,y:p.y,z:p.z}
      stepWalker(p,velocity,{forward:1},1/hz,ground)
      solids.guide(p,from,1/hz)
      assert(!f.blocked(p.x,p.z))
    }
    assert(p.z*way>99,`Stopped at ${p.z} from ${x}`)
  }
  f.dispose()
})

test('furniture keeps clear of columns, and a roof replaces the posts',()=>{
  const root=new Group()
  for(let z=-90;z<=90;z+=9)box(root,middle,2,z,.4,3,.4)
  box(root,middle,4.2,0,8,.2,200)
  const f=lit(root)
  assert.equal(f.batch.lamps.length,0)
  for(let z=-90;z<=90;z+=9)assert(!f.blocked(middle,z),`Blocked at the column at ${z}`)
  assert(filled(f)>50)
  f.dispose()
})

test('nothing stands in the way to the stairs',()=>{
  const stairs=(x:number,z:number)=>Math.abs(x-middle)<1.5&&Math.abs(z)<4?{y:.55,blocked:false,kind:'path'}:deck(x,z)
  const f=finish(furnish([berth],new Group(),stairs,[]))
  for(let z=-8;z<=8;z+=.1)assert(!f.blocked(middle,z),`Blocked at ${z}`)
  assert(filled(f)>40)
  f.dispose()
})

test('a platform with its own seats gets no more',()=>{
  const root=new Group()
  for(let z=-90;z<=90;z+=10)box(root,middle,.55+.47-.03,z,.5,.06,1.8)
  box(root,middle,4.2,0,8,.2,200)
  const f=lit(root)
  assert.equal(filled(f),0)
  f.dispose()
})

test('the hands follow the clock',()=>{
  const f=lit(new Group()),hands=f.details.children.find(o=>o.name==='Viisarit')
  assert(hands instanceof Mesh)
  const p=hands.geometry.attributes.position,centre=(i:number)=>(p.getY(i)+p.getY(i+1))/2
  f.update(12*3600)
  assert(centre(2)-centre(0)>.1&&centre(6)-centre(4)>.15)
  f.update(18*3600)
  assert(centre(2)-centre(0)<-.1&&centre(6)-centre(4)>.15)
  f.dispose()
})

test('boards show the timetable, a delay and a cancelled train',()=>{
  const asked:unknown[]=[],row={scheduled:45240,departure:45250}
  const next=(...at:unknown[])=>{asked.push(at);return [row]}
  const source=timetabled({next} as unknown as Parameters<typeof timetabled>[0]),[train]=source(berth,45000)
  assert.deepEqual(asked,[['I-0',3,45000,2]])
  assert.deepEqual(train,{line:'I',to:berth.to,scheduled:45240,expected:45250,track:'3',cancelled:false})
  assert.deepEqual(status(train),{time:'12:34',struck:false,notes:[]})
  assert.deepEqual(status({...train,expected:45600}),{time:'12:34',struck:true,notes:['12:40']})
  assert.deepEqual(status({...train,cancelled:true}).notes,['Peruttu','Inställt'])
  assert.equal(timeOf(86400+300),'0:05')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {createTrainWheels,trainBays} from '../web/life/walkers/train-wheels.js'
import {boarding,leaving,parkedIn} from '../web/life/walkers/rollers.js'
import {Ride,type Stand} from '../web/life/walkers/wheels.js'
import {trains} from '../web/vehicles/train-type.js'
import type {StreetPerson} from '../web/life/people/index.js'

const stocks=['sm4','sm5','sm7'] as const,aids=['pram','chair'] as const
function corners(aid:'pram'|'chair',{person,load}:Stand){
  const half=aid==='pram'?.46:.45,wide=aid==='pram'?.29:.31,c=Math.cos(load.yaw),s=Math.sin(load.yaw)
  const box=[-half,half].flatMap(v=>[-wide,wide].map(u=>({x:load.x+c*u+s*v,z:load.z-s*u+c*v})))
  return aid==='chair'?box:[...box,...[-.24,.24].flatMap(d=>[{x:person.x+d,z:person.z},{x:person.x,z:person.z+d}])]
}

for(const stock of stocks)test(`${stock}: wheels fit between the screens, the seats and the toilet`,()=>{
  const bay=trainBays[stock],{doors,seats,floorAt}=trains[stock]
  const left=stock==='sm7'?-.47:-.2,right=stock==='sm7'?.47:.68
  assert.ok(doors.some(d=>d.section===bay.section&&d.z===bay.door))
  // Whoever sits behind the bay stretches their feet .75 m out.
  const {person,load}=parkedIn('pram',bay)
  for(const s of seats)if(s.facing>0&&s.x<0&&s.z-bay.door>bay.z&&s.z-bay.door<0)
    assert.ok(s.z-bay.door-.68>load.z+.46&&s.z-bay.door-.75>person.z,'knees behind the bay')
  for(const aid of aids)for(const side of [-1,1])for(const lane of [-1,1] as const)for(const way of [boarding,leaving]){
    const ride=new Ride(way(aid,bay,side,lane))
    assert.ok(ride.length<14)
    for(let at=0;at<=ride.length;at+=.05)for(const {x,z} of corners(aid,ride.stand(at))){
      const text=`${aid} ${side} ${lane} ${way.name} ${at.toFixed(2)}: ${x.toFixed(2)} ${z.toFixed(2)}`
      if(Math.abs(x)>1.4&&Math.abs(x)<1.72)assert.ok(Math.abs(z)<.6,'jamb '+text)
      assert.ok(x*side>-1.42,'far wall '+text)
      if(Math.abs(x)>1.4)continue
      assert.ok(Math.abs(floorAt(bay.door+z)-.6)<1e-9,'step '+text)
      if(Math.abs(Math.abs(z)-.738)<.03)assert.ok(x>left&&x<right,'screen '+text)
      if(z<-.8)assert.ok(x>-1.24,'folding seats '+text)
      assert.ok(z>-3.4,'toilet '+text)
      for(const s of seats)assert.ok(Math.abs(s.x-x)>.22||Math.abs(s.z-bay.door-z)>.25,'seat '+text)
    }
  }
})

// A straight track to the north with a platform on its right.
const length=600,mark=300
const stop={name:'Malmi',s:mark,side:1 as const,platform:'3'}
const points=Array.from({length:301},(_,i):[number,number,number]=>[0,10,-2*i])
const deck=(x:number)=>x>=1.7&&x<=8?{y:10.6,kind:'platform',blocked:false}:{y:9.9,kind:'ground'}
function visit(stock:typeof stocks[number],hz:number,uid:string,close=30,surface:(x:number,z:number)=>ReturnType<typeof deck>=deck){
  const line=stock==='sm5'?'I':'R',key=line+'-0'
  // The platform belongs to I trains. The other type stops there too.
  const routes={'I-0':{line:'I',length,points,stops:[stop]},...line==='I'?{}:{[key]:{line,length,points,stops:[stop,{name:'Riihimäki',s:590,side:1}]}}}
  const wheels=createTrainWheels({routes},(x,z)=>surface(x,z),Number(uid.split(' ')[1])*101)
  const route=new Route(key,{length,first:0,last:length,line,stops:[{...stop,code:'3'}],points,speed:Array(points.length).fill(25)})
  const frames:StreetPerson[][]=[]
  for(let i=0;i<=(close+20)*hz;i++){
    const t=i/hz,people:Parameters<typeof wheels.update>[0]['people']=[]
    wheels.update({clock:5000+t,eye:{x:4,y:12,z:-mark+12},walking:true,people,routes:{[key]:route},
      trams:[{uid,key,stock,s:mark,speed:0,doorSide:1,doors:Math.max(0,Math.min(1,t-1,close+2-t))}]})
    frames.push(people)
  }
  return frames
}

test('people with wheels get on and off a train without jumps, the same at 15 and 60 Hz',()=>{
  let on=0,off=0
  for(let n=0;n<24;n++){
    const [a,b]=[15,60].map(hz=>visit('sm5',hz,'train '+n))
    for(const [i,frame] of b.entries())for(const p of frame){
      const before=b[i-1]?.find(q=>q.id===p.id)
      if(i>1)assert.ok(before,'nobody appears')
      if(before)assert.ok(Math.hypot(p.x-before.x,p.z-before.z)<.05&&Math.abs(p.y-before.y)<.02)
      assert.ok(p.y>10.59&&p.y<10.61)
    }
    const first=b[2],last=b.at(-1)!
    for(const p of first){
      const later=last.find(q=>q.id===p.id)!
      if(p.x>1.6&&later.x<1.6)on++
      if(p.x<1.6&&later.x>1.6)off++
      const slow=a.at(-1)!.find(q=>q.id===p.id)!
      assert.ok(Math.hypot(slow.x-later.x,slow.z-later.z)<.03)
    }
  }
  assert.ok(on+off>3&&off>0,`${on} on and ${off} off`)
})

test('an early close leaves nobody in the doorway, and furniture keeps the place free',()=>{
  for(let n=0;n<16;n++){
    for(const close of [2,4,5,6,7,8])for(const frame of visit('sm5',20,'train '+n,close).slice((close+2)*20+1))
      for(const p of frame)assert.ok(Math.abs(p.x-1.6)>.25,`${n} ${close} ${p.x}`)
    const bench=visit('sm5',15,'train '+n,30,(x)=>({...deck(x),blocked:x>2.5}))
    assert.ok(bench.slice(5).flat().every(p=>p.x<1.6))
  }
})

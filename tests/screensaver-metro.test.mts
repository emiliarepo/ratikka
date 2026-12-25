import assert from 'node:assert/strict'
import test from 'node:test'
import {coming,createCuts,daylight,dull,metroRides} from '../web/screensaver/ride/metro.js'

test('the Metro runs in the open on its viaduct, but not under a road',()=>{
  const line={surface:[1000,3000] as [number,number],underpass:[2000,2050] as [number,number]}
  assert.deepEqual([500,1500,2020,2500,3500].map(s=>daylight(line,s)),[false,true,false,true,false])
  assert.equal(daylight({},10),false)
})

test('the film leaves out waits and the dark, but not the platform coming closer',()=>{
  const at=(s:number,speed:number,light=false)=>dull({s,speed,stop:1000,daylight:light})
  assert.deepEqual([at(500,18),at(850,18),at(1000,0),at(1010,4),at(500,18,true)],[true,false,true,false,false])
  assert.deepEqual([-900,-400,-20,20].map(d=>coming({s:1000+d,speed:15,stop:1000,daylight:true})),[false,true,true,false])
})

test('every stop is seen from its platform, and no shot is a flash',()=>{
  const stops=[0,900,2000],cuts=createCuts(()=>.5),seen=new Set<number>(),shots:{view:string;seconds:number}[]=[]
  let s=0,wait=8,view=cuts.view,since=0,at=0
  for(let t=0;t<400&&at<stops.length;t+=.1){
    const target=stops[at+1]??Infinity
    let speed=0
    if(wait>0){wait-=.1;if(wait<=0&&at===2)break}
    else{
      speed=Math.min(18,3+Math.min(s-stops[at],target-s)/8)
      s=Math.min(target,s+speed*.1)
      if(s===target){at++;wait=25}
    }
    const stop=stops.reduce((a,b)=>Math.abs(b-s)<Math.abs(a-s)?b:a)
    since+=.1
    const to=cuts.next({s,speed,stop,daylight:true},.1)
    if(view==='exterior')assert.ok(Math.abs(s-stop)<45,'the platform camera looks at an empty track')
    if(to){
      // The film leaves out the middle of a long way.
      if(to!=='exterior'&&view!=='exterior')s=Math.max(s,target-420)
      shots.push({view,seconds:since});view=to;since=0
    }
    if(view==='exterior')seen.add(stop)
  }
  assert.deepEqual([...seen],stops)
  for(const {view,seconds} of shots)assert.ok(seconds>(view==='exterior'?2.4:15)&&seconds<45,view+' '+seconds)
  // Between two platforms the camera moves once at most.
  assert.ok(shots.map(({view})=>view==='exterior'?'|':'.').join('').split('|').every(way=>way.length<3),shots.map(({view})=>view).join(' '))
})

test('a tunnel is left after a few seconds',()=>{
  const cuts=createCuts(()=>.5)
  cuts.next({s:50,speed:9,stop:0,daylight:false},.1)
  let t=0
  while(!cuts.next({s:200+t*15,speed:15,stop:0,daylight:false},.1)&&t<60)t+=.1
  assert.ok(t>5&&t<7,t+' s')
})

test('a Metro ride takes a train that serves its station, on the tracks of its line',()=>{
  type Service=Parameters<typeof metroRides>[0]
  const stops=[0,900,1900,3000,4200].map(s=>({s})),stations=stops.map((_,i)=>({fi:'Asema '+i}))
  // The M2 only runs from the third station on. The M1 has tracks of its own.
  const line=(short:string)=>({direction:{surface:[0,4200]},stops,stations,next(index:number,time:number,_?:unknown,asked?:string){
    const trip={line:index<2?'M1':short}
    if(asked&&asked!==trip.line)throw Error('Missing metro service '+asked)
    return {run:{trip,last:4},depart:time+60}
  }})
  const trunk=[line('M2'),line('M2')],branch=[line('M1'),line('M1')]
  const service={corridors:[trunk,branch],forLine:(name?:string)=>name==='M1'?branch:trunk} as unknown as Service
  let n=.3
  const rides=metroRides(service,50000,()=>n=(n*9301+.49297)%1,30)
  assert.ok(rides.length>10)
  for(const {line:name,metro} of rides)assert.ok(name==='M1'||metro.index>=2,name+' at '+metro.index)
  assert.deepEqual(new Set(rides.map(r=>r.line)),new Set(['M1','M2']))
})

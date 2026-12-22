import test from 'node:test'
import assert from 'node:assert/strict'
import {Timetable} from '../web/core/service.js'
import {createTrack} from '../web/view/track.js'
import {Route} from '../web/core/route.js'
import {Ground,platformHeight,stopPostAlong,stopPostInset,type Platform} from '../web/core/spatial.js'
import {valmetSections,boardingPoints} from '../web/valmet/spec.js'
import {createWalkers,type Tram} from '../web/walkers/index.js'
import {createStop} from '../web/stops/index.js'

const d:Platform & {code:string;s:number;side:1}={track:'3-0',code:'H0813',s:30,width:1.46,side:1,start:17.22,end:42.62,
  points:Array.from({length:17},(_,i)=>[17.22+i*25.4/16,5,0,1,0])}
const paths={bridges:[],platforms:[d]}
const ground=new Ground({cells:[]},paths)
const route=new Route(d.track,{length:60,first:0,last:60,stops:[d],points:Array.from({length:61},(_,x)=>[x,5,0]),speed:Array(61).fill(25)})

test('short kerb has five flat Valmet landings and a continuous walking strip',()=>{
  for(const p of boardingPoints(valmetSections(route,d.s))){
    const q=ground.surface(p.x,p.z+.35)
    assert.equal(q.object,d)
    assert.equal(q.blocked,false)
    assert.equal(q.y,5.27)
  }
  const p=ground.surface(d.start+.01,2)
  assert.ok(p.y<5)
  assert.ok(ground.move(p,25.38,0))
  assert.ok(p.y<5)
  assert.ok(ground.move(p,-25.38,0))
  assert.equal(ground.surface(d.s+stopPostAlong,1.35+d.width-stopPostInset).blocked,true)
  assert.equal(ground.surface(d.s,1.35+d.width+.01).object,undefined)
  assert.equal(platformHeight(2.3,40),.27)
  for(const width of [1.39,NaN,Infinity])assert.throws(()=>createStop({width}),RangeError)
})

test('short kerb queues follow Valmet openings',()=>{
  const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
  const people=walkers.update({clock:8*3600,focus:route.pose(10)})
  for(const p of boardingPoints(valmetSections(route,d.s))){
    assert.ok(people.some(a=>Math.abs(p.x-a.x)<1&&a.y===5.27))
  }
  walkers.dispose()
})

test('waiting passengers cross a 12 cm sill gap at low and high frame rates',()=>{
  const shifted:Platform={...d,points:d.points.map(([x,y,,tx,tz])=>[x,y,.12,tx,tz])}
  const paths={bridges:[],platforms:[shifted]}
  const ground=new Ground({cells:[]},paths)
  const trams:Tram[]=[{key:d.track,stock:'valmet',s:d.s,doors:1,doorSide:1,speed:0}]
  for(const fps of [20,80]){
    const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
    const riders=new Set()
    for(let i=0;i<5*fps;i++){
      const people=walkers.update({clock:28800+i/fps,focus:route.pose(10),trams})
      for(const p of people)if(p.aboard)riders.add(p.id)
    }
    for(let j=0;j<5;j++)assert.ok(riders.has(510000+j))
    walkers.dispose()
  }
})

test('Korkeasaari ramps meet the paving across both ends and stay flat at the outer doors',()=>{
  // Paving heights relative to rail at 3 and 5.5 m from the track centre.
  for(const [code,length,start,end,doors] of [
    ['H0872',76.16,[-.039,-.049],[-.034,.057],[32.888,62.202]],
    ['H0873',73.01,[-.038,-.038],[-.033,-.033],[33.472,62.782]],
  ] as const){
    const platform:Platform={track:'12',code,start:0,end:length,width:5,side:1,
      points:Array.from({length:49},(_,i)=>[length*i/48,5,0,1,0])}
    const ground=new Ground({cells:[]},{bridges:[],platforms:[platform]})
    for(const [x,dir,paving] of [[0,1,start],[length,-1,end]] as const){
      for(const [i,z] of [3,5.5].entries()){
        let y=ground.surface(x,z).y
        assert.ok(Math.abs(y-5-paving[i])<.002,`${code} at ${x},${z} meets paving`)
        for(let j=1;j<=100;j++){
          const next=ground.surface(x+dir*j/10,z).y
          assert.ok(Math.abs(next-y)<.004,`${code} ramp exceeds 4% relative to rail`)
          y=next
        }
      }
    }
    for(const x of doors)for(const edge of [-.7,.7])assert.equal(ground.surface(x+edge,2.1).y,5.27)
  }
})

test('signs group passenger departures by bilingual destination, excluding arrivals and empty extensions',()=>{
  function service(key:string,destination:string,destinationSV:string,codes:string[],serviceCount=codes.length){
    return new Route(key,{line:key.split('-')[0],destination,destinationSV,serviceCount,
      length:60,first:0,last:60,points:route.points,speed:Array<number>(61).fill(25),
      stops:codes.map((code,i)=>({code,s:i*20,side:1}))})
  }
  const routes={
    '9-0':service('9-0','Ilmala','Ilmala',['H0238','H0623','H0622'],2),
    '9-1':service('9-1','Länsisatama','Västra hamnen',['H0622','H0238']),
    '5T-0':service('5T-0','Katajanokan term.','Skatuddens term.',['H0238','end']),
    '5-0':service('5-0','Katajanokan term.','Skatuddens term.',['H0238','end']),
    '12-0':service('12-0','Laajasalo','Degerö',['H0342','end'])
  }
  const schedule=new Timetable(routes,{week:'2026-01-05',routes:Object.fromEntries(Object.keys(routes).map(k=>[k,[]]))})
  const platforms=Object.values(routes).flatMap(r=>r.stops.map(stop=>({
    ...d,track:r.key,code:stop.code!,name:'Test',s:stop.s
  })))
  const {furniture}=createTrack(routes,{platforms},schedule,{stream:true,streamPlatforms:true})
  const rows=(code:string,track:string)=>furniture.find(f=>f.d.track===track&&f.d.code===code)?.sign.rows
  assert.deepEqual(rows('H0622','9-0'),[{lines:['9'],destination:'Länsisatama',destinationSV:'Västra hamnen'}])
  assert.deepEqual(rows('H0238','9-1'),[
    {lines:['5','5T'],destination:'Katajanokan term.',destinationSV:'Skatuddens term.'},
    {lines:['9'],destination:'Ilmala',destinationSV:'Ilmala'}
  ])
  assert.deepEqual(rows('H0623','9-0'),[])
  assert.deepEqual(rows('H0342','12-0'),[{lines:['12'],destination:'Laajasalo',destinationSV:'Degerö'}])
})

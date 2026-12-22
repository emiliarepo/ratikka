import test from 'node:test'
import assert from 'node:assert/strict'
import {directionLabel,stationConnections,connectingStop,matches,playableLines,reverse,atPlatform,type Direction} from '../web/linjat/model.js'

const directions: Direction[]=[
  {line:'A',key:'coast',ride:false,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'}]},
  {line:'A',key:'town',ride:true,destination: 'Terminus',stops:[{code:'H2',name:'Stop H2'}]},
  {line:'B',key:'inner',ride:true,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'},{code:'H1',name:'Stop H1'}]},
  {line:'B',key:'outer',ride:true,destination: 'Terminus',stops:[{code:'H3',name:'Stop H3'}]},
  {line:'C',key:'branch',ride:false,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'}]}
]

test('playable shortcuts follow available services, including a one-way route',()=>{
  assert.deepEqual(playableLines(directions),['A','B'])
  assert.deepEqual(playableLines(directions.slice(4)),[])
})
test('swap uses the same service with opaque keys and never enters a map-only direction',()=>{
  assert.equal(reverse(directions,directions[1]),undefined)
  assert.equal(reverse(directions,directions[2])?.key,'outer')
  assert.equal(reverse(directions,directions[3])?.key,'inner')
})
test('shared platform includes each matching direction once and excludes adjacent platforms',()=>{
  assert.deepEqual(atPlatform(directions,'H1').map(d=>d.key),['coast','inner','branch'])
  assert.deepEqual(atPlatform(directions,null),[])
})

test('line search handles exact numbers, stop codes and Swedish place names',()=>{
  const d: Direction={key:'13-0',ride:true,line:'13',destination:'Länsi-Pasila',stops:[{code:'H0870',name:'Nihti',name_sv:'Knekten'}]}
  for(const query of ['#13','13','Pasila','lansi','KNEKTEN','nihti 13','H0870','0870'])assert.ok(matches(d,query),query)
  for(const query of ['1','3','11','Nihti 1','Katajanokka'])assert.ok(!matches(d,query),query)
})

import {lineRows,serviceTime,runningDays} from '../web/linjat/model.js'

test('one entry per line preserves selection and a one-direction stop match',()=>{
  const network=directions.map(d=>({...d,stops:d.stops.map(s=>({...s,name:s.code+' stop'}))}))
  const keys=(current: Direction|null,query?: string)=>lineRows(network,current,query).map(d=>d.key)
  assert.deepEqual(keys(null),['town','inner','branch'])
  assert.deepEqual(keys(network[3]),['town','outer','branch'])
  assert.deepEqual(keys(network[2],'H3'),['outer'])
  assert.deepEqual(keys(network[2],'A'),['town'])
  assert.deepEqual(keys(network[0],'H1'),['coast','inner','branch'])
})
test('variant selection keeps the requested hour and respects the service days',()=>{
  const day=86400
  for(const line of ['1','5']){
    assert.equal(runningDays(line),'Mon–Fri')
    assert.equal(serviceTime(line,6*day+91),7*day+91)
    assert.equal(serviceTime(line,-day+91),91)
    assert.equal(serviceTime(line,4*day+91),4*day+91)
    assert.equal(serviceTime(line+'T',2*day+91),5*day+91)
    assert.equal(serviceTime(line+'T',6*day+91),6*day+91)
  }
  assert.equal(serviceTime('11',123),123)
})

import {isBeta} from '../web/linjat/model.js'
test('Only playable Metro lines carry the Beta badge',()=>{
  for(const line of ['M1','M2']){
    assert.ok(isBeta({line,ride:true}))
    assert.equal(isBeta({line,ride:false}),false)
  }
  for(const line of ['1','1T','2','3','4','5','5T','6','7','8','9','10','11','12','13','H','N','15'])assert.equal(isBeta({line,ride:true}),false)
})

test('both Ring Rail arms stay visible and reversing returns to the departure station',()=>{
  const train=(key:string,from:string,destination:string):Direction=>({
    key,line:key[0],ride:true,destination,vehicle:'sm5',
    stops:[{code:'a',name:from},{code:'b',name:'Pasila'},{code:'c',name:destination}]
  })
  const trains=[train('I-0','Helsinki','Käpylä'),train('I-1','Ilmala','Helsinki'),
    train('P-0','Helsinki','Ilmala'),train('P-1','Käpylä','Helsinki')]
  assert.deepEqual(lineRows(trains,null),trains)
  assert.equal(reverse(trains,trains[0]),trains[3])
  assert.equal(reverse(trains,trains[2]),trains[1])
  assert.deepEqual(lineRows(trains,null,'Kapyla'),[trains[0],trains[3]])
})

test('station transfers keep the destination platform and exclude the next tram stop',()=>{
  for(const [rail,west,east] of [['H0073','H0727','H0726'],['H0079','H0745','H0744']]){
    const train:Direction={...directions[1],line:'I',vehicle:'sm5',stops:[{code:rail,name:'station'}]}
    const tram=(code:string):Direction=>({...directions[2],line:'15',stops:[{code,name:'tram'}]})
    const a=tram(west),b=tram(east),other=tram('H0729')
    assert.deepEqual(stationConnections([train,a,b,other],rail),[train,a,b])
    assert.deepEqual(stationConnections([a,b,other],west),[a])
    assert.equal(connectingStop(b.stops,rail)?.code,east)
    assert.equal(connectingStop(train.stops,west)?.code,rail)
    assert.equal(connectingStop(other.stops,rail),undefined)
  }
})

test('Ring Rail selector follows the stops before the airport on a circular journey',()=>{
  const names=['Helsinki','Tikkurila','Lentoasema','Myyrmäki','Helsinki']
  const stops=names.map((name,i)=>({name,code:String(i)}))
  const d:Direction={line:'I',key:'I-0',ride:true,vehicle:'sm5',destination:'Helsinki',stops}
  assert.equal(directionLabel(d),'Tikkurila → Lentoasema → Helsinki')
  assert.equal(directionLabel({...d,line:'P',stops:[...stops].reverse()}),'Myyrmäki → Lentoasema → Helsinki')
  assert.equal(directionLabel({...d,stops:stops.slice(0,2),destination:'Tikkurila'}),'Tikkurila')
  assert.equal(directionLabel({...d,vehicle:undefined}),'Helsinki')
})

import {drawnLines,railBadges} from '../web/kartta/network.js'
import type {XY} from '../web/kartta/data.js'
const service=(line:string,extra:Partial<Direction>={}):Direction=>
  ({key:line+'-0',line,ride:true,destination:'End',stops:[{code:'H1',name:'Start'}],...extra})

test('depot runs are never on offer, but one that is already selected keeps its row',()=>{
  const runs=[service('3'),service('3H',{ride:false}),service('H',{ride:false})]
  const keys=(current:Direction|null,query='')=>lineRows(runs,current,query).map(d=>d.key)
  assert.deepEqual(keys(null),['3-0'])
  assert.deepEqual(keys(null,'3H'),[])
  assert.deepEqual(keys(runs[1]),['3-0','3H-0'])
  assert.deepEqual(atPlatform(runs,'H1').map(d=>d.key),['3-0'])
})

test('the whole network draws every line on offer, of every kind',()=>{
  const shape:XY[]=[[0,0],[9,9]],stops=[{code:'H1',name:'Start',x:0,z:0}]
  const trams=['1','1T','15','3H'],trains=['I','P'],metro=['M1','M2']
  const directions=[...trams.map(l=>service(l)),...trains.map(l=>service(l,{vehicle:'sm5'})),...metro.map(l=>service(l))]
  const network={routes:Object.fromEntries([...trams,...trains].map(line=>
    [line+'-0',{line,headsign:'End',shape,stops:[['H1','Start',0,0] as [string,string,number,number]]}]))}
  const services=metro.map(line=>({key:line+'-0',path:shape,stops}))
  const rows=lineRows(directions,null),drawn=drawnLines(rows,network,services)
  assert.deepEqual(drawn.map(r=>r.line),['1','1T','15','I','P','M1','M2'])
  assert.deepEqual(drawn.filter(r=>r.rail).map(r=>r.line),['I','P','M1','M2'])
  assert.throws(()=>drawnLines(rows,network,services.slice(1)),/No map path for line M1/)
})

test('train numbers sit on their own branch, or apart on a shared track',()=>{
  const line=(...points:XY[])=>{
    const shape:XY[]=[]
    points.slice(1).forEach(([x,z],i)=>{for(let n=0;n<=10;n++)shape.push([points[i][0]+(x-points[i][0])*n/10,points[i][1]+(z-points[i][1])*n/10])})
    return {line:'',shape}
  }
  const [[south],[north]]=railBadges([line([0,0],[9000,0],[9000,4000]),line([0,0],[9000,0],[9000,-4000])])
  assert.ok(south[1]>1000&&north[1]<-1000)
  const loop:XY[]=[[0,0],[-5000,-8000],[5000,-8000],[0,0]]
  const [[a],[b]]=railBadges([line(...loop),line(...loop.toReversed())])
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>4000)
})

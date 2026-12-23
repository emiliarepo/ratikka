import test from 'node:test'
import assert from 'node:assert/strict'
import {lineRows,reverse,runningDays,wayLabel,type Direction} from '../web/ui/trip/lines.js'

const directions: Direction[]=[
  {line:'A',key:'coast',ride:false,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'}]},
  {line:'A',key:'town',ride:true,destination: 'Terminus',stops:[{code:'H2',name:'Stop H2'}]},
  {line:'B',key:'inner',ride:true,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'},{code:'H1',name:'Stop H1'}]},
  {line:'B',key:'outer',ride:true,destination: 'Terminus',stops:[{code:'H3',name:'Stop H3'}]},
  {line:'C',key:'branch',ride:false,destination: 'Terminus',stops:[{code:'H1',name:'Stop H1'}]}
]

test('swap uses the same service with opaque keys and never enters a map-only direction',()=>{
  assert.equal(reverse(directions,directions[1]),undefined)
  assert.equal(reverse(directions,directions[2])?.key,'outer')
  assert.equal(reverse(directions,directions[3])?.key,'inner')
})
test('one entry per line prefers a playable variant',()=>{
  assert.deepEqual(lineRows(directions).map(d=>d.key),['town','inner','branch'])
})
test('lines 1 and 5 run on weekdays',()=>{
  for(const line of ['1','5'])assert.equal(runningDays(line),'Mon–Fri')
})

import {isBeta} from '../web/ui/trip/lines.js'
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
  assert.deepEqual(lineRows(trains),trains)
  assert.equal(reverse(trains,trains[0]),trains[3])
  assert.equal(reverse(trains,trains[2]),trains[1])
})

test('Ring Rail selector follows the stops before the airport on a circular journey',()=>{
  const names=['Helsinki','Tikkurila','Lentoasema','Myyrmäki','Helsinki']
  const stops=names.map((name,i)=>({name,code:String(i)}))
  const d:Direction={line:'I',key:'I-0',ride:true,vehicle:'sm5',destination:'Helsinki',stops}
  assert.equal(wayLabel(d),'Round trip by Tikkurila and the airport')
  assert.equal(wayLabel({...d,line:'P',stops:[...stops].reverse()}),'Round trip by Myyrmäki and the airport')
  assert.equal(wayLabel({...d,stops:stops.slice(0,2),destination:'Tikkurila'}),'→\u00a0Tikkurila')
  assert.equal(wayLabel({...d,vehicle:undefined}),'→\u00a0Helsinki')
})

import {drawnLines,passes,railBadges} from '../web/ui/map/network.js'
import type {XY} from '../web/ui/map/data.js'
const service=(line:string,extra:Partial<Direction>={}):Direction=>
  ({key:line+'-0',line,ride:true,destination:'End',stops:[{code:'H1',name:'Start'}],...extra})

test('depot runs are never on offer, but the H train is a line',()=>{
  const runs=[service('3'),service('3H',{ride:false}),service('H',{ride:false})]
  assert.deepEqual(lineRows(runs).map(d=>d.key),['3-0'])
  // A tram on its way to a depot shows the same letter.
  assert.deepEqual(lineRows([...runs,service('H',{key:'h-0',vehicle:'sm5'})]).map(d=>d.key),['3-0','h-0'])
})

test('the whole network draws every line on offer, of every kind',()=>{
  const shape:XY[]=[[0,0],[9,9]],stops=[{code:'H1',name:'Start',x:0,z:0}]
  const trams=['1','1T','15','3H'],trains=['I','P'],metro=['M1','M2']
  const directions=[...trams.map(l=>service(l)),...trains.map(l=>service(l,{vehicle:'sm5'})),...metro.map(l=>service(l))]
  const network={routes:Object.fromEntries([...trams,...trains].map(line=>
    [line+'-0',{line,headsign:'End',shape,stops:[['H1','Start',0,0] as [string,string,number,number]]}]))}
  const services=metro.map(line=>({key:line+'-0',path:shape,stops}))
  const rows=lineRows(directions),drawn=drawnLines(rows,network,services)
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

test('a path passes a point only within reach, also between its corners',()=>{
  const path:XY[]=[[0,0],[1000,0],[1000,1000]]
  for(const near of [[500,150],[500,-150],[-150,0],[1150,500],[1000,1150]] as XY[])assert.ok(passes(path,near,150),String(near))
  for(const far of [[500,151],[-151,0],[-120,-120],[1151,500],[800,300]] as XY[])assert.ok(!passes(path,far,150),String(far))
})

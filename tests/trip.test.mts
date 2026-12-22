import test from 'node:test'
import assert from 'node:assert/strict'
import {boarding,find,lineGroups,nearest,places} from '../web/ui/trip/places.js'
import {neighbour} from '../web/ui/trip/spatial.js'
import type {FinderDirection} from '../web/ui/finder/model.js'
import type {MetroEntrance} from '../web/ui/map/index.js'

type Extra=Partial<Pick<FinderDirection,'metro'|'vehicle'|'ride'|'serviceCount'>>
function direction(key:string,stops:readonly (readonly [string,number,number])[],extra:Extra={}){
  const d:FinderDirection={key,line:key.split('-')[0],destination:stops.at(-1)![0],ride:true,alias:'',stops:[],...extra}
  d.stops=stops.map(([name,x,z],index)=>({dir:d,index,code:'H0'+Math.abs(x)+index,name,x,z,covered:true,alias:name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()}))
  return d
}
const metro={firstBoarding:1} as FinderDirection['metro']
const network=[
  direction('10-0',[['Kirurgi',0,900],['Kamppi',0,0],['Töölö',0,-900]]),
  direction('2-0',[['Kamppi (M)',90,0],['Töölö',0,-900],['Pasila',0,-3000]]),
  direction('2-1',[['Pasila',0,-3000],['Töölö',20,-900],['Kamppi (M)',95,0]]),
  direction('1H-0',[['Depot',0,0],['Kamppi',0,0]],{ride:false}),
  direction('I-0',[['Helsinki',500,0],['Pasila',300,-3000],['Helsinki',500,0]],{vehicle:'sm5'}),
  direction('M1-0',[['Kivenlahti',-9000,0],['Kamppi',50,50],['Vuosaari',9000,0]],{metro})
]

test('lines come in number order in one group for each kind of vehicle',()=>{
  assert.deepEqual(lineGroups(network),[{title:'Trams',lines:['2','10']},{title:'Metro',lines:['M1']},{title:'Trains',lines:['I']}])
  assert.deepEqual(lineGroups(network.slice(0,1)).map(g=>g.title),['Trams'])
})

test('a trip starts where passengers board and never at the last stop',()=>{
  assert.deepEqual(boarding(network[1]),[0,1])
  assert.deepEqual(boarding(network[5]),[1,1])
  assert.deepEqual(boarding({...network[1],serviceCount:2}),[0,0])
})

test('one place joins the platforms, lines and directions that share a name',()=>{
  const all=places(network),kamppi=all.filter(p=>p.name==='Kamppi')
  assert.equal(kamppi.length,1)
  assert.deepEqual([...kamppi[0].lines],[['2',[{key:'2-0',index:0}]],['10',[{key:'10-0',index:1}]],['M1',[{key:'M1-0',index:1}]]])
  assert.deepEqual(all.find(p=>p.name==='Töölö')?.lines.get('2'),[{key:'2-0',index:1},{key:'2-1',index:1}])
  assert.deepEqual([...all.find(p=>p.name==='Helsinki')!.lines],[['I',[{key:'I-0',index:0}]]])
  assert.ok(!all.some(p=>p.name==='Depot'||p.name==='Vuosaari'))
  assert.equal(places([direction('1-0',[['Tori',0,0],['A',1,1]]),direction('3-0',[['Tori',5000,0],['B',1,1]])]).filter(p=>p.name==='Tori').length,2)
})

test('the nearest place is measured in metres',()=>{
  const near=nearest(places(network),{x:0,z:-1000})
  assert.equal(near?.place.name,'Töölö')
  assert.equal(near.metres,100)
  assert.equal(nearest([],{x:0,z:0}),undefined)
})

test('search finds lines by number, and stops and entrances by name without accents',()=>{
  const all=places(network),lines=['2','10','13','M1','I']
  const doors=[{fi:'Kamppi',sv:'Kampen',street:'Fredrikinkatu',label:'E'}] as MetroEntrance[]
  const names=(query:string)=>{const r=find(query,lines,all,doors);return [r.lines,r.places.map(p=>p.name),r.entrances.length]}
  assert.deepEqual(names('1'),[['10','13'],[],0])
  assert.deepEqual(names('10'),[['10'],[],0])
  assert.deepEqual(names('m1'),[['M1'],[],0])
  assert.deepEqual(find('h',['3','H','I'],all,doors).lines,['H'])
  assert.deepEqual(names('toolo'),[[],['Töölö'],0])
  assert.deepEqual(names('Kamppi'),[[],['Kamppi'],1])
  assert.deepEqual(names('kampen'),[[],[],1])
  assert.deepEqual(names('kamppi e'),[[],[],1])
  assert.deepEqual(names('nowhere'),[[],[],0])
})

test('arrows stay in the row and column before they cross to another',()=>{
  const box=(left:number,top:number,width=40)=>({left,top,right:left+width,bottom:top+40})
  const tiles=[box(0,0),box(50,0),box(100,0),box(0,50),box(50,50),box(0,120,150)]
  assert.equal(neighbour(tiles[0],tiles,'right'),1)
  assert.equal(neighbour(tiles[1],tiles,'down'),4)
  assert.equal(neighbour(tiles[4],tiles,'up'),1)
  assert.equal(neighbour(tiles[2],tiles,'down'),4)
  assert.equal(neighbour(tiles[3],tiles,'down'),5)
  assert.equal(neighbour(tiles[4],tiles,'right'),-1)
  assert.equal(neighbour(tiles[0],tiles,'up'),-1)
})

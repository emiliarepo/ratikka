import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Batch,type Point,type Station} from '../web/metro/stations/frame.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {signs} from '../web/metro/stations/finishes.js'
import {arrivalBoards} from '../web/metro/stations/wayfinding.js'

test('opposite island approaches have legible, correctly sided service boards',()=>{
  const diagram=9
  for(const forward of [1,-1] as const){
    const z=forward===1?-7.37:-6.12
    const seen:number[]=[]
    arrivalBoards(new Batch(p=>p),(a:Point,b:Point,h,row)=>{
      assert.ok((b[2]-a[2])*forward>3,'reversed lettering')
      assert.ok(a[1]>2.4&&h>.5,'clearance or legibility')
      // +z serves eastbound, irrespective of the incoming walking bearing.
      const offset=(a[2]+b[2])/2-z
      assert.equal(row,offset>0?diagram-2:diagram-1)
      seen.push(row)
    },diagram,20,z,forward)
    assert.deepEqual(seen.sort(),[diagram-2,diagram-1])
  }
})

function platformLabels(station:Station){
  const printed:{name:string;x:number;y:number}[]=[]
  const arrows:{x:number;y:number;dx:number}[]=[]
  let x=0,y=0,start=0
  const atlas=withStationCanvas(()=>signs(station,[station]),{
    fillText:(name,x,y)=>printed.push({name,x,y}),
    measureText:name=>({width:17*name.length} as TextMetrics),
    translate(u,v){x=u;y=v},
    moveTo(u){start=u},
    lineTo(u){if(Math.abs(u-start)>50)arrows.push({x,y,dx:u-start})},
  })
  return {atlas,printed,arrows}
}

test('Aalto exit boards point at the same two streets from opposite walls',()=>{
  const station:Station={id:'2000102',fi:'Aalto-yliopisto',sv:'Aalto-universitetet',entrances:[],platform:[]}
  const {atlas,printed,arrows}=platformLabels(station)
  for(const side of [-1,1]){
    const row=atlas.rows-1-atlas.ribbon(side,42,4)
    const board=printed.filter(word=>Math.floor(word.y/160)===row)
    const position=(text:string)=>board.find(w=>w.name===text)!.x
    assert.ok(position('Aalto-yliopisto')<position('Aalto-universitetet'))
    assert.ok(position('Aalto-universitetet')<position('Aalto University'))
    for(const text of ['Tietotie','Datavägen','Ulos B'])assert.ok(side*(position(text)-512)>0)
    for(const text of ['Otaniementie','Otnäsvägen','Ulos A'])assert.ok(side*(position(text)-512)<0)
    const pointers=arrows.filter(a=>Math.floor(a.y/160)===row)
    assert.ok(pointers.some(a=>a.x<50&&a.dx<0))
    assert.ok(pointers.some(a=>a.x>970&&a.dx>0))
  }
  atlas.map.dispose()
})

test('Hakaniemi A and B have different street names but share the north landing',()=>{
  const {atlas,printed,arrows}=platformLabels({id:'1000105',fi:'Hakaniemi',sv:'Hagnäs',entrances:[],platform:[]})
  try{
    for(const side of [1,-1])for(const x of [22,90]){
      const row=atlas.rows-1-atlas.ribbon(side,x,83)
      const board=printed.filter(word=>Math.floor(word.y/160)===row)
      for(const name of ['Toinen linja','Andra linjen','Ulos A','Porthaninkatu','Porthansgatan','Ulos B'])
        assert.ok(board.some(w=>w.name===name),name)
      const pointers=arrows.filter(a=>Math.floor(a.y/160)===row)
      const direction=x<83?-side:side
      for(const half of [0,1])assert.ok(pointers.some(a=>Math.floor(a.x/512)===half&&a.dx*direction>0))
    }
  }finally{atlas.map.dispose()}
})

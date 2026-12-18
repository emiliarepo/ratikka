import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Batch,type Point,type Station} from '../web/metro/stations/frame.js'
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

test('Aalto exit boards point at the same two streets from opposite walls',t=>{
  const printed:{name:string;x:number;y:number}[]=[]
  const context={fillText:(name:string,x:number,y:number)=>printed.push({name,x,y}),fillRect(){},beginPath(){},arc(){},fill(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const station:Station={id:'2000102',fi:'Aalto-yliopisto',sv:'Aalto-universitetet',entrances:[],platform:[]}
  const atlas=signs(station,[station])
  for(const side of [-1,1]){
    const row=atlas.rows-1-atlas.ribbon(side,42,4)
    const board=printed.filter(word=>Math.floor(word.y/160)===row)
    const position=(text:string)=>board.find(w=>w.name===text)!.x
    assert.ok(position('Aalto-yliopisto')<position('Aalto-universitetet'))
    assert.ok(position('Aalto-universitetet')<position('Aalto University'))
    for(const text of ['Tietotie','Datavägen','Ulos B'])assert.ok(side*(position(text)-512)>0)
    for(const text of ['Otaniementie','Otnäsvägen','Ulos A'])assert.ok(side*(position(text)-512)<0)
    assert.ok(position('←')<80&&position('→')>944)
  }
  atlas.map.dispose()
})

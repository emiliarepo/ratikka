import assert from 'node:assert/strict'
import test from 'node:test'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import type {Opening,PaintedWall} from '../web/town/buildings/index.js'
import {CLOTHS,clothOf} from '../web/town/buildings/glass.js'
import {lanes} from '../web/town/buildings/residential/joinery.js'
import {createFitter,standing,stretched,unitsFor} from '../web/town/buildings/residential/units.js'
import {shopDoor,streetSign,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import {BoxGeometry,Color,MeshBasicMaterial} from 'three'

const before=levels.indexOf(initialLevel),HIGH=4,ULTRA=5
test.afterEach(()=>{startGraphics(before)})
const shop={x:10,y:2,width:6,kind:'cafe',name:'Kahvila',id:'n1'}
const row=(more:Partial<StreetRow>={}):StreetRow=>({wall:[0,0,30,0],doors:[],shops:[shop],street:{fi:'Siltasaarenkatu',sv:'Broholmsgatan',right:true,y:2},...more})

test('only Ultra gives a shop a door, inside its front and never beside the door of the house',()=>{
  startGraphics(HIGH)
  assert.equal(shopDoor(row(),shop),undefined)
  startGraphics(ULTRA)
  for(const id of ['n1','n2','n3','n4','n5'])for(const width of [2.3,3,9]){
    const door=shopDoor(row(),{...shop,id,width})!
    assert.ok(Math.abs(door.x-shop.x)+door.wide/2<=width/2+1e-9)
    assert.ok(door.wide<width/2)
  }
  assert.equal(shopDoor(row(),{...shop,width:1.8}),undefined)
  assert.equal(shopDoor(row({doors:[{x:14,y:2,label:'A'}]}),shop),undefined)
})

test('a street sign on Ultra has the size of a real plate at the same height',()=>{
  startGraphics(HIGH)
  const wide=streetSign(row())!
  startGraphics(ULTRA)
  const plate=streetSign(row())!
  assert.ok(plate.width<wide.width*.7&&plate.height<.4)
  assert.equal(plate.y,wide.y)
})

const wall={dx:1,dz:0,pitch:3,room:0,at:(u:number)=>({x:u,z:0})} as unknown as PaintedWall
const opening=(width:number,rhythm:number)=>({left:0,right:width,bottom:1,top:2.8,bay:[4,2,rhythm]}) as unknown as Opening
test('a pair of windows becomes two models with a pier between them, and an odd one none',()=>{
  const one=[...unitsFor(wall,opening(1.3,.3),'classic',false,7,0xc0b080)],two=[...unitsFor(wall,opening(2.4,.9),'classic',false,7,0xc0b080)]
  assert.equal(one.length,1)
  assert.deepEqual(one[0].size.map(v=>+v.toFixed(3)),[1.3,1.8])
  assert.equal(two.length,2)
  assert.ok(two[0].middle.x+two[0].size[0]/2<two[1].middle.x-two[1].size[0]/2-.1)
  assert.equal([...unitsFor(wall,opening(.3,.3),'classic',false,7,0xc0b080)].length,0)
})

test('an old window has a bench under its sill where nothing hangs below, and never at the pavement',()=>{
  const parts=(age:'classic'|'modern',bottom:number,free:boolean)=>[...unitsFor({...wall,bottom},opening(1.3,.3),age,false,7,0xc0b080,free)].map(u=>u.part)
  assert.deepEqual(parts('classic',-3,true),['window-classic','bench-classic'])
  assert.deepEqual(parts('classic',-3,false),['window-classic'])
  assert.deepEqual(parts('classic',.5,true),['window-classic'])
  assert.deepEqual(parts('modern',-3,true),['window-modern'])
})

test('the simple shape of a part knows from where its model takes over',()=>{
  const {fit,units,stands}=createFitter()
  fit('vent',[1,2,3,1,0],[.4,.2],{reach:25}).push([units[0].matrix,0x808080])
  const mesh=standing(new BoxGeometry(),new MeshBasicMaterial(),stands)!
  assert.equal(mesh.count,1)
  assert.deepEqual([...mesh.geometry.getAttribute('stand').array].map(v=>+v.toFixed(3)),[1,2.1,3,25])
  assert.ok(units[0].coat instanceof Color)
})

test('a part knows how high above the pavement it is, on a slope too',()=>{
  const {fit,units}=createFitter(x=>x/10)
  fit('vent',[10,5,0,1,0],[.4,.2])
  fit('vent',[20,5,0,1,0],[.4,.2])
  assert.deepEqual(units.map(u=>+u.above.toFixed(2)),[4,3])
})

test('every window has one of the known curtains, and a street has all of them',()=>{
  const seen=new Set(Array.from({length:256},(_,i)=>clothOf(i/255)))
  assert.deepEqual([...seen].toSorted((a,b)=>a-b),CLOTHS.map((_,i)=>i))
})

test('a part leaves room for the places of its copies, so that all parts share a shader',()=>{
  const of=(...numbers:number[])=>new Uint8Array(numbers)
  const shape=lanes(stretched({position:new Float32Array([-.65,0,0,.65,0,0,0,1.8,0]),normal:new Float32Array(9),open:of(0,200,255),wear:of(255,0,100),material:of(0,7,29),index:new Uint16Array([0,1,2])},{wide:1.3,high:1.8}),4)
  // Three counts eight names, one of them for the places. See `lanes`.
  assert.ok(Object.keys(shape.attributes).length<=7)
  // The shader reads sixteen bits as a number from -1 to 1, and must find the same three numbers again.
  const made=shape.getAttribute('made')
  assert.deepEqual([0,1,2].map(i=>[Math.round(made.getX(i)),Math.round(made.getY(i))]),[[-1,0],[1,0],[0,1]])
  assert.deepEqual([0,1,2].map(i=>{
    const both=Math.floor(made.getZ(i)*32767+.5),worn=Math.floor(both/256)
    return [both-256*worn,Math.round(worn/127*255),Math.floor(made.getW(i)*32767+.5)]
  }),[[0,255,0],[200,0,7],[255,100,29]])
})

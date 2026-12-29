import test from 'node:test'
import assert from 'node:assert/strict'
import {shelters} from '../web/town/ground/shelter.js'

const triangle=(y:number,down:boolean)=>down?[-900,y,-900,900,y,-900,-900,y,900]:[-900,y,-900,-900,y,900,900,y,-900]
const tile=(tri:number[],plants:[number,number,number,number,string,number][]=[])=>({key:'0_0',x:0,z:0,dim:194,factor:1 as const,h:new Int16Array(193**2).fill(300),
  ground:new Uint8Array(194**2),blocked:new Uint8Array(4657),plants,buildings:[{tri:Int16Array.from(tri)}]})
function kept(site:ReturnType<typeof tile>,stops:Parameters<typeof shelters>[2]=[]){
  const crowns:number[]=[],roofs:(readonly number[])[]=[]
  for(const _ of shelters([site],()=>[],stops,32,32,{round:(x,z,radius)=>{crowns.push(x,z,radius)},roof:corners=>{roofs.push(corners)}}));
  return {crowns,roofs}
}

test('a floor over a passage keeps the rain off, and a floor on the ground or a roof does not',()=>{
  assert.equal(kept(tile(triangle(700,true))).roofs.length,1)
  assert.equal(kept(tile(triangle(300,true))).roofs.length,0,'on the ground')
  assert.equal(kept(tile(triangle(420,true))).roofs.length,0,'too low to walk below')
  assert.equal(kept(tile(triangle(700,false))).roofs.length,0,'faces the sky')
})

test('trees shade the street by their height, and shrubs do not',()=>{
  const {crowns}=kept(tile([],[[80,3,80,12,'linden',1],[90,3,80,6,'linden',2],[85,3,85,1.5,'bush',3]]))
  assert.equal(crowns.length,6)
  assert.ok(crowns[2]>crowns[5]&&crowns[2]<=7)
})

test('the roof of a stop lies behind the edge of its platform, and a narrow stop has none',()=>{
  // The track runs east and the platform lies to its south.
  const d={side:1,width:3.8,points:[[96,3,96,1,0]] as [number,number,number,number,number][]}
  const {roofs}=kept(tile([]),[{d}])
  assert.equal(roofs.length,2)
  const z=roofs.flatMap(corners=>[corners[1],corners[3],corners[5]]),x=roofs.flatMap(corners=>[corners[0],corners[2],corners[4]])
  assert.ok(Math.min(...z)>96+1.35&&Math.max(...z)<96+1.35+3.8)
  assert.ok(Math.max(...x)-Math.min(...x)>6)
  assert.equal(kept(tile([]),[{d:{...d,width:2}}]).roofs.length,0)
})

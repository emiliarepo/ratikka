import test from 'node:test'
import assert from 'node:assert/strict'
import {shelters} from '../web/town/ground/shelter.js'
import {BoxGeometry,Group,Mesh,type BufferAttribute,MeshBasicMaterial,PlaneGeometry} from 'three'
import {chill,isPacked} from '../web/render/cold.js'
import {createOverhead} from '../web/scene/ears/overhead.js'

const triangle=(y:number,down:boolean)=>down?[-900,y,-900,900,y,-900,-900,y,900]:[-900,y,-900,-900,y,900,900,y,-900]
const tile=(tri:number[],plants:[number,number,number,number,string,number][]=[])=>({version:1 as const,key:'0_0',i:0,k:0,x:0,z:0,dim:194,factor:1 as const,edgePixels:null,props:[],h:new Int16Array(193**2).fill(300),
  ground:new Uint8Array(194**2),blocked:new Uint8Array(4657),plants,buildings:[{id:'b1',rings:[],tri:Int16Array.from(tri)}]})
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

test('the ears find the roof above them, and what it is made of',()=>{
  const stop={d:{side:1,width:3.8,points:[[96,3,150,1,0]] as [number,number,number,number,number][]}}
  const fronts={b1:[{wall:[60,30,72,30],doors:[],shops:[{id:'s1',kind:'cafe',name:'',x:6,y:3,width:4}]}]}
  const passage=tile(triangle(700,true),[[30,3,150,12,'linden',1]]),tiles=new Map([['0_0',passage]])
  const at=(x:number,z:number,y=4.7)=>{
    const ears=createOverhead({tiles,stops:[stop],fronts})
    for(let i=0;i<400;i++)ears.over({x,y,z},1)
    return {...ears.over({x,y,z},1)}
  }
  // The corners of the passage are 9 m to each side of the middle of the tile.
  assert.deepEqual(at(90,90),{share:1,drum:'stone'})
  assert.equal(at(90,90,9).share,0,'above the roof')
  assert.deepEqual(at(66,30.6),{share:1,drum:'cloth'})
  assert.equal(at(66,32).share,0,'a step in front of the cloth')
  assert.equal(at(61,30.6).share,0,'beside the shop')
  assert.deepEqual(at(96,154),{share:1,drum:'glass'})
  const tree=at(30.5,150)
  assert.ok(tree.share>.4&&tree.share<1&&tree.drum==='leaves')
  assert.equal(at(130,60).share,0)
})
test('the roof of a station is found in the shapes that it draws, and they stay packed',()=>{
  const roof=(x:number,y:number,clear=false)=>{
    const sheet=new Mesh(new PlaneGeometry(8,40,20,100),new MeshBasicMaterial({transparent:clear}))
    sheet.rotation.x=Math.PI/2
    sheet.position.set(x,y,0)
    return sheet
  }
  const station=new Group(),hall=new Mesh(new BoxGeometry(8,1.2,40),new MeshBasicMaterial()),post=new Mesh(new BoxGeometry(.2,9,.2),new MeshBasicMaterial()),floor=roof(0,0)
  hall.position.set(40,6,0)
  station.add(roof(0,4),roof(20,4,true),hall,post,floor)
  station.position.x=5
  station.updateMatrixWorld(true)
  station.traverse(o=>{if(o instanceof Mesh)(o as Mesh).geometry.computeBoundingSphere()})
  for(const {geometry:g} of [floor,station.children[0]] as Mesh[]){chill(g.attributes.position as BufferAttribute,false,0);if(g.index)chill(g.index,true,0)}
  const at=(x:number,y=1.7,z=3)=>{
    const ears=createOverhead({tiles:new Map(),stops:[],fronts:{},stations:()=>[station]}),eye={x,y,z}
    for(let i=0;i<2000;i++)ears.over(eye,1)
    return {...ears.over(eye,1)}
  }
  assert.deepEqual(at(5),{share:1,drum:'metal'})
  assert.deepEqual(at(25),{share:1,drum:'glass'})
  assert.deepEqual(at(45),{share:1,drum:'stone'})
  const edge=at(9).share
  assert.ok(edge>.2&&edge<.9,`${edge}`)
  assert.equal(at(12).share,0,'between two roofs')
  assert.equal(at(5,5.7).share,0,'on the roof')
  assert.ok(isPacked((station.children[0] as Mesh).geometry.attributes.position))
})
test('a roof that arrives with its tile is found without a step',()=>{
  const tiles=new Map<string,ReturnType<typeof tile>>(),ears=createOverhead({tiles,stops:[],fronts:{}}),eye={x:90,y:4.7,z:90}
  for(let i=0;i<50;i++)assert.equal(ears.over(eye,1).share,0)
  tiles.set('0_0',tile(triangle(700,true)))
  for(let i=0;i<400;i++)ears.over(eye,1)
  assert.equal(ears.over(eye,1).share,1)
})

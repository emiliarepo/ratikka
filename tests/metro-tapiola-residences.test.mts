import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Group,Raycaster,Vector3} from 'three'
import type {Tile} from '../web/town/ground/spatial.js'
import {ainoaResidences} from '../web/stations/metro/tapiola/residences.js'
import {fitTile} from '../web/stations/metro/tapiola/street.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

function block(id:string):Tile{
  return {version:1,i:0,k:0,key:'0_0',factor:1,x:0,z:0,dim:194,plants:[],props:[],edgePixels:null,
    h:new Int16Array(),ground:new Uint8Array(),blocked:new Uint8Array(),
    buildings:[{id,top:45,tri:new Int16Array(),rings:[[[[0,0],[34,0],[34,8],[36,8],[36,19],[2,19],[2,8],[0,8]]]]}]}
}

test('Kirjokansi slabs project on both long walls and the two eaves rise from a central valley',()=>{
  const group=new Group()
  const release=ainoaResidences(block('bw713901959'),group)
  function hit(x:number,y:number,z:number,dy:number,dz:number){
    return new Raycaster(new Vector3(x,y,z),new Vector3(0,dy,dz)).intersectObject(group)[0]?.point
  }
  assert.ok(hit(12,26.4,-5,0,1).z < -1)
  assert.ok(hit(12,26.4,25,0,-1).z > 20)
  assert.ok(hit(12,50,-1,-1,0).y>46)
  assert.ok(hit(12,50,20,-1,0).y>46)
  assert.ok(hit(12,50,8,-1,0).y<45.5)
  assert.equal(hit(12,12,-5,0,1),undefined)
  const terrace=new Raycaster(new Vector3(5.94,43.8,-5),new Vector3(0,0,1)).intersectObject(group)
  assert.ok(terrace[1].distance-terrace[0].distance>.05,'top floor post stands clear of glazing')
  release()
  assert.equal(group.children.length,0)
  for(const id of ['bw713901958','bw1012764546','bw496361776','bw931664030']){
    const dispose=ainoaResidences(block(id),group)
    assert.equal(group.children.length,0)
    dispose()
  }
})

test('Fitted public tiles keep all five towers clear of station cuts',{skip:!geometryDir},async()=>{
  const {ground}=geometry(['-42_-3','-42_-4','-41_-4','-41_-3'])
  const group=new Group()
  let count=0
  for(const tile of ground.tiles.values()){
    const fitted=await fitTile(tile)
    const release=ainoaResidences(fitted,group)
    const bounds=new Box3().setFromObject(group)
    if(tile.key==='-41_-3')assert.ok(bounds.isEmpty())
    else{
      assert.equal(group.children.length,1)
      assert.ok(bounds.min.y>17)
      const towers=fitted.buildings.filter(b=>['bw713901959','bw713901960','bw713901961','bw496361774','bw496361775'].includes(b.id))
      count+=towers.length
      for(const b of towers){
        const ring=b.rings[0][0]
        const x=ring.reduce((s,p)=>s+p[0],0)/ring.length,z=ring.reduce((s,p)=>s+p[1],0)/ring.length
        const hits=new Raycaster(new Vector3(x,60,z),new Vector3(0,-1,0)).intersectObject(group)
        assert.ok(hits[0]?.point.y>Number(b.top),b.id)
      }
    }
    release()
  }
  assert.equal(count,5)
})

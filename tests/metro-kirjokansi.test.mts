import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,Vector3} from 'three'
import type {Tile} from '../web/town/ground/spatial.js'
import {ainoaGarden} from '../web/stations/metro/tapiola/kirjokansi.js'

// Packed roof of bw542372266, excluding walls and street-level cuts.
function retailTile():Tile{
  const outline=[[-13602,2836],[-7663,1233],[-3477,64],[-3718,-813],[-2437,-1165],
    [-2186,-289],[-2126,-305],[-916,4029],[454,8822],[-11004,11978]]
  const tri=Int16Array.from([0,9,8,1,0,8,2,1,8,3,2,8,5,4,3,7,6,5,8,7,5,3,8,5]
    .flatMap(i=>[outline[i][0],2660,outline[i][1]]))
  return {version:1,i:-41,k:-4,key:'-41_-4',x:-7872,z:-768,dim:194,factor:1,
    buildings:[{id:'bw542372266',rings:[],tri}],plants:[],props:[],edgePixels:null,
    h:new Int16Array(),ground:new Uint8Array(),blocked:new Uint8Array(),walls:[]}
}

test('Kirjokansi stays inside the retail roof and outside all four tower envelopes',()=>{
  const group=new Group(),dispose=ainoaGarden(retailTile(),group)
  assert.equal(group.children.length,1)
  const mesh=group.children[0]
  assert.ok(mesh instanceof Mesh)
  const points=mesh.geometry.getAttribute('position'),p=new Vector3()
  let high=0
  for(let i=0;i<points.count;i++){
    p.fromBufferAttribute(points,i)
    high=Math.max(high,p.y)
    const {x,z}=p.sub(new Vector3(-7912.02,0,-643.64)).applyAxisAngle(new Vector3(0,1,0),-.269)
    assert.ok(x>5&&x<114&&z>5&&z<90&&p.y>26.5)
    for(const [l,r,n,s] of [[0,37,22,41],[56,77,0,33],[33,53,58,94],[74,110,64,84]])
      assert.ok(x<l-2||x>r+2||z<n-2||z>s+2,'tower clearance at '+[x,z])
  }
  assert.ok(high>30)
  dispose()
  assert.equal(group.children.length,0)
})

test('other tiles, adjacent buildings and changed render roofs receive no garden',()=>{
  const group=new Group(),tile=retailTile(),mall=tile.buildings[0]
  ainoaGarden({...tile,key:'-42_-4'},group)
  ainoaGarden({...tile,buildings:[{...mall,id:'bw45768278'}]},group)
  mall.renderTri=Float64Array.from(mall.tri)
  mall.renderTri[1]=1353
  ainoaGarden(tile,group)
  assert.equal(group.children.length,0)
})

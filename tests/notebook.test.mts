import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {Notebook} from '../web/ui/notebook.js'
import {scenes} from '../web/life/sketches/scenes.js'
import {scenes as stops} from '../web/life/encounters/index.js'
import {lineStock} from '../web/vehicles/metro-stock.js'
import {lineStocks} from '../web/vehicles/train-type.js'

test('undiscovered pages give hints only and unknown finds never join the book',()=>{
  const book=new Notebook(['unlisted','x54','x54'],{})
  assert.deepEqual([...book.found],['x54'])
  const vehicles=book.page(false,'')
  assert.match(vehicles,/Artic X54/)
  assert.doesNotMatch(vehicles,/X34|unlisted/)
  assert.match(vehicles,/In the city centre/)
  const streets=book.page(false,'','Street scenes')
  assert.match(streets,/Kivistö/)
  assert.doesNotMatch(streets,/bucket|<li><div><svg/i)
  assert.doesNotMatch(book.page(false,'','Stations'),/Lentoasema/)
})

test('an active scene needs a sustained look, and returning does not announce it twice',()=>{
  const book=new Notebook(null,{})
  const scene=scenes.find(s=>s.id==='ampari')!
  const camera=new PerspectiveCamera(65,1,.1,100)
  const game={walking:true,stock:'x54',pose:scene}
  const street={game,camera,fleet:{visible:[]},hetki:{cast:[]},scenes:{playing:{id:scene.id,t:0}}}
  const look=(z:number,start:number)=>{
    camera.position.set(scene.x,scene.y+1.5,scene.z+z)
    camera.updateMatrixWorld()
    return Array.from({length:6},(_,i)=>book.observe(start+i*150,street))
  }
  assert(!look(12,0).some(Boolean))
  street.scenes.playing.t=1
  assert(!look(-12,900).some(Boolean))
  assert(!look(40,1800).some(Boolean))
  assert.deepEqual(look(12,2700),[0,0,0,0,0,1])
  assert(!look(12,3600).some(Boolean))
  assert.deepEqual([...book.found],['ampari'])
  assert.match(new Notebook([...book.found],{}).page(false,'','Street scenes'),/Free buckets/)
})

test('boarding counts even when the driver cannot see their own tram',()=>{
  const book=new Notebook(null,{})
  const game={walking:false,stock:'x54',pose:{x:0,y:0,z:0}}
  const fleet={visible:[{stock:'valmet',pos:{x:0,y:0,z:-25}},{stock:'x34',pos:{x:0,y:0,z:25}}]}
  const camera=new PerspectiveCamera(65,1,.1,100)
  const view={camera,game,fleet,hetki:{cast:[]},scenes:{playing:undefined}}
  assert.deepEqual(Array.from({length:6},(_,i)=>book.observe(i*150,view)),[0,0,0,0,0,2])
  assert.deepEqual([...book.found],['x54','valmet'])
})

test('every sketch and train in the notebook belongs to the playable catalogue',()=>{
  const cast=[...scenes.map(s=>s.id),...stops.map(s=>s.code)]
  const vehicles=['x34','x54','valmet',...lineStock.M1,...lineStocks('R'),...lineStocks('I')]
  const book=new Notebook([...cast,...vehicles],{})
  for(const section of ['Street scenes','Vehicles'] as const){
    const page=book.page(false,'',section)
    const rows=page.match(/<li>/g)?.length
    assert.ok(rows)
    assert.equal(page.match(/<li><div><svg/g)?.length,rows)
  }
})

test('each train has its own silhouette even without the livery',()=>{
  const ids=['sm2','sm4','sm5','sm7','M100','M200','M300']
  const page=new Notebook(ids,{}).page(false,'')
  const drawings=Array.from(page.matchAll(/<li><div>(<svg.*?<\/svg>)/gs),m=>m[1].replace(/#[\da-f]{6}/gi,''))
  assert.equal(drawings.length,ids.length)
  assert.equal(new Set(drawings).size,ids.length)
  for(const drawing of drawings)assert.doesNotMatch(drawing,/NaN|undefined/)
})

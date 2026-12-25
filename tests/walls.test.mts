import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {stepWalker} from '../web/core/stride.js'
import {radius,type Polygon} from '../web/town/buildings/walls.js'

const box=(x:number,z:number,u:number,v:number):Polygon[number]=>[[x,z],[u,z],[u,v],[x,v]]
function street(...polys:Polygon[]){
  const g=new Ground({cells:['0_0','1_0'],materials:['pavement','ballast'],sea:0},{bridges:[],platforms:[]})
  for(const i of [0,1]){
    g.tiles.set(i+'_0',{version:1,i,k:0,x:i*192,z:0,key:i+'_0',factor:1,dim:194,plants:[],props:[],buildings:[],edgePixels:null,
      h:new Int16Array(193**2).fill(200),ground:new Uint8Array(194**2),
      blocked:new Uint8Array(4657),walls:polys.map((poly,j)=>['b'+j,poly])})
  }
  return g
}
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)

test('a single destination tile protects cross-cell facades, courtyards and spawn clearance',()=>{
  const g=street([box(185,8,207,24),box(193,12,204,21)])
  g.tiles.delete('0_0')
  assert.equal(g.surface(192.1,14).blocked,true)
  assert.equal(g.surface(193.2,14).blocked,true)
  assert.equal(g.surface(194,14).blocked,false)
  const p=g.spawn(195,10)
  assert.ok(p&&!g.surface(p.x,p.z).blocked)
  const tile=g.tiles.get('1_0')
  assert.ok(tile)
  tile.ground.fill(1)
  assert.equal(g.spawn(194,14,1),null)
})

test('strict landing probes cannot tunnel or slide, steering slides across seams',()=>{
  const g=street([box(192.1,1,192.12,35)])
  const p=g.surface(190,8)
  assert.equal(g.move(p,5,1),false)
  assert.equal(p.x,190)
  assert.ok(g.move(p,5,1,true))
  close(p.x,192.1-radius);close(p.z,9)
  assert.ok(g.move(p,-1,0,true))
  close(p.x,191.1-radius)
})

test('glancing vertex contact between clear endpoints and acute inside corner',()=>{
  const g=street([box(10,10,20,20)])
  const v=(10-.318/Math.SQRT2),p=g.surface(v-.07,v+.07)
  assert.ok(!p.blocked&&!g.surface(v+.07,v-.07).blocked)
  assert.equal(g.move(p,.14,-.14),false)
  const wedge=street([[[5,5],[35,10],[35,25],[5,25]]],[box(5,1,35,4.7)])
  const q=wedge.surface(30,6)
  for(let i=0;i<400;i++){
    wedge.move(q,-.22,.025,true)
    assert.ok(!wedge.surface(q.x,q.z).blocked)
    assert.ok(q.x>7)
  }
  assert.ok(q.x<7.2)
})

test('open passage, elevated deck, and blocked railing keep separate occupancy',()=>{
  const g=street([box(5,5,20,10)],[box(5,11,20,20)])
  const p=g.surface(3,10.5)
  assert.ok(g.move(p,20,0))
  g.levels.at=(x,z)=>({x,z,y:9,blocked:x>18,kind:'walk',left:1,right:1,s:0,lateral:0,source:'deck',object:{way:'deck',kind:'walk',a:0,b:1,left:1,right:1,points:[]}})
  const q=g.surface(3,8)
  assert.ok(g.move(q,14,0))
  assert.equal(g.move(q,2,0),false)
})

const dir=new URL('../web/city/',import.meta.url)
const path=new URL('tiles/0_0.rc',dir)
test('Aleksanterinkatu 36b running turn against the actual drawn facade',{skip:!existsSync(path)},t=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  if(!tile.walls)return t.skip('Rebake RC tiles with wall outlines')
  const g=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),{bridges:[],platforms:[]})
  g.tiles.set(tile.key,tile)
  const building=tile.buildings.find(b=>b.id==='b741307')
  assert.ok(building)
  const tri=building.tri
  // The front that the walker runs along, as the tile stops people at it.
  const ring=tile.walls.find(([id])=>id==='b741307')![1][0]
  const front=ring.map((a,i)=>[a,ring[(i+1)%ring.length]]).find(([a,b])=>
    Math.min(a[0],b[0])<141&&Math.max(a[0],b[0])>141.4&&Math.abs(a[1]+(b[1]-a[1])*(141.225-a[0])/(b[0]-a[0])-109.385)<.05)
  assert.ok(front)
  const [[ax,az],[bx,bz]]=front,length=Math.hypot(bx-ax,bz-az)
  const facing=Math.sign((109.385-1-az)*(bx-ax)-(141.225-ax)*(bz-az))/length
  const gap=(x:number,z:number)=>facing*((z-az)*(bx-ax)-(x-ax)*(bz-az))
  let faces=0
  for(let i=0;i<tri.length;i+=9){
    if([0,3,6].every(j=>Math.abs(gap(96+tri[i+j]/100,96+tri[i+j+2]/100))<.01))faces++
  }
  assert.ok(faces>=2)
  assert.equal(localSurface(tile,141.23,109.485).blocked,false)
  assert.ok(g.surface(141.23,109.485).blocked)
  for(const hz of [10,15,60,120])for(const turn of [-1,1]){
    const p={...g.surface(141.1263268,107.3874356),bearing:Math.PI-.04936}
    const velocity={x:0,z:0}
    let closest=Infinity
    for(let i=0;i<2.2*hz;i++){
      stepWalker<typeof p>(p,velocity,{forward:1,run:true,turn:i/hz>.7?turn*1.08:0},1/hz,g)
      closest=Math.min(closest,gap(p.x,p.z))
    }
    close(closest,radius)
    assert.ok(Math.abs(p.x-141.225)>3)
  }
})

test('Ympyrätalo has two open arcades but a solid core and shopfronts',{skip:!existsSync(path)},t=>{
  const g=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),{bridges:[],platforms:[]})
  for(const key of ['0_-7','0_-6','1_-7','1_-6']){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/'+key+'.rc',dir))).toString()))
    if(!tile.walls)return t.skip('Rebake RC tiles with wall outlines')
    g.tiles.set(key,tile)
  }
  for(const sign of [-1,1]){
    const x=sign*Math.cos(20*Math.PI/72),z=sign*Math.sin(20*Math.PI/72)
    const p=g.surface(163.54+x*39,-1166.22+z*39)
    assert.ok(!p.blocked)
    assert.ok(g.move(p,-22*x,-22*z))
    assert.equal(g.move(p,-4*x,-4*z),false)
    assert.ok(g.surface(163.54+sign*35,-1166.22).blocked)
  }
})

test('an optician sells glasses, and houses without a mapped shop keep the trades they had', async () => {
  const { COMMON, TRADES, tradeOf } = await import('../web/town/buildings/shopfronts/room.js');
  assert.equal(TRADES[tradeOf('optician')], 'glasses');
  assert.equal(TRADES[tradeOf('pharmacy')], 'pharmacy');
  assert.deepEqual(TRADES.slice(0, COMMON), ['cafe', 'clothes', 'food', 'books', 'flowers', 'salon', 'pub', 'pharmacy']);
});

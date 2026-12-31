import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {complete} from '../web/core/works.js'
import {pavementSites as prepare,footprintOf,sizes} from '../web/town/buildings/shopfronts/pavement.js'
import {wares} from '../web/town/buildings/shopfronts/wares.js'
import {Solids} from '../web/town/ground/solids.js'
import {DoubleSide,Mesh,MeshBasicMaterial,MeshLambertMaterial,Raycaster,Vector3,type Object3D} from 'three'
import {buildingKit} from '../web/town/buildings/index.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {createKivitalo} from '../web/town/buildings/stone/index.js'
import {generatedRows,streetRows,streetSign,visibleStreetRows,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import {hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'
import {replacements} from '../web/town/landmarks/replacements.js'

const row=(right:boolean,shops:StreetRow['shops']=[]):StreetRow=>({wall:[0,0,30,0],doors:[],shops,
  street:{fi:'Siltasaarenkatu',sv:'Broholmsgatan',right,y:2}})

test('a street sign hangs at its end of the wall, and above the sign of a shop there',()=>{
  const left=streetSign(row(false))!,right=streetSign(row(true))!
  assert.ok(left.x-left.width/2>.2&&right.x+right.width/2<29.8)
  assert.equal(streetSign({...row(true),street:null}),undefined)
  const shop={x:25,y:2,width:8,kind:'cafe',name:'Kahvila',id:'n1'}
  assert.ok(streetSign(row(true,[shop]))!.y>right.y+.5)
  assert.equal(streetSign(row(false,[shop]))!.y,left.y)
})

test('a shop leaves out the doorway that a station cuts in its wall',()=>{
  const shop={x:6,y:2,width:10,kind:'pharmacy',name:'Apteekki',id:'n1'},far={...shop,x:20,width:6,id:'n2'}
  const doorway=(from:number,to:number,low=2):Parameters<typeof visibleStreetRows>[1]=>({decorationCut:corners=>
    Math.max(...corners.map(p=>p[0]))>from&&Math.min(...corners.map(p=>p[0]))<to&&
    Math.max(...corners.map(p=>p[1]))>low&&Math.min(...corners.map(p=>p[1]))<low+2.6})
  const spans=(door:ReturnType<typeof doorway>)=>visibleStreetRows([row(false,[shop,far])],door)[0].shops
    .map(({id,x,width})=>[id,+(x-width/2).toFixed(1),+(x+width/2).toFixed(1)])
  assert.deepEqual(spans(doorway(2,6)),[['n1',6,11],['n2',17,23]],'the strip of one metre beside the door goes')
  assert.deepEqual(spans(doorway(4,6)),[['n1',1,4],['n1',6,11],['n2',17,23]])
  assert.deepEqual(spans(doorway(0,12)),[['n2',17,23]])
  assert.deepEqual(spans(doorway(12,15)),[['n1',1,11],['n2',17,23]],'a door between shops takes nothing')
  assert.deepEqual(spans(doorway(2,6,-1.5)),[['n1',1,11],['n2',17,23]],'nor does a stair below them')
  const hangs=(door:ReturnType<typeof doorway>)=>streetSign(visibleStreetRows([row(false)],door)[0])!.y
  assert.ok(hangs(doorway(1,4))>hangs(doorway(12,15))+.5,'the street sign hangs above the sign of a station door')
})

const city=new URL('../web/city/',import.meta.url)
test('nothing on a house stands in front of its street sign',{skip:!existsSync(new URL('fronts.json',city))},()=>{
  const fronts=JSON.parse(readFileSync(new URL('fronts.json',city),'utf8')) as Record<string,unknown>
  const kit=buildingKit({},replacements),ray=new Raycaster(),flat=new MeshBasicMaterial({side:DoubleSide})
  kit.fronts=fronts
  const kits=[createResidential(fronts),createKivitalo(fronts,undefined,replacements)]
  const tiles=new Map<string,Tile|undefined>(),drawn=new Map<Tile,Mesh[]>()
  function read(key:string){
    const file=new URL('tiles/'+key+'.rc',city)
    if(!tiles.has(key))tiles.set(key,existsSync(file)?hydrate(JSON.parse(gunzipSync(readFileSync(file)).toString())):undefined)
    return tiles.get(key)
  }
  function parts(tile:Tile){
    const known=drawn.get(tile),meshes:Mesh[]=[]
    if(known)return known
    const roots:(Object3D|null|undefined)[]=[kit.build(tile,new Set()),...kits.map(k=>k.makeTile(tile,0))]
    for(const root of roots){
      root?.updateMatrixWorld(true)
      root?.traverse(o=>{if(o instanceof Mesh){o.material=flat;meshes.push(o)}})
    }
    drawn.set(tile,meshes)
    return meshes
  }
  let signs=0
  for(const [id,value] of Object.entries(fronts))for(const row of streetRows(value)){
    const sign=streetSign(row)
    if(!sign)continue
    signs++
    const [x,z,u,v]=row.wall,length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    const at=(along:number,out:number):[number,number]=>[x+dx*along-dz*out,z+dz*along+dx*out]
    const [cx,cz]=at(sign.x,0),i=Math.floor(cx/192),k=Math.floor(cz/192)
    // A house belongs to one tile, and can reach into the next.
    const around=[-1,0,1].flatMap(a=>[-1,0,1].map(b=>read((i+a)+'_'+(k+b)))).filter(t=>t!==undefined)
    const meshes=around.filter(t=>t.i===i&&t.k===k||t.buildings.some(b=>b.id===id)).flatMap(parts)
    let wall=0
    for(let i=0;i<=20;i++)for(let j=0;j<=10;j++){
      const [a,c]=at(sign.x+sign.width*(i/20-.5),2.5)
      ray.set(new Vector3(a,sign.y+sign.height*(j/10-.5),c),new Vector3(dz,0,-dx))
      ray.far=4
      const hit=ray.intersectObjects(meshes,false)[0]
      if(!hit)continue
      wall++
      assert.ok(2.5-hit.distance<sign.out,`${id} ${row.street?.fi}: ${(2.5-hit.distance).toFixed(3)} m`)
    }
    assert.ok(wall>200,`${id} ${row.street?.fi} hangs on its wall`)
  }
  assert.ok(signs>10)
})

test('the belt course clears the shop lettering at Kaisaniemenkatu 4',{skip:!existsSync(new URL('tiles/0_-1.rc',city))},()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/0_-1.rc',city))).toString()))
  const house=tile.buildings.find(b=>b.id==='b746210')
  assert.ok(house)
  const trim=createResidential({}).makeTile(tile,0)
  assert.ok(trim)
  const flat=new MeshBasicMaterial({side:DoubleSide})
  trim.updateMatrixWorld(true)
  trim.traverse(o=>{if(o instanceof Mesh)o.material=flat})
  let checked=0
  for(const {wall:[x,z,u,v],shops} of generatedRows(tile,house))for(const shop of shops){
    const l=Math.hypot(u-x,v-z),dx=(u-x)/l,dz=(v-z)/l
    const a=x+dx*shop.x,c=z+dz*shop.x
    if(Math.hypot(a-52.36,c+165.16)>1)continue
    for(const h of [2.91,3,3.1]){
      const ray=new Raycaster(new Vector3(a-dz*2,shop.y+h,c+dx*2),new Vector3(dz,0,-dx),0,2-.26)
      assert.equal(ray.intersectObject(trim,true).length,0)
    }
    checked++
  }
  assert.equal(checked,1)
})

const pavementSites=(...args:Parameters<typeof prepare>)=>complete(prepare(...args))
function pavement(width=5):Tile{
  const ground=new Uint8Array(194**2).fill(7)
  ground.fill(6,11*194,(11+width)*194)
  return {version:1,i:0,k:0,key:'0_0',x:0,z:0,factor:1,dim:194,h:new Int16Array(193**2),
    ground,blocked:new Uint8Array(4657),edgePixels:null,props:[],plants:[],buildings:[]}
}
const shop=(kind:string):StreetRow=>({wall:[10,10,26,10],doors:[],
  shops:[{kind,id:'v1',name:'A',width:8,x:8,y:0}]})

test('the board has feet down to the lowest paving allowed under it',()=>{
  const material=new MeshLambertMaterial({side:DoubleSide})
  const board=wares('board',1,material),mesh=new Mesh(board.geometry,material)
  for(const side of [-1,1])for(const end of [-1,1]){
    const ray=new Raycaster(new Vector3(side*.27,-.1,end),new Vector3(0,0,-end),0,1)
    const [foot]=ray.intersectObject(mesh)
    assert.ok(foot&&Math.abs(foot.point.z)<=sizes.board[1]/2)
  }
  board.geometry.dispose()
  board.dispose()
  material.dispose()
})

test('each display fits its own bay, leaves the entrance clear and yields to a narrow footway',()=>{
  for(const [kind,piece] of Object.entries({cafe:'table',florist:'flowers',clothes:'rail',bakery:'table',greengrocer:'crate',books:'board'})){
    const row=shop(kind),sites=pavementSites(pavement(),[row],[],()=>true)
    const display=sites.find(s=>s.kind===piece)
    assert.ok(display,kind)
    const [half,depth]=sizes[display.kind]
    assert.ok(display.x-half>=14&&display.x+half<=22)
    assert.ok(display.z+depth/2+1.8<=15)
    assert.ok(display.x+half<21.34-1)
    assert.ok(!pavementSites(pavement(2),[row],[],()=>true).some(s=>footprintOf(s)))
  }
})

test('parked furniture avoids the approach to a crossing, a stair, a stop, a platform and a house entrance',()=>{
  const row=shop('cafe'),tile=pavement()
  const origin={x:16,z:11,tx:1,tz:0}
  const blocked=[{...tile,crosswalks:{a:[0,0,0,[[1300,1230,2000,1230,2000,1270,1300,1270]]]}},
    {...tile,flights:[{...origin,y:0,width:4,count:10,run:.3,landing:0,rise:.2,source:['a','b'] as const}]}]
  for(const t of blocked)assert.ok(!pavementSites(t,[row],[],()=>true).some(s=>s.kind==='table'))
  assert.deepEqual(pavementSites(tile,[row],[{origin,sign:{width:3}}],()=>true),[])
  assert.deepEqual(pavementSites(tile,[row],[],()=>false),[])
  const door={x:15.5,z:10}
  assert.ok(pavementSites(tile,[row],[],()=>true,[door]).every(s=>!footprintOf(s)||Math.abs(s.x-door.x)>=sizes[s.kind][0]+1))
})

test('the same table makes both walkers go round it and leaves no obstacle when packed away',()=>{
  const solids=new Solids({move:()=>true})
  const table=pavementSites(pavement(),[shop('cafe')],[],()=>true).find(s=>s.kind==='table')!
  const pole={x:12,y:0,z:14,r:.12}
  solids.stand([pole])
  solids.furnish([footprintOf(table)!])
  assert.equal(solids.free(table),false)
  assert.notEqual(solids.aside(table,0,1,0).z,table.z)
  solids.furnish([])
  assert.equal(solids.free(table),true)
  assert.equal(solids.aside(table,0,1,0).z,table.z)
  assert.equal(solids.free(pole),false)
})

test('a later shop around a corner cannot take the walking strip of the first',()=>{
  const front=shop('books'),side:StreetRow={...front,wall:[13.93,16.78,13.93,.78]}
  const boards=(...rows:StreetRow[])=>pavementSites(pavement(9),rows,[],()=>true).filter(s=>s.kind==='board')
  assert.equal(boards(front).length,1)
  assert.equal(boards(side).length,1)
  assert.deepEqual(boards(front,side),boards(front))
})

test('the first belt course on a sloping street stays out of the pavement',{skip:!existsSync(new URL('tiles/0_-8.rc',city))},()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/0_-8.rc',city))).toString()))
  const fronts:unknown=JSON.parse(readFileSync(new URL('fronts.json',city),'utf8'))
  const kit=buildingKit({})
  kit.fronts=fronts
  const house=kit.build(tile,new Set(),true)
  const trim=createResidential(fronts,{mobile:false,level:{passes:2}}).makeTile(tile,0)
  assert.ok(house&&trim)
  trim.updateMatrixWorld(true)
  house.updateMatrixWorld(true)
  // Kolmas linja 19. Look straight into the wall where the cream strip
  // used to emerge from the pavement below the first window.
  const normal=new Vector3(.787,0,.616).normalize()
  const ray=new Raycaster(new Vector3(115.208,23.01,-1512.741).addScaledVector(normal,.5),normal.negate(),0,.9)
  assert.ok(ray.intersectObjects([house,trim],true)[0]?.object===house,'Keep the first belt course above the uphill pavement')
})

for(const [key,id,stores] of [
  ['-68_5','bw22873940',1], // long department store
  ['8_-65','bw22897959',1], // a side wall also faces paving
  ['-4_-36','bw290002114',1], // Maunula supermarket
  ['-42_-3','bw713901958',0], // AINOA has an authored podium
  ['-42_-5','bw394608432',7], // Tapiola shops
  ['29_-40','bw18591914',1], // Kivikonlaita
  ['-42_-3','bw1175012008',0], // commercial use above street level
  ['30_-45','bw25501899',0], // office
] as const){
  test('retail entrances and pavement at '+id,{skip:!existsSync(new URL('tiles/'+key+'.rc',city))},()=>{
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/'+key+'.rc',city))).toString()))
    const house=tile.buildings.find(b=>b.id===id)
    assert.ok(house)
    const rows=generatedRows(tile,house)
    const shops=rows.flatMap(row=>row.shops)
    assert.equal(shops.filter(s=>s.store!=='display').length,stores)
    if(!stores)return
    if(stores===1){
      assert.equal(new Set(shops.map(s=>s.id)).size,1)
      assert.ok(shops.reduce((sum,s)=>sum+s.width,0)<=43)
      const front=rows[0].shops
      assert.equal(front[Math.floor(front.length/2)].store,'entry')
    }
    if(id==='bw290002114')assert.ok(shops.every(s=>s.kind==='supermarket'))
    for(const {wall:[x,z,a,c],shops} of rows){
      const length=Math.hypot(a-x,c-z),dx=(a-x)/length,dz=(c-z)/length
      assert.ok(length>=24&&shops.length>=2)
      for(const shop of shops){
        const ground=localSurface(tile,x+dx*shop.x-dz*2,z+dz*shop.x+dx*2)
        assert.ok(!ground.blocked&&Math.abs(ground.y-shop.y)<.01)
        assert.ok(shop.x>=shop.width/2-.001&&shop.x+shop.width/2<=length+.001)
      }
    }
    for(const override of [{landmark:'other'},{floors:4},{mesh:true},{kind:'works'}]){
      assert.equal(generatedRows(tile,{...house,...override}).length,0)
    }
    const blocked=new Uint8Array(tile.blocked.length).fill(255)
    assert.equal(generatedRows({...tile,blocked},{...house}).length,0)
  })
}

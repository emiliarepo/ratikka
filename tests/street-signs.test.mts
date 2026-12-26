import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3,type Object3D} from 'three'
import {buildingKit} from '../web/town/buildings/index.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {createKivitalo} from '../web/town/buildings/stone/index.js'
import {generatedRows,streetRows,streetSign,visibleStreetRows,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import {hydrate,type Tile} from '../web/town/ground/spatial.js'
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

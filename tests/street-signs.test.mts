import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3,type Object3D} from 'three'
import {buildingKit} from '../web/town/buildings/index.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {createKivitalo} from '../web/town/buildings/stone/index.js'
import {streetRows,streetSign,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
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

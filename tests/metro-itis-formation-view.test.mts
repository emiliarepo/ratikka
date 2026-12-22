import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Raycaster,Vector3} from 'three'
import {readEastService,readMetro,readTapiolaPreview} from '../web/travel/metro/data.js'
import {readItisFormation} from '../web/stations/metro/itakeskus/formation-mask.js'
import {createItisWestApproach} from '../web/stations/metro/itakeskus/west-approach.js'
import {paint} from '../web/render/mesh.js'

const fixture=process.env.METRO_ITIS_VIEW??'.local/formation-stage/itis-west-formation-view.rc'
const PACK='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
const CITY='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
const TRENCH='7b2f1381c8e7b7957345dfdc5d08221a973f9431441465d019e4edd45117ecf1'
const path='web/city/metro-east-preview.rc'
const skip=!existsSync(fixture)||!existsSync(path)

test('Only the optional exact sky/formation receipt qualifies the private masked approach',{skip},()=>{
  const plan=JSON.parse(readFileSync(fixture,'utf8'))
  const sha=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex')
  assert.equal(sha(path),PACK)
  assert.equal(sha('web/city/city.json'),CITY)
  assert.equal(sha('web/city/itis-west-trench-study.rc'),TRENCH)
  assert.equal(readItisFormation(plan,PACK,CITY,TRENCH),true)
  for(const mutation of [{apronTop:7},{firstCoveredPanel:20},{apronFallbackOnly:false},{fineLip:[3,3]},{surveyedUnderside:true}]){
    assert.throws(()=>readItisFormation({...plan,...mutation},PACK,CITY,TRENCH),/exact|matching/)
  }
  assert.throws(()=>readItisFormation(plan,PACK,CITY,undefined),/matching/)
  const raw=JSON.parse(gunzipSync(readFileSync(path)).toString())
  assert.throws(()=>readMetro(raw))
  assert.throws(()=>readTapiolaPreview(raw))
  const service=readEastService(raw),mat=paint(),old=createItisWestApproach(service.directions,service.stations,mat)
  assert.equal(old.ground,undefined)
  old.dispose();mat.dispose()
})

test('there is a physical floor under every hidden zone, and current upper roads and open fine terrain are retained',{skip},()=>{
  const data=readEastService(JSON.parse(gunzipSync(readFileSync(path)).toString()))
  const mat=paint(),fit=createItisWestApproach(data.directions,data.stations,mat,true)
  const ground=fit.ground!,bed=fit.group.getObjectByName('Itis west rail formation')!
  const retaining=fit.group.getObjectByName('Itis west measured shoulder returns')
  assert.ok(retaining instanceof Mesh)
  const verts=retaining.geometry.getAttribute('position')
  assert.ok(verts.count>20)
  for(let i=0;i<verts.count;i++)assert.ok(verts.getY(i)<=6.35001,'Do not reconstruct the unsurveyed upper road as a free panel')
  fit.group.updateMatrixWorld(true)
  const r=new Raycaster(),direction=new Vector3(0,-1,0),eye=new Vector3()
  for(const [x,y,z] of [[7160.840691,5.768539,-4399.462443],[7163.847795,5.6,-4402.38735],
    [7166.276785,5.6,-4401.454617],[7164.944,6.718,-4423.912]]){
    assert.ok(ground.contains(x,y,z),JSON.stringify({x,y,z}))
    assert.equal(ground.contains(x,10.7,z,true),false)
    assert.equal(ground.contains(x,8.66,z,true),false)
  }
  // Existing open terrain is authoritative; only its coarse fallback
  // is excised above the narrow added lower apron when needed.
  const [x0,z0]=[7157.58411585,-4398.26993878]
  assert.equal(ground.contains(x0,5.581531,z0),false)
  assert.equal(ground.contains(x0,5.581531,z0,true),true)
  assert.equal(ground.contains(7157.76,6.177,-4421.327,true),false)
  assert.equal(ground.contains(3725.76,8,-2165.86,true),false)
  assert.equal(ground.cut(32,32,192),'')
  assert.ok(ground.cut(7104,-4416,192).includes('discard')&&ground.cut().includes('worldPos.y<5.78'))
  let covered=0,apron=0,min=Infinity,max=0
  for(let x=7149;x<7227;x+=.29)for(let z=-4452;z< -4383;z+=.29){
    const y=5.52
    if(!ground.contains(x,y,z,true))continue
    r.set(eye.set(x,y+.9,z),direction)
    const point=r.intersectObject(bed)[0]?.point
    assert.ok(point&&point.y>=4.8&&point.y<=5.08,JSON.stringify({x,z,point}))
    min=Math.min(min,point.y);max=Math.max(max,point.y)
    if(ground.contains(x,y,z))covered++;else apron++
  }
  assert.ok(covered>13000&&apron>1100)
  console.log('Itis visual exclusion support',JSON.stringify({covered,apron,bed:[min,max]}))
  fit.dispose();mat.dispose()
})

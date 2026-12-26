import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate} from '../web/town/ground/spatial.js'
import {roofFinish,sheet,enclosure,setback,soffit,deck} from '../web/town/buildings/roof.js'
import {buildingKit} from '../web/town/buildings/index.js'

const wall=(y:number,h:number,w:number,coverage=1)=>({lo:0,hi:w,bottom:y,top:y+h,area:w*h*coverage})
test('roof strips and plant casings get a solid finish, real upper storeys keep their windows',()=>{
  const finish=(p:Parameters<typeof roofFinish>[0])=>roofFinish(p,2,30,3.8)
  assert.equal(finish(wall(27,1.51,23.9,.5)),sheet)
  assert.equal(finish(wall(26,3.41,3.41)),enclosure)
  assert.equal(finish(wall(24,5.55,20,.5)),sheet)
  assert.equal(finish(wall(28,3.64,17)),setback)
  assert.equal(finish(wall(2,29.9,24,.5)),0)
  assert.equal(finish(wall(4,2,4)),0)
  assert.equal(finish(wall(20,10,7)),0)
  assert.equal(roofFinish(wall(3,1,3),0,4,3),0)
})

function build(b:unknown,h?:Int16Array){
  const k=buildingKit({})
  const m=k.build({x:-96,z:-96,h,buildings:[b]},new Set())
  assert.ok(m)
  const {houseInfo,fieldInfo,position,normal,color}=m.geometry.attributes
  const cleanup:unknown=m.userData.dispose
  assert.equal(typeof cleanup,'function')
  if(typeof cleanup==='function')cleanup()
  k.plaster.dispose()
  return {houseInfo,fieldInfo,position,normal,color}
}

test('split attic diagonals get one complete band, ground bays do not become sheet metal',()=>{
  const rect=(low:number,high:number,x:number,z:number)=>[x,low,z,x+1200,low,z,x+1200,high,z,
    x,low,z,x+1200,high,z,x,high,z]
  const b={id:'test',ratu:1,base:0,top:25,floors:7,kind:'office',seed:42,mesh:true,
    tri:new Int16Array([...rect(0,2000,0,0),...rect(2100,2440,0,100),...rect(2440,2500,0,200)])}
  const {houseInfo:h,fieldInfo:f}=build(b)
  for(let i=0;i<12;i++)assert.ok(h.getX(i)>=0)
  assert.equal(f.getY(0),0)
  assert.equal(f.getY(6),f.getZ(6)-1)
  assert.equal(f.getY(8),f.getZ(8))
  for(let i=12;i<18;i++)assert.equal(h.getX(i),sheet)
})

test('the ceiling of a passage is plaster in the light of its house, a roof and a sloping eave stay sheet metal',()=>{
  const flat=(y:number,z:number,up:boolean)=>up?[0,y,z,0,y,z+400,400,y,z]:[0,y,z,400,y,z,0,y,z+400]
  const slope=[0,900,900,400,900,900,0,1100,1300]
  const house=(kind:string)=>build({id:'test',ratu:1,base:0,top:12,floors:4,kind,seed:42,mesh:true,
    tri:new Int16Array([...flat(360,0,false),...flat(1200,0,true),...slope])})
  const {houseInfo:h,normal:n,color:c}=house('office')
  assert.deepEqual([0,3,6].map(i=>[h.getX(i),Math.sign(n.getY(i))]),[[soffit,-1],[sheet,1],[sheet,-1]])
  // Light and nearly grey, whatever metal lies on the roof.
  const paint=[c.getX(0),c.getY(0),c.getZ(0)]
  assert.ok(Math.min(...paint)>.2&&Math.max(...paint)/Math.min(...paint)<1.6,String(paint))
})

test('a buried storey continues the footway across both triangles, while a raised roof retains its felt',()=>{
  const lid={id:'cellar',base:7.24,top:10.06,floors:1,kind:'small',seed:42,mesh:true,
    tri:new Int16Array([0,1006,0,0,1006,400,400,1006,0,400,1006,0,0,1006,400,400,1006,400])}
  for(const [ground,finish] of [[980,deck],[725,sheet]]){
    const {houseInfo,position}=build(lid,new Int16Array(193**2).fill(ground))
    for(let i=0;i<6;i++){
      assert.equal(houseInfo.getX(i),finish)
      assert.ok(Math.abs(position.getY(i)-10.06)<.001)
    }
  }
})

const dir=new URL('../web/city/tiles/',import.meta.url)
test('surveyed Mikonkatu 11 and Yliopistonkatu 7 retain façades below the roof',{
  skip:!existsSync(new URL('-1_-1.rc',dir))
},t=>{
  const blocks=['-1_-1','0_-1'].flatMap(key=>hydrate(JSON.parse(gunzipSync(
    readFileSync(new URL(key+'.rc',dir))).toString())).buildings)
  for(const [id,lower,upper] of [['b744152',27.19,30.70],['b741129',31,32.7]] as const){
    const b=blocks.find(b=>b.id===id)
    if(!b)return t.skip('No matching survey')
    const {position:p,houseInfo:h,normal:n}=build(b)
    let roof=0,front=0
    for(let i=0;i<p.count;i+=3){
      if(Math.abs(n.getY(i))>.29)continue
      const y=[p.getY(i),p.getY(i+1),p.getY(i+2)]
      if(Math.min(...y)>=lower&&Math.max(...y)<upper){
        assert.ok(h.getX(i)<0,id+' clipped window row at '+y)
        roof++
      }
      if(Math.min(...y)<3&&Math.max(...y)>20&&h.getX(i)>=0)front++
    }
    assert.ok(roof>0&&front>0,id+' has visible walls and solid roof returns')
  }
})

test('Tapiola finishes follow clipped walls without changing the source shell',()=>{
  const tri=new Int16Array([0,0,0,1200,0,0,1200,1600,0,0,0,0,1200,1600,0,0,1600,0])
  const renderTri=new Float64Array(tri.slice(9))
  const shell={kind:'classic',base:0,top:16,seed:2,tri,renderTri,renderSource:new Uint32Array([1])}
  const podium={...shell,id:'bw542372266'}
  const {houseInfo,position}=build(podium)
  assert.equal(houseInfo.getX(0),11)
  assert.equal(position.count,3)
  assert.equal(position.getY(1),16)
  assert.equal(podium.kind,'classic')
  assert.equal(build({...shell,id:'bw713901959'}).houseInfo.getX(0),10)
  assert.equal(build({...shell,id:'bw542372267'}).houseInfo.getX(0),5)
  assert.equal(build({...podium,year:1880}).houseInfo.getX(0),5)
  assert.equal(build({...podium,landmark:'station'}).houseInfo.getX(0),5)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Triangle, Vector3} from 'three'
import {anchor,createKiasma,replacedIds} from '../web/town/landmarks/kiasma/index.js'
import {faces,vertices} from '../web/town/landmarks/kiasma/survey.js'

test('Kiasma fits its municipal silhouette, keeps two batches and retires cleanly',()=>{
  assert.deepEqual(replacedIds,['b740121'])
  const triangles=[]
  for(const quality of [0,2]){
    const model=createKiasma(quality),scene=new Group()
    scene.add(model.group)
    assert.equal(model.group.children.length,2)
    const b=new Box3().setFromObject(scene)
    const bounds: [Vector3,number[]][]=[[b.min,[-551.8,3.16,-302.31]],[b.max,[-491.81,29.22,-182.26]]]
    for(const [a,want] of bounds){
      assert.ok(a.toArray().every((n,i)=>Math.abs(n-want[i])<=.025))
    }
    const t=new Triangle()
    let released=0, count=0
    for(const mesh of model.group.children){
      const {geometry:g,material:m}=part(mesh)
      assert.equal(m.map,null)
      const p=g.getAttribute('position')
      assert.ok(g.index && p instanceof BufferAttribute)
      const idx=g.index.array
      count+=idx.length/3
      for(let i=0;i<idx.length;i+=3){
        t.setFromAttributeAndIndices(p,idx[i],idx[i+1],idx[i+2])
        assert.ok(t.getArea()>1e-6,`degenerate face ${i/3}`)
      }
      g.addEventListener('dispose',()=>released++)
      m.addEventListener('dispose',()=>released++)
    }
    model.update(0)
    const glass=part(model.group.children[1]).material
    assert.ok(glass instanceof MeshLambertMaterial)
    assert.equal(glass.emissive.getHex(),0)
    model.update(1)
    assert.ok(glass.emissive.r>.3)
    model.dispose()
    assert.equal(scene.children.length,0)
    assert.equal(released,4)
    triangles.push(count)
  }
  assert.ok(triangles[0]<850&&triangles[1]<1800&&triangles[0]<triangles[1])
})

const file=process.env.RATIKKA_KIASMA_TILE??new URL('../web/city/tiles/-3_-2.rc',import.meta.url)
test('every shell vertex and winding matches the retained packed survey', {skip:!existsSync(file)},()=>{
  const tile:unknown=JSON.parse(gunzipSync(readFileSync(file)).toString())
  assert.ok(record(tile) && Array.isArray(tile.buildings))
  assert.ok(typeof tile.i==='number' && typeof tile.k==='number')
  const buildings:unknown[]=tile.buildings
  const data=buildings.find(b=>record(b)&&b.id===replacedIds[0])
  assert.ok(record(data) && typeof data.tri==='string')
  assert.equal(data.ratu,323)
  assert.ok(data.mesh)
  const source=Buffer.from(data.tri,'base64')
  const long=data.wide?4:2
  assert.equal(source.length,faces.length*3*long)
  const x=(tile.i*192+96-anchor.x)*100,z=(tile.k*192+96-anchor.z)*100
  for(let i=0;i<faces.length;i++){
    const idx=i*3*long,v=faces[i]*3
    const signed=(at:number)=>long===4?source.readInt32LE(at):source.readInt16LE(at)
    assert.deepEqual(vertices.slice(v,v+3),[signed(idx)+x,signed(idx+long),signed(idx+long*2)+z])
  }
})

test('the street scene draws Kiasma once at road level and preserves its packed collision record',async()=>{
  const [{createSouth,southIds},{genericParts,replacements},{Ground}]=await Promise.all([
    import('../web/town/landmarks/south.js'),
    import('../web/town/landmarks/replacements.js'),
    import('../web/town/ground/spatial.js')
  ])
  const [id]=replacedIds
  assert.equal(southIds.filter(key=>key===id).length,1)
  assert.ok(replacements.has(id))
  const retained={id}
  const tile={key:'-3_-2',buildings:[retained,{id:'ordinary'}]}
  assert.deepEqual(genericParts(tile).buildings,[{id:'ordinary'}])
  assert.equal(tile.buildings[0],retained)
  const root=new Group(),camera=new Group()
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  const scene=createSouth(root,ground,2,true)
  const find=()=>root.getObjectByName('Kiasma')
  try{
    camera.position.set(anchor.x,10,anchor.z+50)
    scene.update({clock:0,night:1},camera,true)
    assert.equal(find(),undefined)
    scene.update({clock:0,night:1},camera)
    const group=find()
    assert.ok(group?.visible)
    const glass=part(group.children[1]).material
    assert.ok(glass instanceof MeshLambertMaterial && glass.emissive.r>.3)
    const low=createKiasma(0)
    try{
      assert.equal(part(group.children[0]).geometry.index?.count,part(low.group.children[0]).geometry.index?.count)
    }finally{low.dispose()}
    camera.position.x+=1400
    scene.update({clock:0,night:0},camera)
    assert.equal(find(),undefined)
  }finally{scene.dispose()}
})


function record(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry)
  assert.ok(material instanceof MeshBasicMaterial || material instanceof MeshLambertMaterial)
  assert.ok(geometry.index)
  return {geometry,material}
}

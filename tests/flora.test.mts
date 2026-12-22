import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,InstancedMesh,MeshDepthMaterial,MeshLambertMaterial} from 'three'
import {distant,geometry,model} from '../web/town/flora/trees.js'
import {createFlora,type Plant} from '../web/town/flora/index.js'

async function snapshot(plants:readonly Plant[]){
  const sha=createHash('sha256')
  const hash=(v:unknown)=>sha.update(JSON.stringify(v))
  // The atlas uses powers and trigonometry. Node 20 and 24 differ by
  // at most 5.7e-14 in these canvas commands; compare them to 1e-11 of
  // a pixel/opacity unit. Keep all other records and GPU buffers exact.
  const rounding=new Set(['globalAlpha','quadraticCurveTo','lineTo','translate','moveTo'])
  const canvasHash=(name:PropertyKey,args:unknown[])=>hash([name,...args.map(arg=>
    rounding.has(String(name))&&typeof arg==='number'?Math.round(arg*1e11)/1e11:arg)])
  const canvas:{getContext?:()=>object}={}
  const ctx=new Proxy({},{
    get(_target,name){return (...args:unknown[])=>{
      canvasHash(name,args.map(p=>p===canvas?'canvas':p))
      if(name==='createLinearGradient')return {addColorStop:(...stop:unknown[])=>hash(['stop',...stop])}
    }},
    set(_target,name,value){canvasHash(name,[value]);return true}
  })
  canvas.getContext=()=>ctx
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>canvas}})
  const media=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:false})})
  const flora=createFlora()
  // The atlas is painted for its upload and forgotten in the next task.
  const [{material:sample}]=flora.makeTile([[10,1,10,9,'birch',3]],0).children.filter(o=>o instanceof InstancedMesh)
  assert.ok(sample instanceof MeshLambertMaterial&&sample.map)
  const map=sample.map
  const upload=async()=>{assert.ok(map.image);await Promise.resolve()}
  try {
    await upload()
    let count=0
    const brushes=new Set()
    const frame={vertexShader:'#include <begin_vertex>',
      fragmentShader:'#include <map_fragment>\n#include <lights_lambert_pars_fragment>\n#include <lights_fragment_end>\n#include <normal_fragment_begin>'}
    for(const level of [0,1,2]){
      const group=flora.makeTile(plants,level)
      for(const mesh of group.children){
        assert.ok(mesh instanceof InstancedMesh)
        count+=mesh.count
        const {geometry,material}=mesh
        assert.ok(material instanceof MeshLambertMaterial||material instanceof MeshDepthMaterial)
        assert.ok(material.map&&mesh.boundingSphere&&mesh.instanceColor)
        hash([mesh.count,mesh.castShadow,mesh.receiveShadow,mesh.boundingSphere.radius,
          material.alphaTest,material.side,material.map.anisotropy,material.customProgramCacheKey()])
        for(const attr of [...Object.values(geometry.attributes),geometry.index,mesh.instanceMatrix,mesh.instanceColor]){
          assert.ok(attr instanceof BufferAttribute)
          const {array}=attr
          sha.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
        }
        for(const brush of [material,mesh.customDepthMaterial]){
          if(!brush||brushes.has(brush))continue
          brushes.add(brush)
          const shader={...frame,uniforms:{}}
          // These shader callbacks read only the source and uniforms, not a GL renderer.
          Reflect.apply(brush.onBeforeCompile,brush,[shader])
          hash(shader)
        }
      }
      group.userData.dispose()
      group.userData.dispose()
      assert.equal(group.children.length,0)
    }
    assert.ok(count>=21)
    assert.equal(brushes.size,4)
    for(const season of ['winter','spring','autumn','summer'] as const){
      const {version}=map
      flora.update({season,time:31.3,wind:.59})
      assert.equal(map.version,version+1)
      await upload()
    }
    const after=flora.makeTile(plants,0)
    const tree:Plant=[10,1,10,9,'birch',3]
    const paired=[flora.makeTile([tree],0,true),flora.makeTile([tree],2,true)]
    const brushesForFade=paired.map(g=>{
      const mesh=g.children[0]
      assert.ok(mesh instanceof InstancedMesh)
      return [mesh.material,mesh.customDepthMaterial]
    })
    flora.eye(10,30,40)
    for(const [kind,brushes] of brushesForFade.entries())for(const brush of brushes){
      if(!brush)continue
      const shader={...frame,uniforms:{},vertexShader:frame.vertexShader+'\n#include <project_vertex>',
        fragmentShader:frame.fragmentShader+'\n#include <alphatest_fragment>\n#include <opaque_fragment>'}
      Reflect.apply(brush.onBeforeCompile,brush,[shader])
      assert.match(shader.vertexShader,/distance\(origin\.xz, floraEye\.xz\)/)
      assert.match(shader.fragmentShader,kind===0?/threshold < floraFade/:/threshold >= floraFade/)
      // The lamp pass finds foliage by its zero alpha.
      if(brush instanceof MeshLambertMaterial)
        assert.match(shader.fragmentShader,/#include <opaque_fragment>\s+#ifndef TONE_MAPPING\s+gl_FragColor\.a = 0\.;\s+#endif/)
      const eyes=shader.uniforms as {floraEye?:{value:{toArray():number[]}}}
      assert.deepEqual(eyes.floraEye?.value.toArray(),[10,40,30])
      flora.eye(10,29,40)
      assert.deepEqual(eyes.floraEye?.value.toArray(),[10,40,29])
      flora.eye(10,30,40)
    }
    flora.dispose()
    assert.equal(after.children.length,0)
    return sha.digest('hex')
  } finally {
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
    if(media)Object.defineProperty(globalThis,'matchMedia',media)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  }
}

test('vegetation atlases, geometry, materials and depth at every LOD',async()=>{
  const plants:Plant[]=['birch','linden','pine','spruce','bush','grass','flower'].map((kind,i):Plant=>[i*13,3,i*7,1+i*.7,kind,i*53])
  assert.equal(await snapshot([...plants,[0,0,0,2,'unknown',1],[0,0,0,-1,'pine',4]]),'18b862801b4b95268a0059886958e00467275e774f705efecb39bdf57ea7d8c7')
})

function isPlants(value:unknown):value is Plant[]{
  return Array.isArray(value)&&value.every(p=>Array.isArray(p)&&(p.length===6||p.length===7)&&
    p.slice(0,4).every(Number.isFinite)&&typeof p[4]==='string'&&Number.isFinite(p[5])&&
    (p.length===6||typeof p[6]==='string'))
}

test('packed Helsinki flora fixture through all LODs',{skip:!process.env.FLORA_TILE},async()=>{
  assert.ok(process.env.FLORA_TILE)
  const tile:unknown=JSON.parse(gunzipSync(readFileSync(process.env.FLORA_TILE)).toString())
  assert.ok(tile&&typeof tile==='object'&&'i' in tile&&'k' in tile&&'plants' in tile&&isPlants(tile.plants))
  assert.deepEqual([tile.i,tile.k,tile.plants.length],[9,-10,536])
  const expected=new Map([
    ['02665bff7d156c04a34cc75dbe93bd94c228690ab6fd7603834e75a340b91a9e','aa4320629528412289950e4f7b000338edf24bd4647b6ffdae2c4d13b0108eb4'],
    ['1ee31a7899688e2a915587f1a72117a82801423e6ce5693231e40da9e38843d3','9d562922f1f8c8e43ca24392c6fa128e36c9e63e7779027a4f988b7831f6f884'],
  ])
  const input=createHash('sha256').update(JSON.stringify(tile.plants)).digest('hex')
  assert.ok(expected.has(input),'review changed plant inputs for 9_-10')
  assert.equal(await snapshot(tile.plants),expected.get(input))
})


test('crown layers have distinct depth and the background stays a single quad',()=>{
  const mid=distant(true),far=distant(false)
  assert.equal(mid.attributes.position.count,12)
  assert.equal(far.attributes.position.count,4)
  const cells=new Set<number>()
  for(const g of [mid,far]){
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i+=4){
      const cell=(j:number)=>Math.floor(uv.getX(j)*2)+2*Math.floor(uv.getY(j)*2)
      cells.add(cell(i))
      for(let j=i;j<i+4;j++){
        assert.equal(position.getZ(j),position.getZ(i))
        assert.equal(cell(j),cell(i))
      }
    }
  }
  assert.equal(cells.size,4)
  assert.deepEqual([0,4,8].map(i=>Math.sign(mid.attributes.position.getZ(i))),[1,0,-1])
})

test('woody plants keep their root and valid tapered branch indices',()=>{
  for(let id=0;id<5;id++){
    const g=geometry(model(id),id),p=g.attributes.position
    assert.ok(g.index)
    for(const i of g.index.array)assert.ok(i>=0&&i<p.count)
    assert.equal(p.getY(0),0)
    assert.ok(Math.abs(p.getX(0)+p.getX(8))<1e-6)
    assert.ok(Math.abs(p.getZ(0)+p.getZ(8))<1e-6)
  }
})

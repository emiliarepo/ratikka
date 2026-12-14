import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createFlora} from '../web/flora/index.js'

function snapshot(plants){
  const sha=createHash('sha256')
  const hash=v=>sha.update(JSON.stringify(v))
  const canvas={}
  const ctx=new Proxy({},{
    get(_target,name){return (...args)=>{
      hash([name,...args.map(p=>p===canvas?'canvas':p)])
      if(name==='createLinearGradient')return {addColorStop:(...stop)=>hash(['stop',...stop])}
    }},
    set(_target,name,value){hash([name,value]);return true}
  })
  canvas.getContext=()=>ctx
  const original=globalThis.document
  globalThis.document={createElement:()=>canvas}
  const flora=createFlora()
  try {
    let count=0
    const brushes=new Set()
    const frame={vertexShader:'#include <begin_vertex>',
      fragmentShader:'#include <map_fragment>\n#include <lights_lambert_pars_fragment>\n#include <lights_fragment_end>\n#include <normal_fragment_begin>'}
    for(const level of [0,1,2]){
      const group=flora.makeTile(plants,level)
      for(const mesh of group.children){
        count+=mesh.count
        const {geometry,material}=mesh
        hash([mesh.count,mesh.castShadow,mesh.receiveShadow,mesh.boundingSphere.radius,
          material.alphaTest,material.side,material.map.anisotropy,material.customProgramCacheKey()])
        for(const {array} of [...Object.values(geometry.attributes),geometry.index,mesh.instanceMatrix,mesh.instanceColor]){
          sha.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
        }
        for(const brush of [material,mesh.customDepthMaterial]){
          if(!brush||brushes.has(brush))continue
          brushes.add(brush)
          const shader={...frame,uniforms:{}}
          brush.onBeforeCompile(shader)
          hash(shader)
        }
      }
      group.userData.dispose()
      group.userData.dispose()
      assert.equal(group.children.length,0)
    }
    assert.ok(count>=21)
    assert.equal(brushes.size,4)
    for(const season of ['winter','spring','autumn','summer'])flora.update({season,time:31.3,wind:.59})
    const after=flora.makeTile(plants,0)
    flora.dispose()
    assert.equal(after.children.length,0)
    return sha.digest('hex')
  } finally {globalThis.document=original}
}

test('vegetation atlases, geometry, materials and depth match original JS at every LOD',()=>{
  const plants=['birch','linden','pine','spruce','bush','grass','flower'].map((kind,i)=>[i*13,3,i*7,1+i*.7,kind,i*53])
  assert.equal(snapshot([...plants,[0,0,0,2,'unknown',1],[0,0,0,-1,'pine',4]]),'d0edb43519cf7368b1a5b4ee7f66f7b86d1974a6759813f93e2ee4489d06874b')
})

test('packed Helsinki flora fixture matches the original JS through all LODs',{skip:!process.env.FLORA_TILE},()=>{
  const tile=JSON.parse(gunzipSync(readFileSync(process.env.FLORA_TILE)))
  assert.deepEqual([tile.i,tile.k,tile.plants.length],[9,-10,536])
  assert.equal(snapshot(tile.plants),'785cad6cf9651f7f5731607fef969ace68cc25b7ed22e5c10ad1add45051303d')
})

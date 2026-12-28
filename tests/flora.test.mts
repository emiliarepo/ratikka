import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,DataTexture,InstancedMesh} from 'three'
import {distant,geometry,model} from '../web/town/flora/trees.js'
import {createFlora,type Plant} from '../web/town/flora/index.js'
import {float,property,vec3} from 'three/tsl'
import {FloraMaterial,floraMaterial,floraUniforms,crownCoverage,treeTransition,leafColour} from '../web/town/flora/shader.js'
import {valueOf} from './tsl-value.mjs'

async function snapshot(plants:readonly Plant[]){
  const sha=createHash('sha256')
  const hash=(v:unknown)=>sha.update(JSON.stringify(v))
  // Node 20, 22 and 24 differ in the last bits of trigonometry, including
  // near-zero branch coordinates. Round canvas commands and float attributes
  // for comparison only. Keep the integer buffers and draw order exact.
  const rounding=new Set(['globalAlpha','quadraticCurveTo','lineTo','translate','moveTo','scale','rotate','ellipse'])
  const canvasHash=(name:PropertyKey,args:unknown[])=>hash([name,...args.map(arg=>
    rounding.has(String(name))&&typeof arg==='number'?Math.round(arg*1e8)/1e8:arg)])
  const canvas:{getContext?:()=>object}={}
  const ctx=new Proxy({},{
    get(_target,name){return (...args:unknown[])=>{
      // The sprays are copied once before the crowns are made of them. That copy changes no picture.
      if(name==='drawImage'&&args.length===3)return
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
  assert.ok(sample instanceof FloraMaterial)
  const map=sample.atlas
  const upload=async()=>{assert.ok(map.image);await Promise.resolve()}
  try {
    await upload()
    let count=0
    for(const level of [0,1,2]){
      const group=flora.makeTile(plants,level)
      for(const mesh of group.children){
        assert.ok(mesh instanceof InstancedMesh)
        count+=mesh.count
        const {geometry,material}=mesh
        assert.ok(material instanceof FloraMaterial)
        assert.ok(mesh.boundingSphere&&mesh.instanceColor)
        hash([mesh.count,mesh.castShadow,mesh.receiveShadow,mesh.boundingSphere.radius,
          material.alphaTest,material.side,material.atlas.anisotropy])
        for(const attr of [...Object.values(geometry.attributes),geometry.index,mesh.instanceMatrix,mesh.instanceColor]){
          assert.ok(attr instanceof BufferAttribute)
          const {array}=attr
          // Adding zero gives a rounded -0 the same bytes as +0.
          const values=array instanceof Float32Array?array.map(x=>Math.round(x*1e6)/1e6+0):array
          sha.update(Buffer.from(values.buffer,values.byteOffset,values.byteLength))
        }
      }
      group.userData.dispose()
      group.userData.dispose()
      assert.equal(group.children.length,0)
    }
    assert.ok(count>=21)
    for(const season of ['winter','spring','autumn','summer'] as const){
      const {version}=map
      flora.update({season,time:31.3,wind:.59})
      assert.equal(map.version,version+1)
      await upload()
    }
    const nearby=flora.makeTile([[4,2,1,7,'birch',3],[4,2,3,1,'grass',4]],2,true,true)
    const roots=nearby.getObjectByName('Tree roots')
    assert.ok(roots&&'geometry' in roots)
    assert.equal(nearby.children.filter(c=>c.name==='Tree roots').length,1)
    assert.equal(flora.makeTile(plants,0,true).getObjectByName('Tree roots'),undefined)
    // Mowing thins only anonymous tufts. The same stems survive a tile reload.
    const lawn=Array.from({length:64},(_,i):Plant=>[i,0,0,.4,'grass',i])
    const cut=()=>{
      const tile=flora.makeTile([...lawn,[77,0,0,.4,'grass',0,'surveyed'],[88,0,0,.5,'flower',0]],2,'small')
      const [mesh]=tile.children
      assert.ok(mesh instanceof InstancedMesh)
      const xs=Array.from({length:mesh.count},(_,i)=>mesh.instanceMatrix.array[i*16+12])
      tile.userData.dispose()
      return xs
    }
    const stems=cut()
    assert.ok(stems.length>16&&stems.length<40)
    assert.deepEqual(stems.slice(-2),[77,88])
    assert.deepEqual(cut(),stems)
    nearby.userData.dispose()
    assert.equal(nearby.children.length,0)
    const after=flora.makeTile(plants,0)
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

test('vegetation atlases, geometry and instances at every LOD',async()=>{
  const plants:Plant[]=['birch','linden','pine','spruce','bush','grass','flower'].map((kind,i):Plant=>[i*13,3,i*7,1+i*.7,kind,i*53])
  assert.equal(await snapshot([...plants,[0,0,0,2,'unknown',1],[0,0,0,-1,'pine',4]]),'3a0c64751f499f5fa9aa8da4ec2d417df072de382ed160f55f335c6fa2847782')
})

test('a sunlit broadleaf tip stays green and wood keeps its colour',()=>{
  const leaf=vec3(.52,.85,.23)
  const [r,g,b]=valueOf(leafColour(leaf,float(1)))
  assert.ok(g>r&&r>b&&g<.85)
  assert.deepEqual(valueOf(leafColour(vec3(.25),float(0))),[.25,.25,.25])
})

test('solid sprays trade coverage without screen-door holes on a moving camera',()=>{
  const atlas=new DataTexture(),u=floraUniforms()
  const near=floraMaterial(atlas,0,u,'out'),far=floraMaterial(atlas,2,u,'in')
  assert.equal(floraMaterial(atlas,0,u,'shrub').maskNode,null)
  assert.equal(near.maskNode,null)
  assert.equal(far.maskNode,null)
  const share=property('float','share'),light=property('float','light')
  const cover=crownCoverage(float(1),light,share)
  for(const light of [0,.16,.51,.98]){
    let previous=0
    for(let i=0;i<=100;i++){
      const [a]=valueOf(cover,{share:i/100,light})
      const [b]=valueOf(cover,{share:1-i/100,light})
      assert.ok(a>=previous&&a<=1)
      assert.ok(a>near.alphaTest||b>far.alphaTest)
      if(!i)assert.deepEqual([a,b],[0,1])
      previous=a
    }
  }
})

test('bare crowns switch once and evergreens keep the continuous fade',()=>{
  const travel=property('float','travel'),blue=property('float','blue')
  const share=treeTransition(travel,blue)
  let previous=0
  for(let i=0;i<=100;i++){
    const [far]=valueOf(share,{travel:i/100,blue:-.8})
    assert.ok(far===0||far===1)
    assert.ok(far>=previous)
    assert.equal(valueOf(share,{travel:i/100,blue:.8})[0],i/100)
    previous=far
  }
  assert.equal(previous,1)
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
    // The top ring of the roots must meet the next trunk section at every angle.
    for(let i=0;i<18;i+=2){
      assert.equal(p.getX(i+1),p.getX(i+18))
      assert.equal(p.getZ(i+1),p.getZ(i+18))
    }
    assert.ok(Math.abs(p.getX(0)+p.getX(8))<1e-6)
    assert.ok(Math.abs(p.getZ(0)+p.getZ(8))<1e-6)
  }
})

test('High detail has single leaves in its shader, and turning it off takes them out again',()=>{
  const leaves=floraMaterial(new DataTexture(),0,floraUniforms()),paint=leaves.colorNode
  const off=()=>{
    assert.equal(leaves.alphaTestNode,null)
    assert.equal(leaves.alphaTest,.38)
    assert.equal(leaves.alphaToCoverage,false)
  }
  off()
  const key=leaves.customProgramCacheKey()
  leaves.detail(true)
  assert.ok(leaves.alphaTestNode)
  assert.equal(leaves.alphaToCoverage,true)
  assert.notEqual(leaves.colorNode,paint)
  assert.notEqual(leaves.customProgramCacheKey(),key)
  leaves.detail(false)
  off()
})

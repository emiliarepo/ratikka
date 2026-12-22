import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate} from '../web/town/ground/spatial.js'
import {occupied} from '../web/town/buildings/walls.js'

import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshLambertMaterial} from 'three'
import {createHameentie,walls} from '../web/town/landmarks/hameentie/index.js'

test('Hämeentie details stay on their own surveyed faces and clear the pavement',()=>{
  const kit=createHameentie()
  let triangles=0
  for(const [name,edges] of Object.entries(walls)){
    const site=kit.group.children.find(node=>node.name.toLowerCase()===name)
    assert.ok(site)
    assert.equal(site.children.length,name==='elanto'?3:2)
    for(const mesh of site.children){
      assert.ok(mesh instanceof Mesh)
      const vertices=mesh.geometry.getAttribute('position')
      triangles+=mesh.geometry.index.count/3
      for(let i=0;i<vertices.count;i++){
        const x=vertices.getX(i),z=vertices.getZ(i),y=vertices.getY(i)
        assert.ok(edges.some(([a,b,c,d],j)=>{
          const dx=c-a,dz=d-b,w=Math.hypot(dx,dz)
          const u=((x-a)*dx+(z-b)*dz)/w,v=((z-b)*dx-(x-a)*dz)/w
          if(name==='elanto')return u>=-.001&&u<=w+.001&&v>=-.001&&v<=.231
            &&y>=(j===7?31.28:j<4?7.99:2.99)&&y<=(j<4||j===7?43.55:31.26)
          const arena=name==='arena'
          const low=arena?(j?2.62:2.68):j?26.13:18.16
          const high=arena?(j?u>w-7.55:u<9.21)?29.14:24.39:j?57:26.13
          return u>=-.001&&u<=w+.001&&v>=-.001&&v<=(y<(arena?5.2:21.5)?.141:y>54.26?.32:.241)
            &&y>=low-.001&&y<=high+.001
        }),[x,y,z].join(','))
      }
    }
  }
  assert.ok(triangles<8000)
  kit.dispose()
})

test('Hämeentie sites cull independently and release their shared materials',()=>{
  const kit=createHameentie(),disposed=new Set<string>()
  const visible=()=>kit.group.children.filter(node=>node.visible).map(node=>node.name)
  for(const [x,z,names] of [[255,-1155,['Arena']],[985,-2030,['Kansa']],[702,-1504,['Elanto']],[272,-942,[]]] as const){
    kit.update({night:1},{x,z})
    assert.deepEqual(visible(),names)
  }
  kit.group.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return
    const material:unknown=mesh.material
    assert.ok(material instanceof MeshLambertMaterial)
    assert.equal(material.emissive.getHex()!==0,mesh.name==='Entrance lights')
    material.addEventListener('dispose',()=>disposed.add(material.uuid))
    mesh.geometry.addEventListener('dispose',()=>disposed.add(mesh.uuid))
  })
  kit.dispose()
  assert.equal(disposed.size,9)
  assert.equal(kit.group.children.length,0)
})

const tiles=new URL('../web/city/tiles/',import.meta.url)
test('walking-height trim sits inside the packed collision envelope',{skip:!existsSync(tiles)},()=>{
  const kit=createHameentie()
  const cache=new Map<string,ReturnType<typeof hydrate>>()
  for(const node of kit.group.children){
    for(const mesh of node.children){
      assert.ok(mesh instanceof Mesh)
      const p=mesh.geometry.getAttribute('position')
      for(let i=0;i<p.count;i++){
        if(p.getY(i)>(node.name==='Arena'?5.2:node.name==='Elanto'?12.8:21.5))continue
        const x=p.getX(i),z=p.getZ(i),key=Math.floor(x/192)+'_'+Math.floor(z/192)
        let tile=cache.get(key)
        if(!tile){
          tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL(key+'.rc',tiles))).toString()))
          cache.set(key,tile)
        }
        assert.ok(occupied(tile,x,z),[node.name,x,z].join(','))
      }
    }
  }
  kit.dispose()
})

test('Elanto clocks follow the game minute in both directions',()=>{
  const kit=createHameentie()
  const hands=kit.group.getObjectByName('Clock hands')
  assert.ok(hands instanceof Mesh)
  const p=hands.geometry.getAttribute('position')
  assert.equal(p.count,16)
  for(const [hour,minuteY,hourY] of [[12,40.05,39.62],[6.5,37.51,37.97],[0,40.05,39.62]]){
    kit.update({night:0,hour},{x:702,z:-1504})
    for(const start of [0,8]){
      const tip=(i:number)=>(p.getY(start+i+2)+p.getY(start+i+3))/2
      assert.ok(Math.abs(tip(0)-minuteY)<.01)
      assert.ok(Math.abs(tip(4)-hourY)<.01)
    }
  }
  kit.dispose()
})

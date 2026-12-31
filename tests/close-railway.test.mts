import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh} from 'three'
import {heap} from '../web/render/broken-stone.js'
import {complete} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createRata} from '../web/stations/rail/index.js'
import {HEAPED} from '../web/stations/rail/bed.js'
import {ROOFED} from '../web/stations/rail/exposure.js'

const context={fillRect(){},fillText(){}}
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
const data:unknown={lines:[{id:'w1',points:[[3500,20,-8900],[3500,20,-8950],[3500,20,-9000]]}],footbridge:[[3200,30,-8900],[3260,30,-8900]],points:[],islands:[],spans:[],portals:[]}

test('a heap of broken stone repeats without a gap, and every stone fits in it',()=>{
  const {laid,metres,depth,mean,pixels,size}=complete(heap(256,.96))
  assert.equal(pixels.length,size*size*4)
  assert.ok(mean>.02&&mean<depth)
  assert.ok(laid.length>300)
  for(const [x,y,z,big,,,,,,share] of laid){
    assert.ok(x>=0&&x<=metres&&z>=0&&z<=metres&&y>=-.1&&y<=depth)
    assert.ok(big>=.03&&big<=.063&&share>0)
  }
})

test('stones stop below the tops of the sleepers and lie against their ends',()=>{
  const TOP=-.15
  for(const [u,h] of HEAPED)if(u<1.3)assert.ok(h<TOP-.02,'no stone lies on a sleeper')
  assert.ok(HEAPED.some(([u,h])=>u>1.3&&u<1.7&&h>TOP),'they lie against its end')
})

test('only Ultra draws a railway from close by, and gives all of it back',()=>{
  const before=levels.indexOf(initialLevel)
  const names=(level:number)=>{
    startGraphics(level)
    const rail=createRata({rata:data},true),found=new Set<string>()
    assert.ok(rail)
    rail.update({},{x:3502,y:22,z:-8950})
    rail.group.traverse(o=>{
      found.add(o.name)
      if(!(o instanceof Mesh))return
      const geometry:unknown=o.geometry
      assert.ok(geometry instanceof BufferGeometry)
      const p:unknown=geometry.attributes.position
      assert.ok(p instanceof BufferAttribute&&p.array.every(Number.isFinite))
      if(o instanceof InstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite))
    })
    rail.dispose()
    assert.equal(rail.group.children.length,0)
    return found
  }
  try{
    const near=['Sepelikivet','Kiskonkiinnitykset','Kiskoteräs'],ultra=names(5),high=names(4)
    assert.ok(near.every(name=>ultra.has(name)))
    assert.ok(!near.some(name=>high.has(name)))
  }finally{startGraphics(before)}
})

test('gravel, rails and sleepers in a tunnel know that no rain falls there',()=>{
  const before=levels.indexOf(initialLevel)
  const tunnels=[{width:14,points:[[3500,20,-8950],[3500,20,-9000]]}]
  try{
    for(const level of [5,4]){
      startGraphics(level)
      const rail=createRata({rata:{...data as object,tunnels}},true)
      assert.ok(rail)
      rail.update({},{x:3502,y:22,z:-8950})
      let corners=0,ties=0
      rail.group.traverse(o=>{
        if(!(o instanceof Mesh))return
        const geometry:unknown=o.geometry
        assert.ok(geometry instanceof BufferGeometry)
        const open=geometry.attributes.open,p=geometry.attributes.position
        if(open)for(let i=0;i<p.count;i++){
          const z=p.getZ(i)
          if(z>-8948||z<-8952&&z>-8998){corners++;assert.equal(open.getX(i),z>-8948?1:0)}
        }
        if(o instanceof InstancedMesh&&o.name==='Ratapölkyt'){
          const place=o.instanceMatrix.array,colour=o.instanceColor
          assert.ok(colour)
          for(let i=0;i<o.count;i++){
            const z=place[i*16+14]
            if(z>-8948||z<-8952&&z>-8998){ties++;assert.equal(colour.getX(i)>=ROOFED,z<-8950)}
          }
        }
      })
      assert.ok(corners>0&&ties>50,`${corners} corners, ${ties} sleepers`)
      rail.dispose()
    }
  }finally{startGraphics(before)}
})

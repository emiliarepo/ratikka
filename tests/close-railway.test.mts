import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Group,InstancedMesh,Mesh,Vector3} from 'three'
import {heap} from '../web/render/broken-stone.js'
import {frozen} from './fixtures/frozen.mjs'
import {complete} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createRata} from '../web/stations/rail/index.js'
import {HEAPED} from '../web/stations/rail/bed.js'
import {NearTrack} from '../web/stations/rail/near-track.js'
import type {Track} from '../web/stations/rail/turnouts.js'
import {stonePicture,whenPoured} from '../web/render/gpu/stone-picture.js'
import {depthUnder} from '../web/core/tunnel-sight.js'
import {STEP} from '../web/stations/rail/exposure.js'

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
        const deep=geometry.attributes.deep,p=geometry.attributes.position
        if(deep)for(let i=0;i<p.count;i++){
          const z=p.getZ(i)
          if(z>-8948||z<-8952&&z>-8998){corners++;assert.ok(Math.abs(deep.getX(i)-Math.min(-8950-z,z+9000))<1e-3)}
        }
        if(o instanceof InstancedMesh&&o.name==='Ratapölkyt'){
          const place=o.instanceMatrix.array,colour=o.instanceColor
          assert.ok(colour)
          for(let i=0;i<o.count;i++){
            const z=place[i*16+14]
            if(z>-8948||z<-8952&&z>-8998){ties++;const metres=Math.floor(colour.getX(i)/STEP)-6;assert.ok(z>-8944?metres===-6:Math.abs(metres-Math.min(14,-8950-z,z+9000))<=.51,z+' '+metres)}
          }
        }
      })
      assert.ok(corners>0&&ties>50,`${corners} corners, ${ties} sleepers`)
      rail.dispose()
    }
  }finally{startGraphics(before)}
})

test('stones and clips lie at the eye although the city has frozen the railway',()=>{
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(5)
    const rail=createRata({rata:data},true),far=new Vector3(3502,22,-8950)
    assert.ok(rail)
    const stuck=frozen(rail.group)
    for(const [x,z] of [[3502,-8950],[3502,-8960],[3506,-8931]])rail.update({},new Vector3(x,22,z))
    rail.update({},far)
    assert.deepEqual(stuck(),[],'drawn where they no longer are')
    const clips=rail.group.getObjectByName('Kiskonkiinnitykset')
    assert.ok(clips instanceof InstancedMesh&&clips.visible&&clips.count>0)
    assert.ok(new Vector3().setFromMatrixPosition(clips.matrixWorld).setY(far.y).distanceTo(far)<3,'they are drawn where they were laid')
    rail.dispose()
  }finally{startGraphics(before)}
})

test('a tunnel in two parts has no mouth where they meet',()=>{
  const depth=depthUnder([[[0,0,0],[0,0,-100]],[[0,0,-100],[0,0,-150]]])
  assert.equal(depth({x:3,y:1,z:-30}),30)
  assert.ok(depth({x:0,y:1,z:-100})>=50)
  assert.equal(depth({x:0,y:1,z:20}),-20)
  assert.ok(depth({x:0,y:9,z:-30})<0,'what crosses above lies in the open')
})

test('there is room for every stone at the feet, and the farthest are left out',async()=>{
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(5)
    const root=new Group(),near=new NearTrack(root,()=>0,()=>-60),eye={x:3500,y:20.9,z:-8950},track={layer:0,joints:[],p:[[3500,20,-8930]],s:[0]} as unknown as Track
    const at=(z:number)=>({x:3500,y:20,z,tx:0,tz:-1})
    const lengths=[...Array(4)].map((_,i)=>({a:at(-8930-i*10),b:at(-8940-i*10),n:10,track,s:i*10,next:.31}))
    // The picture of the stones is poured when it is first drawn.
    stonePicture().onUpdate?.(stonePicture())
    await new Promise<void>(done=>whenPoured(()=>done()))
    // A little of it is laid with each picture.
    for(let i=0;i<4000&&!root.children.some(o=>o.name==='Sepelikivet'&&o.visible);i++)near.update(eye,()=>lengths,i*16)
    const quarters=[0,0,0,0]
    let far=0
    root.traverse(o=>{
      if(!(o instanceof InstancedMesh)||o.name!=='Sepelikivet')return
      assert.ok(o.count<o.instanceMatrix.count,'no kind has run out of room')
      for(let i=0;i<o.count;i++){
        const x=o.instanceMatrix.array[i*16+12],z=o.instanceMatrix.array[i*16+14],d=Math.hypot(x,z)
        far=Math.max(far,d)
        if(d<1.5)quarters[(x>0?1:0)+(z>0?2:0)]++
      }
    })
    assert.ok(Math.min(...quarters)>Math.max(...quarters)*.6&&Math.min(...quarters)>150,quarters.join(' '))
    near.dispose()
  }finally{startGraphics(before)}
})

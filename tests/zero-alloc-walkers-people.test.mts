import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createWalkers} from '../web/life/walkers/index.js'
import {createPeople} from '../web/life/people/crowd.js'
import {batches,transform} from '../web/life/people/kit.js'
import {addVallila} from '../web/town/places/vallila/index.js'
import {float} from 'three/tsl'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {Route} from '../web/core/route.js'

function makeTile(i:number,k:number,heightAt:(a:number,b:number)=>number,withShift=false){
  const dim=194,h=new Int16Array(193*193)
  for(let b=0;b<193;b++)for(let a=0;a<193;a++)h[b*193+a]=Math.round(heightAt(a,b)*100)
  const ground=new Uint8Array(dim*dim).fill(7)
  const blocked=new Uint8Array(Math.ceil(193*193/8))
  // Mark one small blocked patch at (30, 30)
  const bit=30+193*30
  blocked[bit>>3]|=1<<(bit&7)
  let shift:string|undefined
  if(withShift){
    const raw=new Uint8Array(8)
    const idx=10+193*10
    raw[0]=idx&255;raw[1]=idx>>8;raw[2]=25;raw[3]=256-15
    const idx2=11+193*10
    raw[4]=idx2&255;raw[5]=idx2>>8;raw[6]=256-20;raw[7]=30
    shift=Buffer.from(raw).toString('base64')
  }
  return hydrate({
    version:1,i,k,factor:1,
    h:Buffer.from(h.buffer).toString('base64'),
    ground:Buffer.from(ground.buffer).toString('base64'),
    blocked:Buffer.from(blocked.buffer).toString('base64'),
    buildings:[],props:[],plants:[],
    ...(shift?{shift}:{}),
  })
}

test('Ground.surface with TileMap, inline shifted, and inline project matches localSurface and handles tile add/delete/clear',()=>{
  const meta={origin:[0,0],cells:['0_0','1_0'],bounds:[-500,-500,500,500],sea:0,materials:Array.from({length:256},(_,i)=>i===7?'asphalt':'other')}
  const paths={
    crossings:[],
    bridges:[{
      way:'b1',kind:'bridge',a:0,b:40,left:4,right:4,
      points:[[20,5,60,1,0],[60,5,60,1,0]],
    }],
    platforms:[{
      track:'12-0',code:'H1',start:0,end:30,side:1,width:3,
      points:[[100,2,20,1,0],[130,2,20,1,0]],
    }],
  }
  const ground=new Ground(meta,paths,()=>({left:4,right:4,kind:'bridge',blocked:false,y:0}))
  const tile0=makeTile(0,0,(a,b)=>2+.02*a+.01*b,true)
  const tile1=makeTile(1,0,(a,b)=>4-.01*a,false)
  ground.tiles.set(tile0.key,tile0)
  ground.tiles.set(tile1.key,tile1)

  for(const [x,z] of [[10.3,10.7],[10.9,10.2],[30,30],[50.5,80.25],[210.4,15.6]]){
    const s=ground.surface(x,z)
    const loc=localSurface(x<192?tile0:tile1,x,z)
    assert.equal(s.y,loc.y,`exact y at (${x},${z})`)
    assert.equal(s.blocked,loc.blocked,`exact blocked at (${x},${z})`)
    assert.equal(s.tile,loc.tile,`exact tile key at (${x},${z})`)
    assert.equal(s.kind,'asphalt')
  }
  // Bridge and platform queries
  const onBridge=ground.surface(40,60,5)
  assert.equal(onBridge.kind,'bridge')
  assert.equal(onBridge.y,5)
  const onPlat=ground.surface(115,22.5,2)
  assert.equal(onPlat.kind,'platform')

  // Evicting a tile removes it from the integer side index too.
  ground.tiles.delete(tile1.key)
  const missing=ground.surface(210.4,15.6)
  assert.equal(missing.missing,true)
  assert.equal(missing.kind,'water')
  assert.equal(missing.tile,'1_0')

  // Clearing clears all indexed tiles.
  ground.tiles.clear()
  assert.equal(ground.surface(50.5,80.25).missing,true)
})

test('halted walkers reuse base ground.surface instead of calling it twice per walker',()=>{
  const route=new Route('12-0',{
    line:'12',destination:'Test',length:200,first:0,last:200,speed:[10,10],
    points:[[0,2,20],[200,2,20]],
    stops:[{name:'Stop',s:100,side:1}],
  })
  const meta={origin:[0,0],cells:['0_0'],bounds:[-500,-500,500,500],sea:0,materials:Array.from({length:256},()=>'asphalt')}
  const paths={crossings:[],bridges:[],platforms:[]}
  const ground=new Ground(meta,paths,()=>({left:0,right:0,kind:'street',blocked:false,y:0}))
  ground.tiles.set('0_0',makeTile(0,0,()=>2))

  let surfaceCalls=0
  const baseSurface=ground.surface.bind(ground)
  ground.surface=(x:number,z:number,y?:number)=>{
    surfaceCalls++
    return baseSurface(x,z,y)
  }
  const walkers=createWalkers({
    version:1,
    loops:[{points:[[20,20,1,0,1],[60,20,2,0,1],[60,24,3,0,1],[20,24,4,0,1]],busy:1}],
  },ground,{'12-0':route},paths)

  // Place a tram approaching the crossing so walkers halt (halt === true, round === origin).
  const trams=[{uid:'t1',key:'12-0',stock:'x54' as const,s:40,speed:6,doors:0,doorSide:1}]
  const cars=[{x:35,y:2,z:20,yaw:0,kind:'car',speed:8}]
  const focus={x:35,y:2,z:18},forward={x:0,z:1}
  walkers.update({clock:28800,focus,forward,trams,cars,limit:20,rush:true})
  surfaceCalls=0
  const res=walkers.update({clock:28800.1,focus,forward,trams,cars,limit:20,rush:true})
  const halted=res.filter(p=>p.speed===0)
  // Every halted walker without pram calls ground.surface once (base), not twice.
  assert.ok(res.length>0,'walkers spawned on loop')
  assert.ok(surfaceCalls<=res.length*2+4,'surface call count stays bounded without duplicate halted lookups')
  if(halted.length>0){
    const moving=res.length-halted.length
    const prams=res.filter(p=>p.aid==='pram').length
    assert.ok(surfaceCalls<=halted.length+moving*2+prams+4,`halted walkers (${halted.length}) reuse base surface (calls=${surfaceCalls})`)
  }
  walkers.dispose()
})

test('createPeople produces byte-for-byte identical pose and geometry buffers across varied characters and frames',()=>{
  const run=()=>{
    const group=new T.Group(),pool=batches(group),people=createPeople(group,pool.part)
    const eye={x:0,y:1.7,z:0}
    const cast=[
      {id:1,x:2,y:0,z:1,yaw:.3,pose:'walk' as const,speed:1.2},
      {id:2,x:4,y:0,z:2,yaw:1.1,pose:'sit' as const,speed:0},
      {id:3,x:8,y:0,z:-3,yaw:2.2,pose:'cycle' as const,speed:4.5},
      {id:4,x:12,y:0,z:5,yaw:-.5,pose:'walk' as const,speed:1.1,officer:true},
      {id:5,x:15,y:0,z:1,yaw:.8,pose:'stand' as const,speed:0,wears:'cap' as const,tall:1.85},
      {id:6,x:20,y:0,z:-4,yaw:0,pose:'walk' as const,speed:1.0,fade:.6},
    ]
    for(let f=0;f<10;f++){
      pool.reset()
      people.begin(f%2?.5:0)
      for(const p of cast)people.draw({...p,x:p.x+f*.1},100+f*.1,'summer',f*.2,{x:eye.x+f*.2,y:eye.y,z:eye.z})
      people.finish()
      pool.flush()
    }
    const meshes=group.children.filter((c):c is T.Mesh=>c instanceof T.Mesh&&!!c.userData.pose)
    assert.ok(meshes.length>0,'at least one skinned page mesh built')
    const rawPose=(meshes[0].userData.pose.value as T.DataTexture).image.data!
    const poseData=new Uint8Array(rawPose.buffer.slice(0))
    const ranges=meshes.map(m=>({visible:m.visible,count:m.geometry.drawRange.count,
      idx:new Uint8Array(m.geometry.index!.array.buffer.slice(0))}))
    people.dispose()
    pool.dispose()
    return {poseData,ranges}
  }
  const a=run(),b=run()
  assert.deepEqual(a.poseData,b.poseData,'pose texture bytes are deterministic and byte-for-byte equal')
  assert.deepEqual(a.ranges,b.ranges,'page visibility, draw ranges, and index buffers are byte-for-byte equal')
})

test('transform rigid-body fast path matches Three Euler XYZ compose to machine epsilon',()=>{
  const p=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),sc=new T.Vector3(1,1,1)
  const par=new T.Matrix4().compose(new T.Vector3(3,-2,5),new T.Quaternion().setFromEuler(new T.Euler(.3,-.7,.5)),new T.Vector3(.9,1.1,.95))
  for(const [rx,ry,rz] of [[0,0,0],[.5,0,0],[0,-.8,0],[0,0,1.1],[.3,-.6,.9],[-1.2,2.1,-.4]] as const){
    for(const parent of [null,par]){
      const got=transform(parent,1.2,-.5,.8,rx,ry,rz)
      const ref=new T.Matrix4().compose(p.set(1.2,-.5,.8),q.setFromEuler(e.set(rx,ry,rz)),sc)
      if(parent)ref.premultiply(parent)
      for(let i=0;i<16;i++)assert.ok(Math.abs(got.elements[i]-ref.elements[i])<1e-12)
    }
  }
})

test('addVallila merges nearby crossing structures into spatial cells sharing one material',()=>{
  const root=new T.Group()
  const wall=(x:number,z:number):[[number,number,number],[number,number,number],number]=>[[x,6,z],[x+10,6,z],1]
  addVallila(root,{crossings:[
    {way:'w1',name:'A',depth:1,walls:[wall(10,10)]},
    {way:'w2',name:'B',depth:1,walls:[wall(50,40)]},
    {way:'w3',name:'C',depth:1,walls:[wall(650,10)]},
  ]},float(0))
  const meshes=root.children.filter((c):c is T.Mesh=>c instanceof T.Mesh)
  assert.equal(meshes.length,2,'two crossings in the same 300 m cell merge, distant crossing stays separate')
  assert.equal(meshes[0].material,meshes[1].material,'all merged cells share one paint material')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Color,Group,Mesh,MeshStandardMaterial} from 'three'
import {Batch,group,paint,linePose,xyz,lerp3} from '../web/render/mesh.js'
import {HEAD,SET} from '../web/core/rail.js'
import {railHead,railPair} from '../web/town/track/groove/index.js'
import {sideRails} from '../web/town/track/points/index.js'
import {batch,frame} from '../web/town/bridges/mesh.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {deck} from '../web/town/bridges/deck.js'
import {supports} from '../web/town/bridges/supports.js'
import {tower} from '../web/town/bridges/tower.js'
import {studyWeather,deckFinish} from '../web/town/bridges/finish.js'
import type {RenderBridge} from '../web/town/bridges/profile.js'

test('scene batches keep precision until packing and dispose only owned geometry',()=>{
  const root=group('street'),child=group('fittings'),m=new Batch(),mat=paint()
  root.add(child)
  assert.equal(m.add(child,mat,'empty'),null)
  const p=linePose(1823.12893,5.07,-183.27,0)
  const a=xyz(p,2,.1,3),b=xyz(p,2,.1,7)
  assert.deepEqual(a,[p.x+3,p.y+.1,p.z+2])
  assert.deepEqual(lerp3(a,b,.5),xyz(p,2,.1,5))
  m.beam(a,a,.2,.3,0xffffff)
  assert.equal(m.i.length,0)
  m.quad(a,b,xyz(p,3,.1,7),xyz(p,3,.1,3),new Color(.25,.5,.75))
  assert.equal(m.p[0],a[0])
  assert.deepEqual(m.i,[0,1,2,0,2,3])
  m.beam(a,xyz(p,2,3,3),.2,.3,'#222222')
  m.post(b,.25,2,0xffffff,.1,6)
  m.wire(a,b,.01,0x444444)
  m.axis(p,0,0,0,1,2,3,0xffffff)
  m.stripe(p,linePose(1825,5,-183,0),0,1,0,0x999999,.1)
  assert.equal(m.p.length,22*4*3)
  assert.equal(m.i.length,22*6)
  const mesh=m.add(child,mat,'fittings',true)
  assert.ok(mesh)
  const {geometry:g}=mesh
  assert.ok(g.index)
  assert.equal(mesh.material,mat)
  assert.ok(mesh.castShadow&&mesh.receiveShadow)
  assert.equal(m.p.length+m.c.length+m.i.length,0,'a finished shape leaves no lists behind')
  assert.equal(g.attributes.position.count,25*4)
  assert.equal(g.index.count,25*6)
  assert.equal(g.attributes.position.getX(0),Math.fround(a[0]))
  assert.deepEqual([...g.attributes.color.array.slice(0,3)],[.25,.5,.75])
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
  let releases=0
  g.addEventListener('dispose',()=>releases++)
  mat.addEventListener('dispose',()=>releases++)
  root.userData.dispose()
  root.userData.dispose()
  assert.equal(releases,1)
  assert.equal(child.children.length+root.children.length,0)
  mat.dispose()
  assert.equal(releases,2)
})

test('street rails close both shoulders against the crown and walls on a graded bend',()=>{
  const a=linePose(-234,3.98,-58,-.05),b=linePose(-233,3.97,-58.05,-.04)
  const street=new Batch()
  railPair(street,a,b,100,101)
  for(const sign of [-1,1]){
    for(const p of [a,b]){
      const corners=(m:Batch,r:number,y:number)=>{
        const [x,h,z]=xyz(p,sign*r,y-.018)
        let count=0
        for(let i=0;i<m.p.length;i+=3){
          if(m.p[i]===x&&m.p[i+1]===h&&m.p[i+2]===z)count++
        }
        return count
      }
      assert.equal(corners(street,.429,-.013),2)
      assert.equal(corners(street,.594,-.011),2)
      for(const r of [.510,.559])assert.equal(corners(street,r,HEAD.y+SET),2)
    }
  }
  assert.equal(street.i.length,2*5*6)
})

test('a rail lies in the street: its head is a finger above the paving and its sides are below it',()=>{
  const paving=-.035,street=new Batch()
  railPair(street,linePose(0,0,0,0),linePose(1,0,0,0),0,1)
  const heights=Array.from({length:street.p.length/3},(_,i)=>street.p[i*3+1]),crown=Math.max(...heights)
  assert.ok(crown-paving>.01&&crown-paving<.022,`${crown-paving}`)
  const shoulders=heights.filter(h=>h<crown-.003&&h>paving-.02)
  assert.ok(shoulders.length&&shoulders.every(h=>h-paving<.007))
})

test('both rails turn their faces outwards, so neither lies with its back to the sun',()=>{
  const street=new Batch(),a=linePose(0,0,0,0),b=linePose(1,0,0,0)
  railPair(street,a,b,0,1)
  const corner=(i:number)=>{const at=street.i[i]*3;return [street.p[at],street.p[at+1],street.p[at+2]] as const}
  for(let i=0;i<street.i.length;i+=3){
    const [o,p,q]=[corner(i),corner(i+1),corner(i+2)],u=p.map((v,k)=>v-o[k]),v=q.map((w,k)=>w-o[k])
    const out=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...out)
    // Metres from the axis of the track, and from there to the middle of the rail.
    const across=(-a.tz*o[0]+a.tx*o[2]),side=Math.sign(Math.abs(across)-.51)*Math.sign(across)
    const wall=Math.abs(out[1]/size)<.5
    assert.ok(wall?(-a.tz*out[0]+a.tx*out[2])/size*side>.9:out[1]/size>.9,`${i} ${out}`)
  }
})

test('a junction keeps the head of the line, and a blade narrows without leaving its running edge',()=>{
  const a={...linePose(-234,3.98,-58,-.05),blade:1},b={...linePose(-233,3.97,-58.05,-.04),blade:.2}
  const line=new Batch(),plain=new Batch(),blade=new Batch()
  railPair(line,a,b,100,101,.3)
  for(const sign of [-1,1]){
    railHead(plain,a,{...b,blade:1},sign,100+(sign<0?37:0),101+(sign<0?37:0),.3,true)
    railHead(blade,a,b,sign,100,101,.7,false)
  }
  assert.deepEqual([plain.p,plain.c,plain.i],[line.p,line.c,line.i])
  // Across the head at the narrow end, the shader still sees the full profile in millimetres.
  const across:number[]=[]
  for(let i=0;i<blade.p.length;i+=3)if(blade.c[i]===559&&blade.c[i+1]===101)across.push(Math.abs((blade.p[i]-b.x)*-b.tz+(blade.p[i+2]-b.z)*b.tx))
  assert.ok(across.length===4&&across.every(d=>Math.abs(d-.51-.049*.2)<1e-6))
  assert.equal(blade.i.length,2*3*6)
  // It lies a hair higher than the rail that it closes against, or the two flicker.
  const top=(batch:Batch)=>Math.max(...batch.p.filter((_,i)=>i%3===1))
  assert.ok(top(blade)-top(plain)>.0003&&top(blade)-top(plain)<.001)
})

test('a siding is too rarely used for a bright line, and one line of trams is enough for it',()=>{
  // The shader reads how much a rail is used from its tag, and draws a bright line from .1 to .3 on.
  const used=(tags:number[])=>[...new Set(tags.map(tag=>Math.round((tag+1.4)*250)/100))]
  const mesh=sideRails({rails:[['siding',[[0,0,0],[4,0,0]]]]},1),colour=mesh?.geometry.getAttribute('color')
  assert.ok(colour)
  assert.ok(used(Array.from({length:colour.count},(_,i)=>colour.getZ(i))).every(use=>use<=.1))
  const line=new Batch()
  railPair(line,linePose(0,0,0,0),linePose(1,0,0,0),0,1,.35)
  assert.deepEqual(used(line.c.filter((_,i)=>i%3===2&&line.c[i]>-1.9)),[.35])
})

const span:RenderBridge & {s0:number;s1:number;r0:number;r1:number}={way:'fixture',name:'span',piers:[],a:0,b:10,left:5,right:9,kind:'slab',points:[[0,2,0,1,0],[10,2,0,1,0]],s0:1,s1:11,r0:1,r1:11}
test('station offsets use unit tangents and both rails fit by plane intersection',()=>{
  const p=frame({...span,points:[[0,2,0,1,0],[10,2,0,0,1]]},5)
  const [x,y,z]=p(3,2,4)
  assert.ok(Math.abs(Math.hypot(x-5,z)-5)<1e-12)
  assert.equal(y,4)
  const [fitted]=fitBridges([span],{
    '12-0':{length:12,points:[[-1,1.9,1],[4,2.4,1],[11,3.1,1]]},
    '12-1':{length:12,points:[[11,4.1,-1],[7,3.7,-1],[-1,2.9,-1]]}
  })
  assert.equal(fitted.heights.length,41)
  for(const [i,[reverse,forward]] of fitted.heights.entries()){
    assert.ok(Math.abs(forward-i/40)<1e-12)
    assert.ok(Math.abs(reverse-1-i/40)<1e-12)
    assert.ok(Math.abs(section(fitted,i/4,0).y-(i/40+.465))<1e-12)
  }
  assert.equal(fitBridges([Object.freeze(fitted)],{})[0],fitted)
})

test('bridge batches retain graded faces and linear tint within six shading bytes per vertex',()=>{
  const root=new Group(),mat=new MeshStandardMaterial()
  const m=batch('grade',root,{plain:mat,fine:mat,stay:mat,hull:mat,grain:mat,pave:mat,stone:mat,fins:mat,tower:mat,pier:mat,beacon:mat,lamp:mat,strip:mat})
  const tint=new Color(0x995646)
  m.quad([0,0,0],[0,0,1],[4,3,1],[4,3,0],tint)
  for(let x=4;x<4+16384;x++)m.quad([x,3,0],[x,3,1],[x+1,3,1],[x+1,3,0],0xffffff)
  m.finish()
  const mesh=root.children[0]
  assert.ok(mesh instanceof Mesh)
  const g:BufferGeometry=mesh.geometry
  const {color,normal,position}=g.attributes
  assert.ok(g.index)
  assert.deepEqual(Array.from(g.index.array.slice(0,12)),[0,1,2,0,2,3,4,5,6,4,6,7])
  assert.equal(g.index.array.at(-1),65539)
  assert.equal(position.getY(2),3)
  for(let i=0;i<4;i++){
    assert.ok(Math.abs(normal.getX(i)+.6)<=.5/127)
    assert.ok(Math.abs(normal.getY(i)-.8)<=.5/127)
    assert.equal(normal.getY(i+4),1)
    assert.ok(Math.abs(color.getX(i)-tint.r)<=.5/255)
    assert.ok(Math.abs(color.getY(i)-tint.g)<=.5/255)
    assert.ok(Math.abs(color.getZ(i)-tint.b)<=.5/255)
    assert.equal(color.getX(i+4),1)
  }
  assert.ok(color.array.byteLength+normal.array.byteLength<=6*position.count)
  g.dispose()
  mat.dispose()
})

function supportEnds(b:RenderBridge){
  const group=new Group(),mat=new MeshStandardMaterial()
  const m=batch(b.name,group,{plain:mat,fine:mat,stay:mat,hull:mat,grain:mat,pave:mat,stone:mat,fins:mat,tower:mat,pier:mat,beacon:mat,lamp:mat,strip:mat})
  supports(b,m)
  m.finish()
  let first=-Infinity,last=-Infinity
  for(const mesh of group.children){
    assert.ok(mesh instanceof Mesh)
    const p:BufferAttribute=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      if(p.getX(i)<2.5)first=Math.max(first,p.getY(i))
      if(p.getX(i)>517.5)last=Math.max(last,p.getY(i))
    }
    mesh.geometry.dispose()
  }
  mat.dispose()
  return {first,last}
}

test('a level abutment stays below the lower cycle path across a rising deck',()=>{
  const b:RenderBridge={...span,kind:'cable',left:4.65,right:10.65,b:520,pylon:260,
    points:[[0,8,0,1,0],[520,34,0,1,0]]}
  const {first,last}=supportEnds(b)
  assert.ok(first>7&&first<7.465)
  assert.ok(Math.abs(last-(33.9-.23))<.001)
})

test('the portal walls beside the lower pavement end below it too',()=>{
  const {first,last}=supportEnds({...span,kind:'passage',left:4.65,right:10.65,b:520,
    points:[[0,8,0,1,0],[520,8,0,1,0]]})
  assert.ok(first>7.7&&first<7.74)
  assert.ok(last>7&&last<7.465)
})

test('cable deck, supports and tower pack matching vertex channels and valid indices',()=>{
  const b:RenderBridge={...span,name:'span',kind:'cable',left:4.5,right:13,b:520,pylon:260,piers:[55,465],
    points:Array.from({length:53},(_,i)=>[i*10,8,0,1,0])}
  const group=new Group(),mat=new MeshStandardMaterial()
  const materials={plain:mat,fine:mat,stay:mat,hull:mat,grain:mat,pave:mat,stone:mat,fins:mat,tower:mat,pier:mat,beacon:mat,lamp:mat,strip:mat}
  assert.ok(b.pylon!==undefined)
  const m=batch(b.name,group,materials)
  deck(b,m);supports(b,m);tower(b,m);m.finish()
  const parts=new Map(group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry
    assert.ok(geometry instanceof BufferGeometry)
    return [mesh.name,geometry]
  }))
  assert.ok(parts.get('span / tower'))
  assert.ok(parts.get('span / pave')?.attributes.uv1)
  assert.ok(parts.get('span / grain')?.attributes.uv1)
  // One closed underside, not the whole deck, goes into the shadow map.
  const casters=group.children.filter(mesh=>mesh.castShadow)
  assert.deepEqual(casters.map(mesh=>mesh.name),['span / hull'])
  const hull=parts.get('span / hull'),whole=parts.get('span / plain'),fine=parts.get('span / fine')
  assert.ok(hull&&whole&&fine)
  const along=hull.attributes.position
  let from=Infinity,to=-Infinity
  for(let i=0;i<along.count;i++){from=Math.min(from,along.getX(i));to=Math.max(to,along.getX(i))}
  assert.ok(to-from>519)
  assert.ok(hull.attributes.position.count*8<whole.attributes.position.count+fine.attributes.position.count)
  for(const g of parts.values()){
    const position:unknown=g.attributes.position
    assert.ok(position instanceof BufferAttribute)
    const n=position.count
    for(const a of Object.values(g.attributes)){
      assert.ok(a instanceof BufferAttribute)
      assert.equal(a.count,n)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(g.index&&g.index.array.every(i=>i<n))
    g.dispose()
  }
  mat.dispose()
})

test('secondary paving shares weather uniforms and retains its Lambert material',()=>{
  const u=studyWeather(),mat=paint()
  assert.equal(deckFinish(mat,'SECONDARY',u),mat)
  assert.equal(mat.userData.deckFinish,u)
  assert.equal(u.grains.value.image.data?.length,256*256*4)
  mat.dispose();u.grains.value.dispose()
})

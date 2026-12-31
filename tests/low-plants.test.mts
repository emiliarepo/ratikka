import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Vector3,type BufferGeometry} from 'three'
import {complete} from '../web/core/works.js'
import {KEPT,LONG,herbs,thicketSteps} from '../web/town/flora/thicket.js'
import {createLow} from '../web/town/flora/low.js'
import {floraUniforms} from '../web/town/flora/shader.js'
import {vertexOf} from './fixtures/shader-uniforms.mjs'

const FACTOR=3,DIM=192*FACTOR+2
type Paint=(x:number,z:number)=>number
/** A flat tile, painted by the metre. */
function tile(paint:Paint,walls:[string,[number,number][][]][]=[]){
  const ground=new Uint8Array(DIM*DIM)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)ground[j*DIM+i]=paint((i-.5)/FACTOR,(j-.5)/FACTOR)
  return {key:'0_0',x:0,z:0,dim:DIM,factor:FACTOR,ground,h:new Int16Array(193*193),blocked:new Uint8Array(193*193/8+1),walls}
}
const grow=(t:ReturnType<typeof tile>,near:readonly number[]=[],taken=(_x:number,_z:number)=>false)=>complete(thicketSteps(t,2,2,near,taken))
const tops=(position:Float32Array)=>Array.from({length:position.length/3},(_,i)=>position[i*3+1])

test('a narrow bed holds a clipped hedge that stays on it, and the same one every time',()=>{
  const street=tile((x,z)=>z>29&&z<30.4?3:6),{body,shoots}=grow(street)
  assert.ok(body&&shoots.n>1000)
  const high=Math.max(...tops(body.position))
  assert.ok(high>.7&&high<1.35,`${high} m`)
  for(let i=0;i<shoots.n;i++){
    const z=shoots.root[i*4+2]
    assert.ok(z>28.8&&z<30.6,`a shoot at ${z}`)
  }
  assert.deepEqual(grow(street).shoots.root,shoots.root)
})

test('a clipped hedge has long new shoots, and each of their pieces stands on the one below',()=>{
  const {shoots}=grow(tile((x,z)=>z>29&&z<30.4?3:6)),long:number[]=[]
  for(let i=0;i<shoots.n;i++){
    assert.ok(shoots.sort[i]>=KEPT,'all of it is kept')
    if(shoots.sort[i]>=LONG)long.push(i)
  }
  assert.ok(long.length>5&&long.length<shoots.n*.05,`${long.length} of ${shoots.n}`)
  const place=(i:number)=>new Vector3().fromArray(shoots.root,i*4)
  const lowest=long.filter(i=>!long.some(k=>k!==i&&place(k).y<place(i).y&&place(k).distanceTo(place(i))<.25))
  // Those start on the hedge itself.
  for(const i of lowest)assert.ok(Array.from({length:shoots.n},(_,k)=>k).some(k=>shoots.sort[k]<LONG&&place(k).distanceTo(place(i))<.01),'a shoot in the air')
})

test('a hedge sinks between its masses, where it is darker, and its dead leaves lie at the foot',()=>{
  const {shoots,weeds}=grow(tile(x=>x<30?3:6)),open=Array.from({length:shoots.n},(_,i)=>shoots.way[i*4+3])
  assert.ok(open.filter(v=>v<.45).length>shoots.n*.1&&open.filter(v=>v>.8).length>shoots.n*.2,'deep and outer shoots side by side')
  assert.ok(weeds[herbs.indexOf('fallen')].n>0,'nothing lies at its foot')
})

test('single leaves come with the eye and go with it',()=>{
  const u=floraUniforms(),low=createLow(u),bed=complete(low.plant(tile((x,z)=>z>29&&z<30.4?3:6),2,2,[],()=>false))
  assert.ok(bed)
  const far=bed.group.children.length
  bed.update({x:30,z:90})
  assert.equal(bed.group.children.length,far)
  low.show(true)
  bed.update({x:30,z:31})
  const near=bed.group.children.length
  assert.ok(near>far&&near<far+12,`${near-far} more to draw`)
  bed.update({x:30,z:90})
  assert.equal(bed.group.children.length,far)
  bed.update({x:30,z:31})
  bed.dispose()
  assert.equal(bed.group.children.length,0)
  low.dispose()
})

test('nothing grows on a track, or where a station has taken the ground',()=>{
  const bed=tile(()=>3),{shoots}=grow(bed,[24,30,36,30,NaN])
  assert.ok(shoots.n)
  for(let i=0;i<shoots.n;i++)assert.ok(Math.abs(shoots.root[i*4+2]-30)>2)
  const {body,shoots:none,weeds}=grow(tile(x=>x<30?3:1),[],()=>true)
  assert.equal(body,undefined)
  assert.equal(none.n+weeds.reduce((sum,{n})=>sum+n,0),0)
})

test('weeds stay in lawns, along kerbs and at the foot of walls',()=>{
  const walls:[string,[number,number][][]][]=[['house',[[[26,26],[34,26],[34,32],[26,32]]]]]
  let found=0
  for(const x of [0,192*3,192*7,192*12]){
    // The same street in several parts of the city, since some are swept better.
    const street={...tile(()=>6),x,walls:walls.map(([id,poly]):[string,[number,number][][]]=>[id,poly.map(ring=>ring.map(([u,v]):[number,number]=>[u+x,v]))])}
    for(const {n,root} of complete(thicketSteps(street,2+x/12,2,[],()=>false)).weeds)for(let i=0;i<n;i++){
      const u=root[i*4]-x,v=root[i*4+2],off=Math.max(26-u,u-34,26-v,v-32)
      assert.ok(off>.02&&off<.08,`${off} m from the wall`)
      found++
    }
  }
  assert.ok(found>5,`${found}`)
  const {weeds}=grow(tile(()=>7))
  assert.equal(weeds.reduce((sum,{n})=>sum+n,0),0,'none on the carriageway')
})

// Three frees every row that is still on a shape when it goes, also those that other shapes draw with.
test('a bed that is left behind keeps its hands off the leaves of the others',()=>{
  const low=createLow(floraUniforms()),street=tile((_,z)=>z>29&&z<30.4?3:6)
  const [left,kept]=[2,3].map(i=>{
    const bed=complete(low.plant(street,i,2,[],()=>false))
    assert.ok(bed)
    return bed
  })
  const shapes=(of:typeof left)=>of.group.children.flatMap(o=>o instanceof Mesh?[o.geometry as BufferGeometry]:[])
  const needed=new Set(shapes(kept).flatMap(g=>Object.values(g.attributes)))
  assert.ok(shapes(left).some(g=>Object.values(g.attributes).some(row=>needed.has(row))),'the beds share a leaf')
  let gone=0
  for(const g of shapes(left))g.addEventListener('dispose',()=>{
    gone++
    assert.ok(!Object.values(g.attributes).some(row=>needed.has(row)))
  })
  const drawn=left.group.children.length
  left.dispose()
  assert.equal(gone,drawn)
})

test('every leaf of a hedge and a weed can be seen',()=>{
  const low=createLow(floraUniforms()),seen=new Set<number>()
  // A street with a hedge, a lawn behind it and a wall at its foot.
  const street=tile((_,z)=>z>29&&z<30.4?3:z<29?1:6),bed=complete(low.plant(street,2,2,[],()=>false))
  assert.ok(bed)
  for(const o of bed.group.children){
    if(!(o instanceof Mesh)||!o.geometry.getAttribute('ink'))continue
    const p=(o.geometry as BufferGeometry).getAttribute('position'),[a,b,c]=[0,1,2].map(()=>new Vector3())
    seen.add(p.count)
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
      assert.ok(b.sub(a).cross(c.sub(a)).length()>1e-7,`triangle ${i/3} of ${p.count/3} has no area`)
    }
  }
  assert.ok(seen.size>1,'a hedge and at least one weed')
})

// The points of a leaf carry no normal of their own. The sun map looks beside a place along it, found nothing, and lit plants in the shade of a house.
test('a leaf hands the sun map a normal that the shader gives it',()=>{
  const low=createLow(floraUniforms()),{plant}=low,plants=complete(plant(tile((x,z)=>z>29&&z<30.4?3:1),2,2,[],()=>false))
  let seen=0
  plants?.group.traverse(leaf=>{
    if(!(leaf instanceof Mesh)||!leaf.geometry.getAttribute('ink'))return
    seen++
    assert.match(vertexOf(leaf),/normalLocal = (?!normal;)/)
  })
  assert.ok(seen>1)
  low.dispose()
})

// Seen on line 4: heads of cow parsley over the rails.
test('cow parsley keeps farther from a track than a low weed',()=>{
  const near:Record<string,number>={}
  let tall=0
  for(let x=0;x<192*40;x+=192){
    const track=[x+20,30,x+40,30,NaN],lawn={...tile(()=>1),x,h:Int16Array.from({length:193*193},(_,n)=>n%193*60)}
    complete(thicketSteps(lawn,2+x/12,2,track,()=>false)).weeds.forEach(({n,root},j)=>{
      if(herbs[j]==='parsley')tall+=n
      for(let i=0;i<n;i++)near[herbs[j]]=Math.min(near[herbs[j]]??9,Math.abs(root[i*4+2]-30))
    })
  }
  assert.ok(tall>50,`${tall} plants`)
  assert.ok(near.parsley>=3.3,`${near.parsley} m`)
  assert.ok(near.daisy<2.3,`${near.daisy} m`)
})

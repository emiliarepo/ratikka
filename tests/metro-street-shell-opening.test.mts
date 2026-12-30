import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {type Building,type Tile} from '../web/town/ground/spatial.js'
import {cutStreetShell,subtractShellVolumes} from '../web/stations/parts/access/shell-opening.js'

test('local arcade opening preserves original face identity, existing repair fragments and the roof',()=>{
  const shell:Building={id:'shell',rings:[],tri:Int16Array.from([
    0,0,0, 0,300,0, 300,0,0, // ground facade face
    0,700,0, 300,700,0, 0,700,300, // unrelated roof
  ]),renderTri:Float64Array.from([0,0,0,0,300,0,220,0,0, 0,700,0,300,700,0,0,700,300]),
  renderSource:Uint32Array.from([0,1])}
  const cut=subtractShellVolumes(shell,[[[.25,.25,-.2],[1.75,2,.2]]],0,0)
  assert.ok(cut.renderSource.length>1&&cut.renderSource.length===cut.renderTri.length/9)
  assert.equal(cut.renderSource.at(-1),1)
  assert.deepEqual(cut.renderTri.slice(-9),shell.renderTri!.slice(-9))
  const clipped=Array.from(cut.renderSource).flatMap((f,i)=>f===0?Array.from(cut.renderTri.slice(i*9,i*9+9)):[])
  assert.ok(clipped.length)
  for(let i=0;i<clipped.length;i+=9){
    const x=(clipped[i]+clipped[i+3]+clipped[i+6])/3,y=(clipped[i+1]+clipped[i+4]+clipped[i+7])/3
    assert.ok(x<=25||x>=175||y<=25||y>=200)
    assert.ok(Math.max(clipped[i],clipped[i+3],clipped[i+6])<=220)
  }
  assert.strictEqual(cut.tri,shell.tri)
  assert.throws(()=>subtractShellVolumes(shell,[[[3,3,3],[4,4,4]]],0,0),/does not cut/)
})


test('polygonal cuts remove only the tilted portal prism, not the box around it',()=>{
  const shell:Building={id:'slab',rings:[],tri:Int16Array.from([
    0,200,0,500,200,0,0,200,500,
    0,1000,0,500,1000,0,0,1000,500,
  ])}
  const vertices=[[.7,.7],[2.5,1.05],[1.10,3.10]] as const
  const fitted=subtractShellVolumes(shell,[],0,0,[{vertices,y:[1.5,2.4]}])
  assert.deepEqual(Array.from(fitted.renderTri.slice(-9)),Array.from(shell.tri.slice(-9)))
  // The face is still present in the two far corners inside the triangle's
  // bounding box but outside its diagonal walls.
  const cross=(a:readonly number[],b:readonly number[],q:readonly number[])=>(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0])
  for(let i=0;i<fitted.renderSource.length;i++)if(fitted.renderSource[i]===0){
    const t=fitted.renderTri.subarray(i*9,i*9+9),p=[(t[0]+t[3]+t[6])/300,(t[2]+t[5]+t[8])/300]
    assert.ok(!vertices.every((a,k)=>cross(a,vertices[(k+1)%vertices.length],p)>1e-8),JSON.stringify(p))
  }
})

test('a door that names the plan of its shell opens at any height, and no other plan',async()=>{
  const wall=(top:number,width=300)=>Int16Array.from([0,0,0, 0,top,0, width,0,0, width,0,0, 0,top,0, width,top,0])
  const sha=(tri:Int16Array)=>createHash('sha256').update(new Uint8Array(tri.buffer)).digest('hex')
  const opening={owner:'mall',tile:'0_0',sourceFaces:2,planSha256:sha(wall(0)),boxes:[[[.5,.2,-.2],[1.5,2,.2]]] as const}
  const tile=(tri:Int16Array)=>({key:'0_0',x:-96,z:-96,buildings:[{id:'mall',rings:[],tri}]}) as unknown as Tile
  for(const top of [2600,1900]){
    const [cut]=(await cutStreetShell(tile(wall(top)),opening)).buildings
    assert.ok(cut.renderSource!.length>2,String(top))
  }
  await assert.rejects(cutStreetShell(tile(wall(2600,310)),opening),/revision changed: mall/)
})

test('a door opens in the coarse and in the finest survey of its house, each by its own faces',async()=>{
  const face=(z:number)=>[0,0,z, 0,300,z, 300,0,z]
  const coarse=Int16Array.from([...face(0),...face(400)]),finest=Int16Array.from([...face(400),...face(500),...face(0)])
  const sha=(tri:Int16Array)=>createHash('sha256').update(new Uint8Array(tri.buffer)).digest('hex')
  const opening={owner:'house',tile:'0_0',sourceFaces:2,sourceSha256:sha(coarse),faceIds:[0],
    upright:{faces:3,sha256:sha(finest),faceIds:[2]},boxes:[[[.2,.2,-.2],[1,1,.2]]] as const}
  const tile=(tri:Int16Array)=>({key:'0_0',x:-96,z:-96,buildings:[{id:'house',rings:[],tri}]}) as unknown as Tile
  for(const [tri,front] of [[coarse,0],[finest,2]] as const){
    const [cut]=(await cutStreetShell(tile(tri),opening)).buildings,rows=[...cut.renderSource!]
    assert.ok(rows.filter(f=>f===front).length>1)
    assert.equal(rows.filter(f=>f!==front).length,tri.length/9-1)
  }
  await assert.rejects(cutStreetShell(tile(Int16Array.from([...face(400),...face(500),...face(1)])),opening),/revision changed: house/)
})

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {hydrate,type Building} from '../web/town/ground/spatial.js'
import {subtractShellVolumes} from '../web/stations/parts/access/shell-opening.js'
import {cutKaivotaloArcade} from '../web/stations/metro/central/kaivotalo-opening.js'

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

const archive=process.env.METRO_ARCADE_TILE
test('exact Kaivotalo edit changes lower arcade faces only and refuses an altered owner',{skip:!archive},async()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(archive!)).toString()))
  const source=tile.buildings.find(b=>b.id==='b739684')!
  const fitted=await cutKaivotaloArcade(tile)
  const cut=fitted.buildings.find(b=>b.id===source.id)!
  assert.notStrictEqual(cut,source)
  assert.strictEqual(cut.tri,source.tri)
  assert.deepEqual(fitted.buildings.filter(b=>b!==cut),tile.buildings.filter(b=>b!==source))
  // Existing roof fixes at 31.20 metres and other high fragments retain
  // both their positions and original source-face identity.
  const roof=(b:Building)=>Array.from(b.renderSource!).flatMap((face,i)=>{
    const row=Array.from(b.renderTri!.slice(i*9,i*9+9))
    return Math.min(row[1],row[4],row[7])>730?[[face,...row]]:[]
  })
  assert.deepEqual(roof(source),roof(cut))
  assert.ok(cut.renderTri!.length>0)
  const modified={...source,tri:source.tri.slice()}
  modified.tri[0]++
  await assert.rejects(cutKaivotaloArcade({...tile,buildings:tile.buildings.map(b=>b===source?modified:b)}),/revision changed/)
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

const sokosArchive=process.env.METRO_SOKOS_TILE
test('exact Sokos façade clip preserves repaired high faces and all neighboring packed objects',{skip:!sokosArchive},async()=>{
  const {createCentralStreetPortals}=await import('../web/stations/metro/central/street-portals.js')
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(sokosArchive!)).toString()))
  const source=tile.buildings.find(b=>b.id==='b739911')!
  const portals=createCentralStreetPortals('light',true,true,true)
  try{
    const e=portals.find(d=>d.label==='E')!,s=portals.find(d=>d.label==='S')!
    assert.equal(e.group,s.group)
    assert.equal(e.fitTile,s.fitTile)
    const fitted=await e.fitTile!(tile),result=fitted.buildings.find(b=>b.id===source.id)!
    assert.strictEqual(result.tri,source.tri)
    assert.deepEqual(fitted.buildings.filter(b=>b!==result),tile.buildings.filter(b=>b!==source))
    const above=(b:Building)=>Array.from(b.renderSource!).flatMap((f,i)=>{
      const row=Array.from(b.renderTri!.slice(i*9,i*9+9))
      return Math.min(row[1],row[4],row[7])>910?[[f,...row]]:[]
    })
    assert.deepEqual(above(result),above(source))
    const at=(b:Building,x:number,z:number)=>{
      for(const [n,f] of b.renderSource!.entries()){
        if(f!==109)continue
        const [a,,c,d,,g,h,,l]=b.renderTri!.subarray(n*9,n*9+9)
        const u=x*100-(tile.x+96)*100-a,v=z*100-(tile.z+96)*100-c
        const dx=d-a,dz=g-c,ex=h-a,ez=l-c,k=dx*ez-dz*ex
        const p=(u*ez-v*ex)/k,q=(dx*v-dz*u)/k
        if(p>=0&&q>=0&&p+q<=1)return true
      }
      return false
    }
    // An actual sight ray hit this source face from the E vestibule.
    assert.ok(at(source,-393.137,-38.649))
    assert.equal(at(result,-393.137,-38.649),false)
    // The same slab still exists outside the sloping passenger corridor.
    assert.ok(at(source,-411,-59))
    assert.ok(at(result,-411,-59))
  }finally{for(const g of new Set(portals.map(d=>d.group)))portals.find(d=>d.group===g)!.dispose()}
})

test('exact Lasipalatsi F box retains packed collision except for its signed supported apron',{skip:!sokosArchive},async()=>{
  const {createCentralStreetPortals}=await import('../web/stations/metro/central/street-portals.js')
  const {lasipalatsiF,lasipalatsiFStreetApron,verifyLasipalatsiPavilion}=await import('../web/stations/metro/central/lasipalatsi-access.js')
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(sokosArchive!)).toString()))
  const original=tile.buildings.find(b=>b.id==='b832738')!
  assert.ok(tile.walls?.some(([id])=>id===original.id))
  assert.strictEqual(await verifyLasipalatsiPavilion(tile),tile)
  const bad={...original,tri:original.tri.slice()};bad.tri[0]++
  await assert.rejects(verifyLasipalatsiPavilion({...tile,buildings:tile.buildings.map(b=>b===original?bad:b)}),/revision changed/)
  const [x,y,z]=lasipalatsiF.point,[u,v]=lasipalatsiF.outward
  const floor=(a:number,d=0,h=y)=>lasipalatsiFStreetApron(x+u*a-v*d,z+v*a+u*d,h)
  assert.equal(floor(.90),y)
  for(const [a,d,h] of [[1.1,0,y],[.88,.97,y],[.92,0,y+1],[-1,0,y]])
    assert.equal(floor(a,d,h),undefined)
  const closed=createCentralStreetPortals('light',true,true,true)
  const work=createCentralStreetPortals('light',true,true,true,true)
  try{
    assert.deepEqual(closed.map(d=>d.label),['A','B','O','E','S'])
    assert.deepEqual(work.map(d=>d.label),['A','B','O','E','S','F'])
    assert.deepEqual(work.at(-1)?.replaces,['b832738'])
    assert.strictEqual(await work.at(-1)?.fitTile?.(tile),tile)
  }finally{for(const list of [closed,work])for(const g of new Set(list.map(d=>d.group)))list.find(d=>d.group===g)!.dispose()}
})

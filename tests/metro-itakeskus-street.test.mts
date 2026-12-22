import assert from 'node:assert/strict'
import {test} from 'node:test'
import {doors,itisMallSides,itisWorld,localWalk,platformY,streetY} from '../web/stations/metro/itakeskus/layout.js'
import {itisProofFoot,itisStreetRoute,itisVestibule} from '../web/stations/metro/itakeskus/street-proof.js'
import {advanceItisProof,streetTie} from './fixtures/itakeskus-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const tie:Point=[streetTie.at[0],streetTie.packedY,streetTie.at[1]]
test('source doorway coordinates distinguish street, corner and hall in the D vestibule',()=>{
  const keys=['outer','join','hall'] as const
  assert.deepEqual(keys.map(k=>itisVestibule[k].id),['n663817614','n664811223','n11947656005'])
  const expected=[[7406.17434,-4528.36775],[7408.50271,-4524.03647],[7403.14457,-4521.20005]]
  for(const [i,k] of keys.entries()){
    const [x,z]=itisVestibule[k].p,[u,,v]=itisWorld([x,0,z])
    assert.ok(Math.hypot(u-expected[i][0],v-expected[i][1])<.009)
  }
  assert.ok(Math.abs(itisVestibule.outer.p[0]-itisVestibule.join.p[0])<.025)
  assert.ok(Math.abs(itisVestibule.join.p[1]-itisVestibule.hall.p[1])<.062)
})

test("D turns right from the street, then keeps the mall side on the left looking down",()=>{
  const {outer,join,hall,mall}=itisVestibule
  const dx=join.p[0]-outer.p[0],dz=join.p[1]-outer.p[1]
  assert.equal(mall.id,'w52087497')
  // Counterclockwise in local x,z means camera-right in this y-up system.
  const right=(x:number,z:number)=>dx*z-dz*x
  assert.ok(right(hall.p[0]-join.p[0],hall.p[1]-join.p[1])>25)
  assert.ok(Math.abs(right(mall.toward[0]-join.p[0],mall.toward[1]-join.p[1]))<2.2)
  assert.equal(itisMallSides.mallZ,23.55)
  assert.equal(itisMallSides.glassZ,16.42)
  assert.ok(itisMallSides.mallZ>hall.p[1]&&hall.p[1]>itisMallSides.glassZ)
})

test('C follows the actual Tallinnanaukio link before joining its westbound platform walk',()=>{
  const junction=[112.15,1.06]
  const street=itisStreetRoute('C'),inner=localWalk('C','westbound')!.path
  const fork=street.findIndex(p=>Math.hypot(p[0]-junction[0],p[2]-junction[1])<.001)
  assert.ok(fork>1)
  assert.deepEqual(street.slice(0,fork+1),itisStreetRoute('D').slice(0,fork+1))
  assert.ok(Math.abs(street[fork][1]-11.073)<.035)
  const pin=street[fork+1]
  assert.deepEqual([pin[0],pin[2]],doors.C.at)
  assert.ok(Math.abs(street.at(-1)![1]-streetY)<.01)
  assert.ok(street.at(-1)![0]<inner[1][0])
  assert.equal(inner.at(-1)![1],platformY)
  assert.equal(localWalk('C','eastbound'),undefined)
})

test('covered lower pavement is not lifted into a station doorway or treated as a deck',()=>{
  assert.equal(itisProofFoot([-34.64,5.08,-2.75]),undefined)
  assert.equal(itisProofFoot([112.15,5.1,1.06]),undefined)
  assert.equal(itisProofFoot([itisVestibule.join.p[0],5.245,itisVestibule.join.p[1]]),undefined)
  assert.equal(itisProofFoot([115.96,11,15.2]),undefined)
  assert.equal(itisProofFoot([113.15,11,25.9]),undefined)
  assert.equal(itisProofFoot([NaN,11,25.9]),undefined)
  assert.ok(itisProofFoot(tie))
})

for(const door of ['A','B','C','D'] as const)for(const hz of [15,60])test(`${door} returns to its source-side public tie at ${hz}Hz`,()=>{
  const route=itisStreetRoute(door)
  const speed=2.28
  let p=tie,max=0
  for(const path of [route,route.toReversed()])for(let i=1;i<path.length;i++){
    const [x,,z]=path[i-1],[u,,v]=path[i],l=Math.hypot(u-x,v-z)
    const n=Math.ceil(l*hz/speed)
    for(let k=1;k<=n;k++){
      const t=k/n,q=advanceItisProof(p,x+t*(u-x),z+t*(v-z))
      assert.ok(q,JSON.stringify({door,hz,i,k,p,x,z,u,v}))
      max=Math.max(max,Math.abs(q[1]-p[1]))
      p=q
    }
    assert.ok(Math.abs(p[1]-path[i][1])<.001)
  }
  assert.ok(Math.hypot(p[0]-tie[0],p[2]-tie[2])<.001)
  assert.ok(Math.abs(p[1]-tie[1])<.015)
  assert.ok(Math.abs(route.at(-1)![1]-10.9)<.016)
  assert.ok(max<.035)
})

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {itisProofSurface} from '../web/stations/metro/itakeskus/street-proof.js'

const dir=process.env.METRO_ITIS_STREET_CITY
test('native Ground movement across the current exact city joins the raised pedestrian study, not its lower layer',{skip:!dir},()=>{
  assert.ok(dir)
  const manifest=readFileSync(join(dir,'city.json'))
  const digest=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
  assert.equal(digest(manifest),process.env.METRO_ITIS_STREET_MANIFEST,'identify the exact baseline explicitly')
  const decode=(name:string)=>JSON.parse(gunzipSync(readFileSync(join(dir,name+'.rc'))).toString())
  const g=new Ground(JSON.parse(manifest.toString()),decode('paths'))
  const paths=(['A','B','C','D'] as const).map(d=>({door:d,w:itisStreetRoute(d).map(itisWorld)}))
  for(const key of new Set(paths.flatMap(path=>path.w.map(([x,,z])=>cellKey(x,z))))){
    assert.ok(g.keys.has(key),key)
    g.tiles.set(key,hydrate(decode('tiles/'+key)))
  }
  const [x,,z]=paths[0].w[0],start=g.surface(x,z)
  assert.ok(!start.blocked&&Math.abs(start.y-streetTie.packedY)<.06)
  const old=paths.map(({door,w})=>{
    const goal=g.surface(w.at(-1)![0],w.at(-1)![2])
    assert.ok(goal.blocked||Math.abs(goal.y-10.9)>4,door+' used the lower deck')
    return goal.y
  })
  // This mounts the provider only on a fresh and isolated Ground instance.
  // No global/real-client defaults, map surfaces, tram or bus behavior are changed.
  g.piers=itisProofSurface()
  for(const {door,w} of paths)for(const hz of [15,60]){
    const p={x:start.x,y:start.y,z:start.z}
    let steps=0,maxYJump=0
    for(const run of [w,w.toReversed()])for(let i=1;i<run.length;i++){
      const [x0,,z0]=run[i-1],[x1,,z1]=run[i],d=Math.hypot(x1-x0,z1-z0)
      const n=Math.ceil(d*hz/2.28)
      for(let j=1;j<=n;j++){
        const s=j/n,nextX=x0+(x1-x0)*s,nextZ=z0+(z1-z0)*s,previousY=p.y
        assert.ok(g.move(p,nextX-p.x,nextZ-p.z),JSON.stringify({door,hz,i,j,p,nextX,nextZ}))
        assert.equal(g.surface(p.x,p.z,p.y).source,'itis-raised-proof')
        maxYJump=Math.max(maxYJump,Math.abs(p.y-previousY))
        steps++
      }
    }
    assert.ok(maxYJump<.034)
    assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<.001&&Math.abs(p.y-start.y)<.06)
    console.log(door,hz,steps,'native walk ticks, largest per-tick climb/fall',maxYJump.toFixed(5))
  }
  for(const [i,{w}] of paths.entries()){
    const [x,,z]=w.at(-1)!
    assert.notEqual(g.surface(x,z,old[i]).source,'itis-raised-proof')
  }
})

import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {cutExactItisShell} from '../web/stations/metro/admission/masks.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'

test('the D study opens the mapped street aperture while retaining the rest of the exact Itis mesh',{skip:!dir},()=>{
  assert.ok(dir)
  const raw=readFileSync(join(dir,'tiles',dStudyCut.tile+'.rc'))
  const sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex')
  assert.equal(sha(raw),dStudyCut.originalTileSha)
  const data=JSON.parse(gunzipSync(raw).toString())
  const b=data.buildings.find((b:{id:string})=>b.id===dStudyCut.owner)
  assert.ok(b)
  const bytes=Buffer.from(b.tri,'base64')
  assert.equal(sha(bytes),dStudyCut.originalTriangleSha)
  const tile=hydrate(data),shell=tile.buildings.find(b=>b.id===dStudyCut.owner)!
  const old=shell.tri
  assert.ok(old instanceof Int32Array)
  assert.equal(old.length/9,445)
  const cx=(data.i+.5)*192,cz=(data.k+.5)*192
  const cut=cutExactItisShell(tile),after=cut.buildings.find(b=>b.id===dStudyCut.owner)!
  const {renderSource,renderTri}=after
  assert.ok(renderSource&&renderTri)
  assert.equal(after.tri,old)
  assert.equal(renderSource.length,451)
  assert.equal([...renderSource].filter(i=>i===148).length,7)
  for(const [i,other] of tile.buildings.entries())
    if(other!==shell)assert.equal(cut.buildings[i],other,other.id)
  assert.throws(()=>cutExactItisShell(cut),/Wrong exact Itis aperture shell/)
  assert.throws(()=>cutExactItisShell({...tile,buildings:tile.buildings.map(b=>b===shell?
    {...b,tri:new Int16Array(old)}:b)}),/Wrong exact Itis aperture shell/)
  assert.deepEqual(dStudyCut.rows.map(r=>r[0]),[148])
  const replaced=new Set<number>(dStudyCut.rows.map(r=>r[0]))
  const sourceProof=[...renderSource.entries()].filter(([,n])=>!replaced.has(n))
  assert.equal(sourceProof.length,old.length/9-1)
  for(const [i,n] of sourceProof)assert.deepEqual([...renderTri.slice(i*9,i*9+9)],[...old.slice(n*9,n*9+9)])
  const material=new MeshBasicMaterial({side:DoubleSide})
  function mesh(source:ArrayLike<number>){
    const g=new BufferGeometry(),v=Array.from(source,(x,i)=>x*.01+(i%3===0?cx:i%3===2?cz:0))
    g.setAttribute('position',new Float32BufferAttribute(v,3))
    return new Mesh(g,material)
  }
  const a=mesh(old),n=mesh(renderTri)
  const hit=(m:typeof a,x:number,y:number)=>{
    const p=new Vector3(...itisWorld([x,y,13.4])),q=new Vector3(...itisWorld([x,y,16.3]))
    return new Raycaster(p,q.sub(p).normalize(),0,2.9).intersectObject(m).length
  }
  for(const d of [-.46,0,.46])for(const h of [.35,1.66,2.24]){
    assert.ok(hit(a,itisVestibule.outer.p[0]+d,11.02+h))
    assert.equal(hit(n,itisVestibule.outer.p[0]+d,11.02+h),0)
  }
  for(const [dx,y] of [[-1.42,12.35],[1.42,12.35],[0,10.66],[0,13.65]]){
    assert.ok(hit(a,itisVestibule.outer.p[0]+dx,y))
    assert.ok(hit(n,itisVestibule.outer.p[0]+dx,y))
  }
  a.geometry.dispose();n.geometry.dispose();material.dispose()
})

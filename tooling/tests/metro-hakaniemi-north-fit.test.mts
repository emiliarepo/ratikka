import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {hydrate} from '../web/core/spatial.js'
import {hakaniemiNorthAnchors as anchors,hakaniemiNorthBank as banks,hakaniemiNorthFlightFit as profile,
  hakaniemiNorthHall as hall,hakaniemiNorthCrossHall as cross,hakaniemiNorthLifts as lifts,
  hakaniemiNorthHallLevel as y,hakaniemiNorthLowerFit as lower,fitHakaniemiNorthShell} from '../web/metro/east/hakaniemi-north-fit.js'

const between=(n:number,lo:number,hi:number)=>n>=lo&&n<=hi
const contains=(poly:readonly (readonly [number,number])[],x:number,z:number)=>poly.reduce((inside,[a,b],i)=>{
  const [c,d]=poly[(i+1)%poly.length]
  return (b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b)?!inside:inside
},false)
test('separate true north doors descend to one hall rather than a second copy',()=>{
  const delta=anchors.B.street[0]-anchors.A.street[0]
  assert.ok(between(delta,20.7,20.8))
  assert.equal(anchors.B.id,'n10719145719')
  assert.equal(anchors.A.id,'n189412266')
  for(const id of ['A','B'] as const){
    const {street,pavement,shortFoot}=anchors[id]
    assert.ok(street[1]>5.6)
    assert.ok(street[1]-pavement[1]<.058)
    assert.equal(shortFoot[1],y)
    assert.ok(contains(hall,shortFoot[0],shortFoot[2]-.3),id+' comb reaches the same hall')
  }
  for(const lift of lifts)assert.ok(contains(hall,lift.x,lift.z),lift.id)
  assert.deepEqual(lifts.map(l=>l.travel),['street-hall','hall-platform','hall-platform'])
  assert.equal(lifts[0].to,lifts[1].from,'separate lift transfers share the hall floor, not the shaft')
})
test('continuous north bank fits real mapped axis, lower cross-hall and packed platform',()=>{
  const third=banks[2],p=profile(third)
  assert.ok(between(p.run,46.54,46.56))
  assert.ok(between(p.slope,.575,.579),'shorten the slope with level combs, not an unrealistic gentle incline')
  assert.ok(contains(hall,third.from[0],third.from[2]-.3))
  assert.ok(contains(cross,third.to[0],third.to[2]+.3))
  assert.ok(contains(cross,banks[3].from[0],banks[3].from[2]-.2))
  assert.equal(third.to[1],lower)
  assert.deepEqual(banks.map(f=>f.lanes?.length??0),[2,0,3,2])
  assert.deepEqual(banks[3].to,[226.092,-21,-1217.945],'actual rail-side landing kept')
  for(const flight of banks){
    const f=profile(flight)
    assert.ok(f.slope<.61,'5 m upper descent needs the fitted run, not the short OSM line alone')
    let last=Infinity
    for(let i=0;i<=200;i++){
      const [x,h,z]=f.frame(f.run*i/200)
      const foot=f.sample(x,z)
      assert.ok(foot!==undefined&&Math.abs(foot-h)<1e-10)
      assert.ok(h<=last+1e-10)
      const [xWall,,zWall]=f.frame(f.run*i/200,flight.halfWidth+.35)
      assert.equal(f.sample(xWall,zWall),undefined)
      last=h
    }
  }
})


test('exact north thresholds cut only the two street shells, not the Lyyra facade or terrain wholesale',
  {skip:!process.env.HAKANIEMI_PACK},async()=>{
    const directory=dirname(process.env.HAKANIEMI_PACK!)
    const fixture=(key:string)=>hydrate(JSON.parse(gunzipSync(readFileSync(join(directory,'tiles',key+'.rc'))).toString()))
    for(const [key,owner] of [['0_-7','b878828'],['1_-7','b879253']]){
      const raw=fixture(key),cut=await fitHakaniemiNorthShell(raw)
      const shell=raw.buildings.find(b=>b.id===owner)!,fitted=cut.buildings.find(b=>b.id===owner)!
      assert.ok(fitted.renderTri?.length&&fitted.renderSource?.length)
      assert.notEqual(fitted.renderTri,shell.renderTri)
      assert.equal(fitted.tri,shell.tri)
      assert.equal(fitted.rings,shell.rings)
      assert.equal(cut.h,raw.h)
      assert.equal(cut.blocked,raw.blocked)
      assert.equal(cut.walls,raw.walls)
      for(const [i,b] of cut.buildings.entries())assert.equal(b.id===owner,b!==raw.buildings[i])
      const prior=shell.renderTri??shell.tri
      const geometryKey=(mesh:typeof prior,row:number,id:number)=>id+':'+Array.from(mesh.slice(row*9,row*9+9)).join(',')
      const post=new Set(Array.from(fitted.renderSource,(source,i)=>geometryKey(fitted.renderTri!,i,source)))
      let untouched=0,roof=0
      for(let i=0;i<prior.length/9;i++){
        const kept=post.has(geometryKey(prior,i,shell.renderSource?.[i]??i))
        if(kept)untouched++
        if([1,4,7].every(k=>prior[i*9+k]>1000)){
          assert.ok(kept,owner+' retains its upper structure')
          roof++
        }
      }
      assert.ok(roof>10&&untouched>prior.length/9-12,JSON.stringify({owner,roof,untouched,faces:prior.length/9}))
      // A stale archive must not get a similarly shaped, unreviewed opening.
      const bad=fixture(key)
      const badShell=bad.buildings.find(b=>b.id===owner)!
      badShell.tri[0]++
      await assert.rejects(fitHakaniemiNorthShell(bad),/revision changed/)
    }
    const south=fixture('1_-6')
    assert.equal(await fitHakaniemiNorthShell(south),south)
  })

// Run from the repository root after a northern bake.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,localSurface,cellKey} from '../web/town/ground/spatial.js'
import {finite,list,numbers,record} from '../web/core/rc.js'
import type {Point} from '../web/core/route.js'

const read=(k:string):unknown=>JSON.parse(gunzipSync(readFileSync('web/city/'+k+'.rc')).toString())
const paths=read('paths')
assert.ok(record(paths)&&list(paths.crossings)&&list(paths.platforms))
const ground=new Ground(JSON.parse(readFileSync('web/city/city.json','utf8')),paths)
for(let i=-3;i<0;i++)for(let j=-19;j<=-17;j++){
  const tile=hydrate(read('tiles/'+i+'_'+j))
  ground.tiles.set(tile.key,tile)
}

const approaches:Record<string,{lanes:[number,number,number][],below:number[]}>={
  Topparikuja:{lanes:[[0,16,21]],below:[12,26]},
  Opastinsilta:{lanes:[[-3.8,24,32],[3.8,24,32]],below:[2,36]},
  Kirjurinkatu:{lanes:[[0,16,55]],below:[2,33]},
  Junailijankuja:{lanes:[[-3.8,14,18],[3.8,46,18]],below:[9,38]}
}
const candidates=paths.crossings.filter(d=>record(d)&&d.kansi)
assert.equal(candidates.length,4)
const decks=candidates.map(d=>{
  assert.ok(record(d)&&numbers(d.axis)&&typeof d.name==='string')
  const bankSteps=d.bankSteps??[]
  assert.ok(list(bankSteps))
  const steps=bankSteps.map(row=>{
    assert.ok(list(row))
    return row.map((pair):[Point,Point]=>{
      assert.ok(list(pair)&&numbers(pair[0])&&numbers(pair[1]))
      function point(row:number[]):Point{
        const [x,y,z]=row
        return [x,y,z]
      }
      return [point(pair[0]),point(pair[1])]
    })
  })
  return {axis:d.axis,name:d.name,bankSteps:steps}
})
assert.equal(decks.flatMap(d=>d.bankSteps||[]).length,3)
for(const d of decks){
  const [x,z,u,v,L,y]=d.axis
  const {lanes,below}=approaches[d.name]
  const at=(s:number,t:number,h?:number)=>ground.surface(x+s*u-t*v,z+s*v+t*u,h)
  for(const [t,a,b] of lanes){
    const p=at(-a-.6,t)
    assert(!p.blocked&&!p.object,d.name+' north or west threshold')
    for(const sign of [1,-1]){
      const distance=sign*(L+a+b+1.2)
      assert(ground.move(p,distance*u,distance*v),d.name+' upper '+t+' '+sign)
      assert(Math.abs(p.y-at(sign===1?L+b+.6:-a-.6,t).y)<.01)
    }
    const p0=at(0,t,y-6)
    assert(!ground.move(p0,-6*u,-6*v),d.name+' lower wall')
  }
  for(const s of below){
    const p=at(s,-9,y-6)
    assert(!p.blocked&&!p.object)
    for(const sign of [1,-1])assert(ground.move(p,-18*v*sign,18*u*sign),d.name+' sidewalk')
  }
  for(const steps of d.bankSteps||[]){
    const mid=(pair:[Point,Point]):Point=>{
      const p=pair[0].map((a,i)=>(a+pair[1][i])/2)
      return [p[0],p[1],p[2]]
    }
    const head=mid(steps[0]),foot=mid(steps[steps.length-1])
    const p=ground.surface(foot[0],foot[2],foot[1])
    assert(!p.blocked&&!p.object)
    for(const target of [head,foot]){
      assert(ground.move(p,target[0]-p.x,target[2]-p.z),d.name+' lower steps')
      assert(Math.abs(p.y-target[1])<.25,d.name+' steps meet terrain')
    }
  }
  // Inspect metre-grid edges independently of the bridge and platform meshes.
  const height=(a:number,b:number)=>{
    const tile=ground.tiles.get(cellKey(a,b))
    assert.ok(tile)
    return localSurface(tile,a,b).y
  }
  let max=0
  for(let i=Math.floor(x)-60;i<=x+60;i++)for(let j=Math.floor(z)-60;j<=z+60;j++){
    const s=(i-x)*u+(j-z)*v,t=(j-z)*u-(i-x)*v
    if(s<0||s>L||Math.abs(t)>8)continue
    const h=height(i,j)
    max=Math.max(max,Math.abs(height(i+1,j)-h),Math.abs(height(i,j+1)-h))
  }
  assert(max<.15,d.name+' street delta '+max)
  console.log(d.name,'maximum street step',max.toFixed(2),'m')
}
const stops=paths.platforms.filter(d=>record(d)&&typeof d.track==='string'&&d.track.startsWith('13-')&&
  typeof d.name==='string'&&/Velodromi|Asemapäällikönkatu/.test(d.name)).map(d=>{
    assert.ok(record(d)&&typeof d.track==='string'&&typeof d.name==='string'&&finite(d.side)&&finite(d.width)&&
      list(d.points)&&d.points.every(numbers))
    return {track:d.track,name:d.name,side:d.side,width:d.width,points:d.points}
  })
assert.equal(stops.length,4)
for(const d of stops){
  const side=d.side*(1.35+d.width/2)
  const point=([x,,z,u,v]:number[])=>ground.surface(x-side*v,z+side*u)
  const p=point(d.points[2])
  assert.equal(p.kind,'platform')
  for(const row of [d.points[d.points.length-3],d.points[2]]){
    const q=point(row)
    assert(ground.move(p,q.x-p.x,q.z-p.z),d.name+' '+d.track)
    assert(Math.abs(p.y-q.y)<.01)
  }
}

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {fitsHApproach,hApproachGeometry,hApproachPavement,hApproachDepth,hApproachRoute,
  hApproachReviewed,hApproachCell,hApproachThreshold} from '../web/stations/metro/tapiola/h-approach.js'
import {helmakujaDeck} from '../web/stations/metro/tapiola/h-deck.js'
import {H_BEARING,H_POINT,H_DECK_START,H_PLATFORM_LANDING,tapiolaH} from '../web/stations/metro/tapiola/h-route.js'

const archive=process.env.RATIKKA_EXACT_H_PACK
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const hashMap:Record<string,string>|undefined=archive?JSON.parse(readFileSync(join(archive,'release.json'),'utf8')):undefined
const raw=(p:string):unknown=>{
  assert.ok(archive&&hashMap)
  const bytes=readFileSync(join(archive,'city',p))
  assert.equal(digest(bytes),hashMap[p],'exact asset '+p)
  return JSON.parse((p.endsWith('.rc')?gunzipSync(bytes):bytes).toString('utf8'))
}
function ground(){
  assert.ok(archive&&hashMap)
  assert.equal(digest(readFileSync(join(archive,'release.json'))),hApproachReviewed.archive)
  const original=new Ground(raw('city.json'),raw('paths.rc'))
  original.tiles.set(hApproachCell,hydrate(raw('tiles/'+hApproachCell+'.rc')))
  assert.equal(hashMap['tiles/'+hApproachCell+'.rc'],hApproachReviewed.tile)
  const updated=new Ground(original.meta,raw('paths.rc'))
  const tile=original.tiles.get(hApproachCell)
  assert.ok(tile)
  updated.tiles.set(hApproachCell,tile)
  return {original,updated}
}
const station:Station={id:'2000103',fi:'Tapiola',sv:'Hagalund',platform:[[0,-24,0]],
  entrances:[{id:tapiolaH,label:'H',x:H_POINT[0],y:H_POINT[1],z:H_POINT[2],landing:H_PLATFORM_LANDING}]}
test('reject other RC revisions and wrong H inventory',()=>{
  const helmakuja={citySha:hApproachReviewed.city,tileSha:hApproachReviewed.tile}
  assert.equal(fitsHApproach({stations:[station],helmakuja}),true)
  assert.equal(fitsHApproach({stations:[],helmakuja}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:{...helmakuja,tileSha:'wrong'}}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:{...helmakuja,citySha:'wrong'}}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:null}),false)
})
test('H can only enter through signed doorway on correct physical level, regardless of view',()=>{
  const dx=Math.sin(H_BEARING),dz=-Math.cos(H_BEARING)
  const at=(s:number,y=0,d=0):[number,number,number]=>[H_POINT[0]+s*dx-d*dz,H_POINT[1]+y,H_POINT[2]+s*dz+d*dx]
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034),at(-.034),true),true)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(-.034),at(.034),false),true)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034,-4),at(-.034,-4),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034,0,1.12),at(-.034,0,1.12),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(4),at(-4),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(-.034),at(.034),true),false)
})
test('exact archived walls, original lower road and road headroom remain intact', {skip:!archive},()=>{
  const {original}=ground()
  const {sections,contact,visible,top}=hApproachGeometry()
  assert.ok(visible.length<top.length,'bridge top renders only up to older apron seam')
  let samples=0,road=0,headroom=Infinity,maxSlope=0
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i]
    const dy=Math.abs(b.centre[1]-a.centre[1])
    maxSlope=Math.max(maxSlope,dy/Math.hypot(b.centre[0]-a.centre[0],b.centre[2]-a.centre[2]))
    for(let j=0;j<=24;j++)for(let k=1;k<=19;k++){
      const t=j/24,f=k/20
      const interp=(u:number,v:number)=>u+(v-u)*t,g=(u:number,v:number)=>u+(v-u)*f
      const x=g(interp(a.left[0],b.left[0]),interp(a.right[0],b.right[0]))
      const z=g(interp(a.left[2],b.left[2]),interp(a.right[2],b.right[2]))
      const h=contact.height(x,z)
      if(h===undefined)continue
      const p=original.surface(x,z)
      assert.equal(p.blocked,false)
      assert.ok(p.y<h+.025,'no buried bridge tread '+[i,x,z,h,p.y])
      if(Math.abs(z-(-494.253-(x+7848.59)*.272))<2.75){
        road++;headroom=Math.min(headroom,h-p.y-hApproachDepth)
      }
      samples++
    }
  }
  assert.ok(samples>8_000)
  assert.ok(road>300&&headroom>=4.2)
  assert.ok(maxSlope<.058)
  console.log(JSON.stringify({samples,road,headroom,maxSlope}))
})
test('real Ground.move walks up the joined city deck from pavement and back without changing the lower/world surfaces', {skip:!archive},()=>{
  const {original,updated}=ground()
  const opt=helmakujaDeck(true,()=>updated.tiles.has(hApproachCell))
  updated.tapiola=opt
  const pavement=updated.surface(hApproachPavement[0],hApproachPavement[2])
  assert.equal(pavement.kind,'setts')
  assert.ok(Math.abs(pavement.y-hApproachPavement[1])<.003)
  const way=[pavement,...[...hApproachRoute,[-7834.16,0,-530.063],[-7836.746,0,-540.166],[-7837.713,0,-543.768],
    [-7838.613,0,-547.124],[-7839.33,0,-550.52],[-7840.47,0,-554.68],H_DECK_START,
    H_POINT].map(([x,,z])=>({x,z}))]
  // Stay in the real corridor, not a second coordinate system. Enforce no
  // nominal-frame movement discontinuity and both surface ownership changes.
  let total=0,uniqueOwners=new Set<string|undefined>(),maxStep=0
  for(const hz of [15,30,60])for(const lateral of [0,.10,-.10]){
    const player={x:pavement.x,y:pavement.y,z:pavement.z+lateral}
    for(const points of [way,[...way].reverse()])for(let i=1;i<points.length;i++){
      const p=points[i],a={...player}
      const dx=p.x-a.x,dz=p.z+lateral-a.z
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*hz/2.2))
      for(let j=0;j<n;j++){
        const before={...player}
        assert.equal(updated.move(player,dx/n,dz/n),true,'handoff '+JSON.stringify({p,before,i,j,hz,lateral}))
        const delta=Math.hypot(player.x-before.x,player.y-before.y,player.z-before.z)
        maxStep=Math.max(maxStep,delta)
        assert.ok(delta<.24,'nonphysical step '+JSON.stringify({before,player,delta}))
        const q=updated.surface(player.x,player.z,player.y)
        uniqueOwners.add(q.source)
        assert.equal(q.blocked,false)
        total++
      }
    }
    assert.ok(Math.hypot(player.x-pavement.x,player.y-pavement.y,player.z-pavement.z-lateral)<.10)
  }
  assert.ok(uniqueOwners.has('helmakuja-h-approach')&&uniqueOwners.has('helmakuja-h')&&uniqueOwners.has(undefined))
  let untouched=0
  for(let x=-7874;x<=-7825;x+=.4)for(let z=-556;z<=-466;z+=.55){
    const s=original.surface(x,z)
    const u=updated.surface(x,z,s.y)
    // The south cap is precisely a same-level addition on existing setts.
    if(u.source?.startsWith('helmakuja')){
      assert.ok(z> -484&&Math.abs(u.y-s.y)<.18)
      continue
    }
    assert.deepEqual(u,s,'no changes to lower world')
    untouched++
  }
  updated.tiles.clear()
  assert.ok(updated.surface(-7864.21,-489.85,8.65).missing,'unloaded tile cannot acquire fitted deck')
  opt.dispose()
  console.log(JSON.stringify({total,maxStep,untouched,surfaces:[...uniqueOwners]}))
})

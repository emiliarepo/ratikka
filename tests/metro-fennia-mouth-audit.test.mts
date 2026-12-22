import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {Ground,hydrate,type Building} from '../web/town/ground/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createKamppiWestStreet} from '../web/stations/metro/kamppi/west-street.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {fenniaPublic} from '../web/stations/metro/university/fennia.js'
import {opintoputkiArchive,opintoputkiReplaces} from '../web/stations/metro/university/opintoputki.js'
import {streetRows,visibleStreetRows} from '../web/town/buildings/shopfronts/model.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {sharedMountedDoors} from './metro-joined-mount.mjs'
import {auditNativeMouth} from './metro-mouth-audit.mjs'

const archive=process.env.RATIKKA_KAMPPI_ARCHIVE
const packed=(file:string)=>JSON.parse(gunzipSync(read(join(archive!,'city',file))).toString())
const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const UNI='1000104'

test('Fennia C/G opt-in changes only the two exact render owners in the 36-door mount', {skip:!archive},async t=>{
  const marker=read(join(archive!,'release.json')),fronts=JSON.parse(read(join(archive!,'city','fronts.json')).toString())
  assert.equal(digest(marker),opintoputkiArchive)
  const data=packed('metro.rc'),paths=packed('paths.rc'),stations=(data.stations as Station[])
  const by=(id:string)=>stations.find(s=>s.id===id)!
  const oldUni=createUniversityPublicPortals('light',by(UNI),true,true,true,true)
  const fixtures=[...sharedMountedDoors(stations,true),...createKamppiWestStreet('light',by('1000102'))]
  const ids=new Set(stations.map(s=>s.id)),routes=new Set(Object.keys(routesFrom(paths)))
  const registry=new StreetPortals(fixtures,ids,routes)
  try{
    const old=new StreetPortals([...fixtures.filter(x=>x.station!==UNI),...oldUni],ids,routes)
    const ng=registry.atStation(UNI),og=old.atStation(UNI)
    assert.deepEqual(og.map(x=>x.label),['B','A','F','D','E'])
    assert.deepEqual(ng.map(x=>x.label),['B','A','F','D','E','C','G'])
    assert.equal(old.doors.length,34)
    assert.equal(registry.doors.length,36)
    assert.equal(registry.componentsAt(UNI).length,1)
    assert.deepEqual(registry.doors.filter(d=>d.station!==UNI),old.doors.filter(d=>d.station!==UNI))
    assert.ok(ng.every(d=>d.group===ng[0].group&&d.contact===ng[0].contact&&!d.contact.advanceSupport))
    for(const d of og){
      const next=ng.find(p=>p.entrance===d.entrance)!
      assert.deepEqual(next.threshold,d.threshold)
      assert.deepEqual(next.streetStart,d.streetStart)
      assert.deepEqual(next.replaces,d.replaces)
    }
    assert.equal(fenniaPublic.liftPlayable,false)
    assert.equal(fenniaPublic.hours,undefined)
    const ground=new Ground(JSON.parse(read(join(archive!,'city','city.json')).toString()),paths)
    ground.passageContact=(from,x,z)=>registry.pavement(from,x,z)
    const fit=(b:Building)=>[b.id,b.tri,b.renderTri,b.renderSource,b.ownedStreetFrontOpenings]
    for(const key of ['0_-2','-1_-2','0_-1','-1_-1']){
      const tile=hydrate(packed('tiles/'+key+'.rc')),base=await old.fitTile(tile),combined=await registry.fitTile(tile)
      const expected=key===fenniaPublic.C.tile?fenniaPublic.C:key===fenniaPublic.G.tile?fenniaPublic.G:undefined
      assert.equal(combined.walls,base.walls)
      assert.equal(combined.ground,base.ground)
      assert.equal(combined.buildings.length,base.buildings.length)
      for(const [i,b] of base.buildings.entries()){
        const other=combined.buildings[i]
        assert.equal(other.id,b.id)
        assert.equal(other.tri,b.tri)
        if(b.id===expected?.owner){
          assert.notEqual(other,b)
          assert.notDeepEqual(other.renderTri,b.renderTri)
          assert.deepEqual(other.ownedStreetFrontOpenings?.map(x=>x.id),[expected.id])
        }else{
          assert.deepEqual(fit(other),fit(b),'unrelated owner '+b.id+' changed across '+key)
          if(b===tile.buildings[i])assert.equal(other,b)
          assert.deepEqual(visibleStreetRows(fronts[b.id],other),streetRows(fronts[b.id]))
        }
        if(key==='0_-1'&&b.id===opintoputkiReplaces)assert.equal(other,b)
      }
      ground.tiles.set(key,combined)
    }
    for(const label of ['C','G'] as const){
      const m=fenniaPublic[label]
      await t.test(label+' '+m.id+' exact native mouth',st=>{
        const proof=auditNativeMouth(registry,ground,UNI,{
          entrance:m.id,at:(u,v=0)=>m.at(-u,v,m.door[1]),apronEnd:label==='C'?.83:1.41,
        })
        st.diagnostic(JSON.stringify({mouth:m.id,automated:proof,
          hardware:'donor c85123e entire C→platform→G; exact art 4e1c290 only both inward and visual captures; no combined repeat'}))
      })
    }
  }finally{
    for(const owner of registry.components)owner.dispose()
    oldUni[0].dispose()
  }
})

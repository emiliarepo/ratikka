import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Ray,Raycaster,Vector3} from 'three'
import {visibleStreetRows,streetRows} from '../web/town/buildings/shopfronts/model.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {universityBank as bank,universityEntranceEvidence as entries} from '../web/stations/metro/university/public-fit.js'
import {createUniversityPublicGeometry,universityAWalk,universityBWalk,universityCWalk,universityDWalk,
  universityEWalk,universityFWalk,universityGWalk} from '../web/stations/metro/university/public-geometry.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {appendFennia,fitFenniaThresholds,fenniaPublic,fenniaCutsTerrain} from '../web/stations/metro/university/fennia.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {geometryDir} from './fixtures/metro-geometry.mjs'
const station:Station={id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
  platform:[[139,-22,-237],[206,-22,-369],[171,-22,-386],[97,-22,-258]],
  entrances:[{id:entries.A.id,label:'A',x:87,y:6.28,z:-160,landing:bank.landing},
    {id:entries.B.id,label:'B',x:73,y:6.01,z:-254,landing:bank.landing}],
}

test('C and G retain distinct addressed public doors and only one route under Kaisaniemenkatu',()=>{
  assert.equal(fenniaPublic.directory,57960)
  assert.equal(fenniaPublic.C.addr,'Vuorikatu 14')
  assert.equal(fenniaPublic.G.addr,'Mikonkatu 17 B/C')
  assert.equal(fenniaPublic.stairs,'1259067274')
  assert.equal(fenniaPublic.underpass,'219553247')
  assert.equal(fenniaPublic.firstJoin[1],1.70)
  assert.equal(fenniaPublic.toHall[1],-.36)
  assert.equal(fenniaPublic.liftPlayable,false)
  assert.equal(fenniaPublic.hours,undefined)
  for(const p of [universityCWalk,universityGWalk]){
    assert.equal(p.at(-1),bank.landing)
    assert.ok(p.includes(fenniaPublic.firstJoin))
    assert.ok(p.includes(fenniaPublic.toHall))
  }
  const portals=createUniversityPublicPortals('light',station,true,true,true,true,true)
  const ctrl=createUniversityPublicPortals('light',station,true,true,true,true)
  try{
    const r=new StreetPortals(portals,new Set([station.id]),new Set(['3-0']))
    assert.equal(r.components.length,1)
    assert.deepEqual(portals.map(d=>d.label).sort(),['A','B','C','D','E','F','G'])
    assert.deepEqual(ctrl.map(d=>d.label).sort(),['A','B','D','E','F'])
    assert.ok(portals.every(p=>p.contact===r.components[0].contact))
  }finally{portals[0].dispose();ctrl[0].dispose()}
})

test('all real walks keep one supported floor, including the two new joins and the existing split island',()=>{
  for(const quality of ['light','high'] as const){
    const g=createUniversityPublicGeometry(quality,true,true,true,true,true)
    try{
      for(const [name,r] of [['C',universityCWalk],['G',universityGWalk],['A',universityAWalk],['B',universityBWalk],['D',universityDWalk],
        ['E',universityEWalk],['F',universityFWalk]] as const) for(const path of [r.slice(1),r.slice(1).reverse()]){
        const [x,y,z]=path[0],p={x,y,z,bearing:.173,pitch:-.10}
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.069)
          for(let j=1;j<=n;j++){
            const x=a[0]+(b[0]-a[0])*j/n,z=a[2]+(b[2]-a[2])*j/n
            const m=stationStep(g.contact,p,x,z)
            assert.ok(m,JSON.stringify({name,quality,i,j,p,x,z,trace:g.mesh.debug()}))
            assert.ok(Math.abs(m[1]-p.y)<.209)
            assert.equal(g.contains(m),true,JSON.stringify({name,i,j,m}))
            ;[p.x,p.y,p.z]=m
          }
        }
        assert.equal(p.bearing,.173);assert.equal(p.pitch,-.10)
      }
      assert.equal(g.contains([135,-22,-278]),false)
      assert.equal(g.contains([25.275,6.166,-188.715]),false) // no upper arcade proxy
      assert.equal(g.contains([-44,-.36,-178]),false) // no Forum tunnel
    }finally{g.dispose()}
  }
})

test('both Fennia joins carry off-centre walkers without an opening into adjacent rooms',()=>{
  for(const quality of ['light','high'] as const){
    const g=createUniversityPublicGeometry(quality,true,true,true,true,true)
    try{
      for(const [join,offsets] of [['court',[-.76,-.55,-.29,0,.29,.55,.76]],['hall',[-.76,-.55,-.29,0,.29,.55,.76]]] as const){
        for(const offset of offsets){
          const a:Point=join==='court'?[55.72+offset,1.70,-186.25]:[81.08,-.36,-188.25+offset]
          const b:Point=join==='court'?[54+offset,1.70,-183.8]:[83.08,-.36,-188.25+offset]
          for(const [u,v] of [[a,b],[b,a]]){
            const [x,y,z]=u,p={x,y,z,bearing:.26,pitch:-.07}
            for(let i=1;i<=60;i++){
              const next=stationStep(g.contact,p,x+(v[0]-x)*i/60,z+(v[2]-z)*i/60)
              assert.ok(next,JSON.stringify({join,quality,u,v,i,offset}))
              ;[p.x,p.y,p.z]=next
            }
          }
        }
      }
      assert.equal(g.contact.obstructed([59.1,1.58,-186.40],[59.1,1.58,-185.05]),true)
    }finally{g.dispose()}
  }
})

test('the visibly open Mikonkatu transom is not two coplanar painted faces',()=>{
  const root=new Group(),written=appendFennia(root,'light')
  try{
    root.updateMatrixWorld(true)
    const d=fenniaPublic.G
    for(const w of [-.76,-.38,.35,.82]){
      const ray=new Raycaster(new Vector3(...d.at(-1,w,d.door[1]+2.54)),new Vector3(d.dir[0],0,d.dir[1]),0,1.11)
      assert.equal(ray.intersectObject(root,true).length,1)
    }
  }finally{written.dispose()}
})

test('the exact packed apertures preserve the other Fennia facades and real city movement in each direction',{skip:!geometryDir},async()=>{
  const city=JSON.parse(readFileSync(geometryDir+'/city.json').toString())
  const rc=(path:string)=>JSON.parse(gunzipSync(readFileSync(geometryDir+'/'+path+'.rc')).toString())
  const front=JSON.parse(readFileSync(geometryDir+'/fronts.json').toString())
  const ground=new Ground(city,rc('paths'))
  const ports=createUniversityPublicPortals('light',station,true,true,true,true,true)
  const registry=new StreetPortals(ports,new Set([station.id]),new Set(['3-0']))
  ground.passageContact=(p,x,z)=>registry.pavement(p,x,z)
  for(const k of ['0_-2','-1_-2','0_-1','-1_-1'])ground.tiles.set(k,hydrate(rc('tiles/'+k)))
  try{
    for(const label of ['C','G'] as const){
      const d=fenniaPublic[label],port=ports.find(x=>x.label===label)!
      const tile=ground.tiles.get(d.tile)!,cut=await fitFenniaThresholds(tile)
      const old=tile.buildings.find(b=>b.id===d.owner)!,fresh=cut.buildings.find(b=>b.id===d.owner)!
      assert.ok(fresh.renderTri)
      assert.equal(fresh.tri,old.tri)
      const oldRows=streetRows(front[d.owner]),newRows=visibleStreetRows(front[d.owner],fresh)
      assert.deepEqual(fresh.ownedStreetFrontOpenings?.map(o=>o.id),[d.id])
      if(label==='C'){
        assert.equal(oldRows[0].doors[0].id,d.id)
        assert.deepEqual(newRows[0].doors,[])
        assert.equal(newRows[0].street,oldRows[0].street)
        assert.strictEqual(newRows[0].shops[0],oldRows[0].shops[0])
        assert.strictEqual(newRows[0].shops.at(-1),oldRows[0].shops.at(-1))
        const shop=newRows[0].shops[1],stock=oldRows[0].shops[1]
        assert.equal(shop.id,stock.id)
        assert.ok(shop.width>4&&shop.width<stock.width-.8)
        assert.ok(Math.abs(shop.x-shop.width/2-(stock.x-stock.width/2))<1e-6)
        assert.ok(shop.x+shop.width/2<17.0)
        assert.ok(fenniaCutsTerrain([66.35,6.258,-197.47]))
        assert.ok(!fenniaCutsTerrain([66.35,6.258,-194.98]))
        assert.ok(!fenniaCutsTerrain([66.35,9.12,-197.47]))
      }
      assert.ok(cut.buildings.filter(b=>b!==fresh).every(b=>tile.buildings.includes(b)))
      const hits=(values:ArrayLike<number>,height:number,w:number,near=0,far=5)=>{
        const ray=new Ray(new Vector3(...d.at(-4,w,height)),new Vector3(d.dir[0],0,d.dir[1])),results:number[]=[]
        for(let i=0;i<values.length;i+=9){
          const q=(j:number)=>new Vector3(tile.x+96+values[j]/100,values[j+1]/100,tile.z+96+values[j+2]/100)
          const p=ray.intersectTriangle(q(i),q(i+3),q(i+6),false,new Vector3())
          if(p){const distance=p.distanceTo(ray.origin)
            if(distance>near&&distance<far)results.push(distance)}
        }
        return results
      }
      assert.ok(hits(old.tri,d.door[1]+1.5,0).length>0,label)
      assert.deepEqual(hits(fresh.renderTri!,d.door[1]+1.5,0),[],label)
      if(label==='G'){
        for(const w of [-1.3,0,1.3]){
          assert.equal(hits(old.tri,3.95,w,21,23).length,1)
          assert.deepEqual(hits(fresh.renderTri!,3.95,w,21,23),[])
        }
        for(const [w,y] of [[-2.50,3.95],[2.50,3.95],[0,6.80]]){
          const adjacent=hits(old.tri,y,w,21,23)
          assert.ok(adjacent.length)
          const retained=hits(fresh.renderTri!,y,w,21,23)
          assert.equal(retained.length,adjacent.length)
          assert.ok(retained.every((v,i)=>Math.abs(v-adjacent[i])<1e-8))
        }
      }
      for(const [w,y] of [[-2,d.door[1]+1.5],[2,d.door[1]+1.5],[0,d.door[1]+5]]){
        const oldHits=hits(old.tri,y,w),newHits=hits(fresh.renderTri!,y,w)
        assert.ok(oldHits.length,label)
        assert.equal(newHits.length,oldHits.length,label)
        assert.ok(newHits.every((v,i)=>Math.abs(v-oldHits[i])<1e-9),label)
      }
      assert.ok(fenniaCutsTerrain(d.at(1.5,0,d.door[1]+.5)))
      assert.ok(!fenniaCutsTerrain(d.at(-1,0,d.door[1]+.5)))
      assert.ok(!fenniaCutsTerrain(d.at(1.5,2.3,d.door[1]+.5)))
      ground.tiles.set(d.tile,await port.fitTile!(tile))
      const to=d.at(.077,0,d.door[1]),start=port.streetStart!
      const cases:[Point,Point][]=[[start,to],[to,start]]
      for(const [from,dest] of cases){
        const [x,y,z]=from,p={x,y,z}
        const n=Math.ceil(Math.hypot(dest[0]-x,dest[2]-z)/.05)
        for(let i=1;i<=n;i++){const u=x+(dest[0]-x)*i/n,v=z+(dest[2]-z)*i/n
          assert.ok(ground.move(p,u-p.x,v-p.z),JSON.stringify({label,from,i,p,u,v}))
        }
        assert.ok(Math.abs(p.y-dest[1])<.128,label)
      }
    }
  }finally{ports[0].dispose()}
})

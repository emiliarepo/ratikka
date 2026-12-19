import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector2,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/core/spatial.js'
import {terrainKit} from '../web/view/terrain.js'
import {createLauttasaariStreet,lauttisBankDryAt,lauttisBankSkirtAt,lauttisBankHeadAir,lauttisLink as M,otavantieMain as B} from '../web/metro/west/lauttasaari-street.js'
import {lauttaBInclineArchive as revision,lauttaBNativeOrigin,lauttisMallNativeOrigin,
  lauttisUpperWest,lauttisUpperEast,localLauttaBIncline,localLauttisMallNative} from '../web/metro/west/lauttasaari-b-admission.js'
import {stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {crossedStreetPortal,StreetPortals} from '../web/metro/access/street-portal.js'

const station:Station={id:'1000118',fi:'Lauttasaari',sv:'Drumsö',entrances:[],platform:[
  [-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],[-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267],
]}
const common='?qa&lauttasaari-street',mall=common+'&lauttis-upper-qa',incline=common+'&lauttasaari-incline-b'

test('Native mall requires the exact private atlas and cannot replace the independent incline',()=>{
  assert(localLauttisMallNative(revision,'127.0.0.1',mall))
  assert(!localLauttisMallNative(revision,'127.0.0.1',mall.replace('qa&','')))
  assert(!localLauttisMallNative(undefined,'127.0.0.1',mall))
  assert(!localLauttisMallNative('e'.repeat(64),'127.0.0.1',mall))
  assert(!localLauttisMallNative(revision,'ratikka.emiliarepo.dev',mall))
  assert(!localLauttisMallNative(revision,'127.0.0.1',incline))
  assert(!localLauttisMallNative(revision,'127.0.0.1',mall+'&lauttasaari-incline-b'))
  assert(localLauttaBIncline(revision,'127.0.0.1',incline))
  assert(!localLauttaBIncline(revision,'127.0.0.1',mall+'&lauttasaari-incline-b'))
})

test('Only the physical mall leaves in the mounted shared B contact own original Stage depth',()=>{
  const {a,b}=createLauttasaariStreet('high',station,true,false,true)
  const scene=new Scene(),other=new Scene(),options=[a.portal,b.portal,...b.mallPortals]
  try{
    scene.add(a.portal.group,b.portal.group)
    assert(b.portal.seaCut?.().includes('vSurface'))
    assert(!b.portal.seaCut?.().includes('worldPos'))
    for(const id of [lauttisUpperWest,lauttisUpperEast]){
      assert(lauttisMallNativeOrigin(scene,options,id,true))
      assert(!lauttisMallNativeOrigin(scene,options,id,false))
      assert(!lauttisMallNativeOrigin(other,options,id,true))
      assert(!lauttisMallNativeOrigin(scene,options.slice(0,-1),id,true))
      const clone=b.mallPortals.map(d=>({...d,group:new Group()}))
      for(const d of clone)scene.add(d.group)
      assert(!lauttisMallNativeOrigin(scene,[a.portal,b.portal,...clone],id,true))
      assert(!lauttisMallNativeOrigin(scene,[a.portal,b.portal,...b.mallPortals.map(d=>({...d,contact:{...d.contact}}))],id,true))
      assert(!lauttaBNativeOrigin(scene,options.find(d=>d.entrance===id),true))
    }
    assert(!lauttisMallNativeOrigin(scene,options,a.portal.entrance,true))
    assert(!lauttisMallNativeOrigin(scene,options,b.portal.entrance,true))
  }finally{a.portal.dispose();b.portal.dispose()}
})

test('Water is cut across the real B bank at sea level, never the outer paving or the upper/lower room',()=>{
  let witnesses=0
  for(let s=1.61;s<B.run-6.6;s+=.07){
    const [x,y,z]=B.xyz(s,0)
    assert(lauttisBankDryAt(x,y+.13,z))
    assert(!lauttisBankDryAt(x,y-.07,z))
    assert(!lauttisBankDryAt(x,y+6.11,z))
    for(const v of [B.walls[0]-.08,B.walls[1]+.08]){
      const [x,y,z]=B.xyz(s,v)
      assert(!lauttisBankDryAt(x,y+.13,z))
    }
    if(lauttisBankDryAt(x,.2,z))witnesses++
  }
  assert(witnesses>120)
  for(const [x,y,z] of [B.xyz(-.9,0),B.xyz(B.run+2,0),M.xyz(M.run/2,0)])assert(!lauttisBankDryAt(x,y+.13,z))
})

// Shared long bank is exercised once each way; both true mall leaves take
// independent supported legs between the public apron and common B hall.
for(const [quality,hz] of [['light',15],['high',60]] as const)test(`Mall sills and one native B bank join the existing island at ${quality}/${hz}`,()=>{
  const {a,b}=createLauttasaariStreet(quality,station,true,false,true),f=stationFrame(station)
  try{
    const bank=(m:typeof B,up:boolean)=>{
      const lead=up?m.lanesC[0]:m.lanesC.at(-1)!
      return (up?[-1.2,2,m.run*.5,m.run-.92,m.run+1.23]:[m.run+1.23,m.run-.92,m.run*.5,2,-1.2]).map(s=>m.xyz(s,lead))
    }
    const complete=(points:Point[])=>{
      const [x,y,z]=points[0],p={x,y,z,bearing:0,pitch:.16},walker=new StationWalkSurface(b.portal.contact,{x:0,z:0});let ticks=0
      for(const q of points.slice(1)){
        let arrived=false
        for(let i=0;i<20*hz;i++){
          const dx=q[0]-p.x,dz=q[2]-p.z,d=Math.hypot(dx,dz)
          if(d<.15){assert(Math.abs(q[1]-p.y)<.22,JSON.stringify({p,q}));arrived=true;break}
          p.bearing=Math.atan2(dx,-dz)
          b.portal.update(++ticks/hz)
          const {x,y,z,bearing}=p
          walker.step(p,{forward:Math.min(1,Math.max(.38,d/.45))},1/hz)
          assert(Math.hypot(p.x-x,p.z-z)<.204&&Math.abs(p.y-y)<.146,JSON.stringify({p,q,before:[x,y,z]}))
          assert.equal(p.bearing,bearing);assert.equal(p.pitch,.16)
        }
        assert(arrived,JSON.stringify({p,q}))
      }
      assert(ticks>24)
    }
    const common:Point[]=[[-3625.89,4.69,1101.397],[-3633.811,4.69,1102.731],[-3638.029,4.69,1108.060],[-3643.848,4.69,1110.701]]
    for(const [index,door] of b.mallPortals.entries()){
      const {point:[x,y,z],outward:o}=door.threshold,at=(m:number):Point=>[x+m*Math.sin(o),y,z-m*Math.cos(o)]
      assert(crossedStreetPortal(door.threshold,at(.25),at(-.25),true))
      assert(crossedStreetPortal(door.threshold,at(-.25),at(.25),false))
      assert(!crossedStreetPortal(door.threshold,[...at(.25).slice(0,1),y+1,at(.25)[2]] as Point,at(-.25),true))
      const branch:Point[]=index?[[-3590.262,y,1092.837],[-3608.617,y,1096.916]]:[[-3628.873,y,1093.258]]
      const indoor:Point[]=[at(-.62),...branch,[-3611.622,y,1097.256],[-3612.219,y,1099.137]]
      complete([at(.86),...indoor,...bank(M,false),...common,...common.slice(0,-1).reverse(),...bank(M,true),...indoor.slice().reverse(),at(.86)])
    }
    const bends:Point[]=[common.at(-1)!,[-3644.21,4.69,1112.12],[-3644.04,4.69,1116.15],[-3643.09,4.69,1121.15]]
    const low:Point[]=[[-3695.884,-25,1146.106],B.xyz(-10.3,0),f.world([f.length-.96,0,0]),f.world([f.length-1.6,0,0])]
    complete([...bends,B.xyz(B.run+4.9,B.lanesC[2]),...bank(B,false),...low,...low.slice(0,-1).reverse(),...bank(B,true),...bends.slice().reverse()])
  }finally{a.portal.dispose();b.portal.dispose()}
})

// This is the view where the physical West round-trip exposed sky and a
// curtain of raised city terrain, not a fabricated camera near a trim piece.
test('Photo-backed B roof closes the upper-shaft exposure without sealing axial circulation',()=>{
  const cases=[false,true].map(native=>createLauttasaariStreet('high',station,true,false,native))
  const eye=new Vector3(-3640.8853441785363,4.577706111469411+1.657,1129.054981479342)
  const open=[]
  try{
    for(const {b} of cases){
      b.portal.group.updateMatrixWorld(true)
      const ray=new Raycaster(eye,new Vector3(),.025,12)
      const direction=(long:number,height:number,across:number)=>ray.ray.direction.set(
        B.u[0]*long+B.n[0]*across,height,B.u[1]*long+B.n[1]*across).normalize()
      function hits(){return ray.intersectObject(b.portal.group,true).filter(h=>
        !Array.isArray((h.object as import('three').Mesh).material)&&
        !(h.object as import('three').Mesh<never,import('three').Material>).material.transparent)}
      let leaks=0,checked=0
      for(const f of [-.65,-.4,-.15,0,.15])for(const up of [.18,.34,.55,.85,1.2])for(const s of [-.7,-.34,0,.34,.7]){
        if(Math.abs(f)+Math.abs(s)<.03)continue
        direction(f,up,s);checked++
        if(!hits().length)leaks++
      }
      assert.equal(checked,120);open.push(leaks)
      direction(-1,-.445,0)
      assert(!hits().some(h=>h.distance<4),'do not insert a transverse wall along the down lane')
    }
    assert(open[0]>=90,open.toString());assert.equal(open[1],0)
    const [before,after]=cases.map(c=>c.b.portal)
    assert.deepEqual(after.threshold,before.threshold)
    assert.deepEqual(after.streetStart,before.streetStart)
    assert.equal(after.terrainCut().split('{\n    vec3 bSkirtN')[0],before.terrainCut(),'no wider terrain aperture for roof lining')
    for(const s of [B.run-1.2,B.run-3.7,B.run-6.9])for(const c of B.lanesC){
      const p=B.xyz(s,c)
      assert.equal(after.contact.floor(p,p[0],p[2]),before.contact.floor(p,p[0],p[2]))
      assert(!after.contact.obstructed(p,B.xyz(s-.1,c)))
    }
  }finally{for(const {a,b} of cases){a.portal.dispose();b.portal.dispose()}}
})

test('B skirt shader only augments the two existing aperture tiles and leaves all other modes byte-identical',()=>{
  const original=createLauttasaariStreet('high',station,true),native=createLauttasaariStreet('high',station,true,false,true)
  const studio=[['high',false,false],['high',false,true],['light',true,false]] as const
  try{
    for(const x of [-4032,-3840,-3648,-3456])for(const z of [768,960,1152]){
      const prev=original.b.portal.terrainCut(x,z,192),next=native.b.portal.terrainCut(x,z,192)
      const enabled=z===960&&(x===-3840||x===-3648)
      assert.equal(next.includes('bSkirtN'),enabled)
      if(enabled){
        assert.ok(prev,'this does not force a new tile level of detail')
        assert.ok(next.startsWith(prev))
        assert.match(next,/bSkirtN=cross\(dFdx\(worldPos\),dFdy\(worldPos\)\)/)
        assert.match(next,/abs\(worldPos\.x-\(-3648\.00000000\)\)<0\.00800000/)
      }else assert.equal(next,prev)
      assert.equal(native.a.portal.terrainCut(x,z,192),original.a.portal.terrainCut(x,z,192))
    }
    for(const [q,m,incline] of studio){
      const variant=createLauttasaariStreet(q,station,m,incline)
      try{assert.ok(!variant.b.portal.terrainCut().includes('bSkirtN'))}
      finally{variant.a.portal.dispose();variant.b.portal.dispose()}
    }
  }finally{for(const version of [original,native]){version.a.portal.dispose();version.b.portal.dispose()}}
})

const exactArchive=process.env.LAUTTA_LIFT_CITY
test('actual High stage view rays identify the old tiled curtain, which is removed without dropping its original paving',{skip:!exactArchive},()=>{
  const bytes=(name:string)=>readFileSync(join(exactArchive!,name))
  const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const release=bytes('../release.json')
  assert.equal(digest(release),revision)
  const manifest=JSON.parse(release.toString())
  const raw=(name:string)=>{
    const value=bytes(name)
    assert.equal(digest(value),manifest[name],name)
    return JSON.parse((name.endsWith('.rc')?gunzipSync(value):value).toString())
  }
  const {a,b}=createLauttasaariStreet('high',station,true,false,true)
  const old=createLauttasaariStreet('high',station,true)
  const terrain=terrainKit(raw('city.json'),raw('horizon.rc'),{u:{}} as Parameters<typeof terrainKit>[2],b.portal.terrainCut)
  const meshes=['-19_5','-20_5','-19_6','-20_6'].map(k=>terrain.create(hydrate(raw('tiles/'+k+'.rc')),0,false))
  const camera=new PerspectiveCamera(66,1280/820,.065,8000),ray=new Raycaster()
  // Frozen from the failing matched Metal capture. Local vertex coordinates
  // and pixel centres identify the artifact without relying on wall colors.
  camera.position.fromArray([-3640.8853441785363,6.234706111469411,1129.054981479342])
  camera.quaternion.fromArray([-.013542782525395135,.8253069224757769,.01981117003013624,.5641742588040232])
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
  b.portal.group.updateMatrixWorld(true)
  const prior=new Function('worldPos',old.b.portal.terrainCut().replaceAll('bool ','let ').replaceAll('discard;','return true;')+'\nreturn false;')
  function removed(h:ReturnType<Raycaster['intersectObjects']>[number]){
    const p=h.point,n=h.face!.normal
    return lauttisBankSkirtAt(p.x,p.y,p.z,[n.x,n.y,n.z])
  }
  try{
    let views=0
    for(const [x,y] of [[900,370],[1020,350],[1070,530],[900,620],[725,550],[700,675],[1070,620],
      [770,415],[1130,355],[800,420],[800,570],[850,557],[945,620],[845,490],[925,500]]){
      ray.setFromCamera(new Vector2(x/640-1,1-y/410),camera);ray.far=45
      const hits=ray.intersectObjects(meshes,true).filter(h=>!prior(h.point))
      const shell=ray.intersectObjects(b.portal.group.children,true).find(h=>h.distance>.1)
      const first=hits[0]
      assert.equal(first.object.name,'maa -20_5')
      assert.equal(first.point.x,-3648)
      assert.ok(first.face!.normal.distanceTo(new Vector3(1,0,0))<1e-8)
      assert.ok(!shell||first.distance<shell.distance)
      assert.ok(removed(first))
      assert.ok(!hits.slice(1).some(h=>removed(h)&&h.point.x!==-3648))
      views++
    }
    assert.equal(views,15)
    // A genuine terrain surface, not an edge skirt, was still visible
    // in the captured lining+skirt-control image. Check its actual faces.
    for(const [x,y] of [[645,525],[700,480],[760,421],[760,487],[595,543],[630,545],[560,568],[855,282],[720,489],[802,479]]){
      ray.setFromCamera(new Vector2(x/640-1,1-y/410),camera)
      const first=ray.intersectObjects(meshes,true).find(h=>!prior(h.point)&&!removed(h))
      assert.ok(first&&first.face!.normal.y>.4,JSON.stringify([x,y]))
      assert.ok(lauttisBankHeadAir(first.point.x,first.point.y,first.point.z),JSON.stringify([x,y,first.point.toArray()]))
    }
    const p:[number,number,number]=[-3648,4.95,1129.15]
    assert.ok(lauttisBankSkirtAt(...p,[1,0,0]))
    assert.ok(lauttisBankSkirtAt(...p,[-1,0,0]))
    // Ground still owns the exact same world point for a horizontal face;
    // the volume does not subtract any slab, adjoining verge or other wall.
    assert.ok(!lauttisBankSkirtAt(...p,[0,1,0]))
    assert.ok(!lauttisBankSkirtAt(...p,[.26,.965,0]))
    assert.ok(!lauttisBankSkirtAt(...p,[0,0,1]))
    for(const [dx,dy,dz] of [[-.009,0,0],[.009,0,0],[0,-5,0],[0,4,0],[0,0,-4],[0,0,6],[192,0,0],[-192,0,0]])
      assert.ok(!lauttisBankSkirtAt(p[0]+dx,p[1]+dy,p[2]+dz,[1,0,0]),JSON.stringify([dx,dy,dz]))
  }finally{
    meshes.forEach(mesh=>mesh.userData.dispose(false))
    for(const d of [a,b,old.a,old.b])d.portal.dispose()
  }
})

test('station-owned head air rejects only the small intruding paving inside the shaft, away from existing public routes',{skip:!exactArchive},async()=>{
  const bytes=(name:string)=>readFileSync(join(exactArchive!,name))
  const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const release=bytes('../release.json')
  assert.equal(digest(release),revision)
  const manifest=JSON.parse(release.toString())
  const raw=(name:string)=>{
    const value=bytes(name)
    assert.equal(digest(value),manifest[name],name)
    return JSON.parse((name.endsWith('.rc')?gunzipSync(value):value).toString())
  }
  const old=new Ground(raw('city.json'),raw('paths.rc')),native=new Ground(old.meta,raw('paths.rc'))
  const {a,b}=createLauttasaariStreet('high',station,true,false,true)
  const doors=[a.portal,b.portal,...b.mallPortals]
  native.passageSurface=new StreetPortals(doors,new Set([station.id]),new Set(['12-0']))
  let changed=0,unchanged=0
  const footprint:[number,number][]=[]
  try{
    assert.equal(b.portal.streetSurface?.(-3646.9,1131,4.7),undefined,'does not invent missing footings')
    for(const key of ['-20_5','-19_5']){
      const t=hydrate(raw('tiles/'+key+'.rc'))
      old.tiles.set(key,t)
      const fitted=await b.portal.fitTile!(t)
      native.tiles.set(key,fitted)
      assert.equal(fitted.h,t.h);assert.equal(fitted.blocked,t.blocked)
      assert.equal(fitted.ground,t.ground);assert.equal(fitted.walls,t.walls)
    }
    for(let x=-3657;x<=-3644;x+=.1)for(let z=1125;z<=1137;z+=.1){
      const past=old.surface(x,z),now=native.surface(x,z)
      if(lauttisBankHeadAir(x,past.y,z)){
        assert.equal(past.kind,'pavement');assert.equal(past.blocked,false)
        assert.equal(now.kind,'metro-structure');assert.equal(now.blocked,true)
        assert.equal(now.y,past.y)
        footprint.push([x,z])
        changed++
      }else{
        assert.deepEqual(now,past)
        unchanged++
      }
    }
    assert.ok(changed>=1850&&changed<=2080,changed.toString())
    assert.ok(unchanged>13000,unchanged.toString())
    for(const door of doors.filter(d=>d.streetStart && d!==a.portal)){
      const [x,y,z]=door.streetStart!
      assert.deepEqual(native.surface(x,z,y),old.surface(x,z,y),door.entrance)
    }
    const dist=(points:readonly (readonly [number,number])[])=>{
      let nearest=Infinity
      for(let i=1;i<points.length;i++){
        const [x,z]=points[i-1],[a,b]=points[i]
        if(Math.min(x,a)>-3635||Math.max(x,a)<-3665||Math.min(z,b)>1150||Math.max(z,b)<1110)continue
        const u=a-x,v=b-z,len=u*u+v*v
        if(!len)continue
        for(const [xx,zz] of footprint){
          const t=Math.max(0,Math.min(1,((xx-x)*u+(zz-z)*v)/len))
          nearest=Math.min(nearest,Math.hypot(x+u*t-xx,z+v*t-zz))
        }
      }
      return nearest
    }
    const walkers=raw('walkers.rc') as {loops:{points:[number,number,number][] }[]}
    const pedestrian=Math.min(...walkers.loops.map(({points})=>dist([...points,points[0]].map(p=>[p[0],p[1]]))))
    assert.ok(pedestrian>2.1&&pedestrian<2.5,pedestrian.toString())
    type Road={p:Point[];next:[number,Point[]][]}
    const traffic=raw('traffic.rc') as {modes:Record<string,Road[]>}
    const roads=Math.min(...Object.values(traffic.modes).flatMap(edges=>edges.flatMap(edge=>
      [edge.p,...edge.next.map(([,p])=>p)].map(points=>dist(points.map(p=>[p[0],p[2]]))))))
    assert.ok(roads>5&&roads<6,roads.toString())
  }finally{a.portal.dispose();b.portal.dispose()}
})

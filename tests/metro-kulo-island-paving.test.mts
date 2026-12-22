import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {DataTexture,Mesh,MeshLambertMaterial,PerspectiveCamera,Raycaster,Scene,ShaderLib,Vector2,Vector3} from 'three'
import {Ground,hydrate,localSurface,SIZE,type Tile} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {decodeEastAsset} from '../web/stations/metro/admission/contract.js'
import type {MetroData} from '../web/travel/metro/data.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {createKulosaari} from '../web/stations/metro/kulosaari/index.js'
import {gradePrototype} from '../web/stations/metro/kulosaari/native-underpass.js'
import {kulosaariPavedIslandTerrain} from '../web/stations/metro/kulosaari/island-ground-render.js'

const archive=process.env.RATIKKA_SIGNED_MANUAL_PACKAGE
const photo=process.env.RATIKKA_KULO_ORDINARY_RECEIPT
const digest=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
const key=(x:number,z:number)=>Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE)
const exactCity='356d5e49fa84de68f5a0ff554a68eb4b807ce291ac13b0fd84f0ec7fb9dd5483'
type TileRow={tile:Tile;mesh:Mesh}
function stationModel(station:Parameters<typeof stationFrame>[0]){
  // Instantiate the browser's actual textured platform batch without a
  // renderer: the stub supplies only unused CPU canvas resource methods.
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const noop=()=>{}
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>Reflect.get(o,k)??noop})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  try{return createKulosaari(station,'high',true)}
  finally{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

test('only the original Kulosaari paved island owns its shallow competing near grass', {skip:!archive||!photo},async t=>{
  const raw=(n:string)=>Uint8Array.from(readFileSync(join(archive!,'delivery/city',n)))
  const asset=async(n:string)=>decodeEastAsset(raw(n).buffer)
  const m=JSON.parse(readFileSync(join(archive!,'delivery/local-only.json'),'utf8'))
  assert.equal(m.revision,exactCity)
  assert.equal(m.publishCommit,'12f9bab1d34d100ac82e33f64073703e414f82db')
  assert.equal(m.publicationApproved,false)
  assert.equal(digest(raw('tiles/18_-12.rc')),'1da89a8f51fa6b431b6a758c9ef4ba15a68ae29af9c618bdbaae9e0a0d33dce7')
  const receipt=JSON.parse(readFileSync(join(photo!,'west-ordinary-scoped-receipt.json'),'utf8'))
  assert.equal(receipt.stamp['ratikka-city'],exactCity)
  assert.equal(receipt.stamp['ratikka-app'],m.publishCommit)
  assert.equal(receipt.ordinaryNoQuery,true)
  assert.equal(digest(readFileSync(join(photo!,'cases/02-native-westbound-bed-and-apron.png'))),
    '1e5a0247e3bb90c6defc42d2047607beb49a1434d1b5b77b69ec89a5b3d7e5d6')
  const stock=await asset('metro.rc') as MetroData,data=gradePrototype(stock)
  const station=data.stations.find(s=>s.id==='1000108')!,frame=stationFrame(station)
  const clip=kulosaariPavedIslandTerrain(station)!
  assert.ok(clip)
  assert.equal(kulosaariPavedIslandTerrain(stock.stations.find(s=>s.id===station.id)!),undefined)
  assert.equal(kulosaariPavedIslandTerrain({...station,id:'1000109'}),undefined)
  assert.equal(kulosaariPavedIslandTerrain({...station,platform:[station.platform[0],station.platform[2],station.platform[1],station.platform[3]]}),undefined)
  const model=stationModel(station),scene=new Scene(),island=model.group.children[1] as Mesh
  scene.add(model.group)
  scene.updateMatrixWorld(true)
  assert.ok(island instanceof Mesh)
  const dry=(m:Mesh)=>digest(new Uint8Array(m.geometry.attributes.position.array.buffer))
  const artBefore=dry(island)
  assert.equal(island.geometry.attributes.position.count,8)
  const city=await asset('city.json') as Parameters<typeof terrainKit>[0]
  const horizon=await asset('horizon.rc') as Parameters<typeof terrainKit>[1]
  const paths=await asset('paths.rc')
  const ground=new Ground(city,paths,section)
  const terrain=terrainKit(city,horizon,{u:{}},undefined,'',clip.fragment)
  const original=terrainKit(city,horizon,{u:{}})
  const actualTiles=new Map<string,Tile>()
  for(const k of ['17_-11','17_-12','18_-11','18_-12']) {
    const tile=hydrate(await asset('tiles/'+k+'.rc'))
    actualTiles.set(k,tile)
    ground.tiles.set(k,tile)
  }
  const meshFor=(tile:Tile,level:0|1|2)=>terrain.create(tile,level) as unknown as Mesh
  const sample=(a:Vector3)=>localSurface(actualTiles.get(key(a.x,a.z))!,a.x,a.z)
  const groundAt=(a:Vector3)=>ground.surface(a.x,a.z)
  const compile=(mat:MeshLambertMaterial)=>{
    const s={...ShaderLib.lambert,uniforms:{}} as Parameters<MeshLambertMaterial['onBeforeCompile']>[0]
    mat.onBeforeCompile(s,null!)
    return s
  }
  const p=receipt.actualDeck.pose
  assert.equal(p.y,station.platform[0][1])
  const optics=alignment(data.directions[1],data.stations).pose(5020)
  const dir=Math.atan2(optics.x-p.x,-(optics.z-p.z))
  // The recorded driver stops with measured |yaw error| <= .055; its
  // ordinary mouse drag was +133 px, scale 1.55 / viewport height 780.
  const down=p.pitch-133*1.55/780
  const eye=new Vector3(p.x,p.y+1.66,p.z)
  const cast=new Raycaster()
  const shot=new PerspectiveCamera(66,1280/780,.08,1000)
  const uniformTrip=[]
  const marks:number[][]=[]
  for(const level of [0,1,2] as const){
    const rows:TileRow[]=[...actualTiles.values()].map(tile=>({tile,mesh:meshFor(tile,level)}))
    const hashes=rows.map(r=>dry(r.mesh))
    for(const r of rows){
      const before=original.create(r.tile,level)
      assert.ok(before instanceof Mesh)
      assert.equal(dry(r.mesh),dry(before))
      const mat=r.mesh.material as MeshLambertMaterial
      const s=compile(mat),old=compile(before.material)
      assert.equal((s.uniforms.rcLand.value as DataTexture).image.data,r.tile.ground)
      const patched=clip.fragment(r.tile.x,r.tile.z,SIZE)
      assert.equal(patched!=='',r.tile.key==='18_-12')
      assert.equal(clip.fragment(r.tile.x,r.tile.z,SIZE+1),'')
      assert.equal(old.fragmentShader.includes('ivec2 kp'),false)
      assert.equal(s.fragmentShader.includes('ivec2 kp'),!!patched)
      assert.equal(patched?s.fragmentShader.replace(patched,''):s.fragmentShader, old.fragmentShader)
      assert.equal(s.vertexShader,old.vertexShader)
      before.userData.dispose()
    }
    const lookup=new Map(rows.map(r=>[r.tile.key,r.mesh.geometry.attributes.position]))
    // Walk only true mesh grid cells pierced by this ray. Use the exact
    // rendered faces/diagonal, not a separate height interpolation or bound.
    const A=new Vector3(),B=new Vector3(),C=new Vector3(),D=new Vector3(),ta=new Vector3(),tb=new Vector3()
    const groundRay=()=>{
      const ray=cast.ray,fwd=ray.direction,o=ray.origin,step=2**level,width=1+SIZE/step
      for(let enter=.08;enter<235;){
        const x=Math.floor((o.x+fwd.x*(enter+.00001))/step)*step
        const z=Math.floor((o.z+fwd.z*(enter+.00001))/step)*step
        const nextX=fwd.x===0?Infinity:(x+(fwd.x>0?step:0)-o.x)/fwd.x
        const nextZ=fwd.z===0?Infinity:(z+(fwd.z>0?step:0)-o.z)/fwd.z
        const exit=Math.max(enter+.00002,Math.min(nextX,nextZ))
        const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE),pos=lookup.get(i+'_'+k)
        if(pos){
          const n=(x-i*SIZE)/step+(z-k*SIZE)/step*width
          A.fromBufferAttribute(pos,n);B.fromBufferAttribute(pos,n+1)
          C.fromBufferAttribute(pos,n+width);D.fromBufferAttribute(pos,n+width+1)
          const left=ray.intersectTriangle(A,C,B,true,ta),right=ray.intersectTriangle(B,C,D,true,tb)
          const hit=!left?right:!right||left.distanceToSquared(o)<right.distanceToSquared(o)?left:right
          if(hit&&hit.distanceTo(o)>=enter-.00003&&hit.distanceTo(o)<=exit+.00003)
            return {point:hit,distance:hit.distanceTo(o)}
        }
        enter=exit
      }
    }
    let green=0,controls=0,eyeRays=0,eyeStrip=0,outsideHits=0
    const near=rows.find(t=>t.tile.key==='18_-12')!
    for(let u=.073;u<frame.length;u+=.154)for(let v=-4.95;v<4.95;v+=.129){
      const w=frame.world([u,0,v]),pos=new Vector3(...w)
      const row=rows.find(r=>r.tile.key===key(pos.x,pos.z))
      if(!row)continue
      // CPU triangle elevation follows the exact diagonal and LOD emitted
      // by ground/terrain; only contender area needs an actual upward eye ray.
      const step=2**level,tx=(pos.x-row.tile.x)/step,tz=(pos.z-row.tile.z)/step
      const ix=Math.floor(tx),iz=Math.floor(tz),k=(ix+193*iz)*step
      const a=tx-ix,b=tz-iz,H=row.tile.h
      const A=H[k],B=H[k+step],C=H[k+step*193],D=H[k+step*194]
      const y=(a+b<=1?A+(B-A)*a+(C-A)*b:D+(C-D)*(1-a)+(B-D)*(1-b))*.01
      const local=sample(pos),groundBefore=groundAt(pos)
      const within=Math.abs(v)<frame.half(u)-.037
      const competes=within&&y>=w[1]-.003&&y<=w[1]+.137
      const hidden=clip.hidden([w[0],y,w[2]],local.id)
      if(competes){
        assert.equal(local.id,0)
        assert.equal(hidden,true)
        assert.equal(row,near)
        ++green
      }
      if(!within&&Math.abs(v)>frame.half(u)+.06||local.id!==0||y<w[1]-.005){
        assert.equal(hidden,false)
        ++controls
      }
      if(Math.abs(v)>frame.half(u)+.09){
        for(const h of [w[1],w[1]+.051,w[1]+.12])assert.equal(clip.hidden([w[0],h,w[2]],0),false)
      }
      assert.deepEqual(groundAt(pos),groundBefore)
    }
    for(const delta of [-.051,0,.051]){
      shot.position.copy(eye)
      shot.rotation.set(down,-(dir+delta),0,'YXZ')
      shot.updateProjectionMatrix();shot.updateMatrixWorld()
      for(let y=416;y<=610;y+=11)for(let x=0;x<312;x+=13){
        cast.setFromCamera(new Vector2((x+.5)/640-1,1-(y+.5)/390),shot)
        const floor=cast.intersectObject(island,false)[0]
        const visible=groundRay()
        if(!floor||!visible)continue
        const h=visible.point,land=sample(h).id
        if(visible.distance+1e-5<floor.distance&&clip.hidden(h.toArray(),land)){
          assert.ok(h.y-floor.point.y>0&&h.y-floor.point.y<.141)
          assert.ok(Math.abs(floor.point.y-13.255)<.00001)
          eyeRays++
          if(delta===0){eyeStrip++;if(level===0)marks.push([x,y])}
        }
      }
      // Look past both sides through the glass, where the real outdoor
      // lawn is visible and must continue to win over all station art.
      for(let y=230;y<455;y+=16)for(let x=0;x<1280;x+=40){
        cast.setFromCamera(new Vector2((x+.5)/640-1,1-(y+.5)/390),shot)
        const hit=groundRay()
        if(!hit||cast.intersectObject(island,false).length)continue
        const v=hit.point,pixel=sample(v)
        if(pixel.id===0){assert.equal(clip.hidden(v.toArray(),pixel.id),false);outsideHits++}
      }
    }
    assert.deepEqual(rows.map(r=>dry(r.mesh)),hashes)
    assert.equal(dry(island),artBefore)
    assert.equal(green>0,level<2)
    if(level===0){assert.ok(eyeStrip>10,JSON.stringify(marks));assert.ok(outsideHits>20)}
    uniformTrip.push({level,green,controls,eyeRays,eyeStrip,outsideHits})
    for(const r of rows)(r.mesh.userData.dispose as ()=>void)()
  }
  // rail protection is independent: the same xz near live track and sill
  // remains untouched both ways. We never alter the 12.155m alignment.
  const protectedRails=[]
  for(const [i,start,end] of [[0,16370,16470],[1,4954,5045]] as const){
    const rail=alignment(data.directions[i],data.stations)
    for(let s=start;s<=end;s+=.11){
      const a=rail.pose(s),b=rail.pose(s+.01),dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
      for(const d of [-1.27,-.78,0,.78,1.27]){
        const x=a.x-dz*d/n,z=a.z+dx*d/n
        for(const y of [a.y-.10,a.y+.54,13.255])
          assert.equal(clip.hidden([x,y,z],0),false)
        protectedRails.push([x,z])
      }
    }
  }
  assert.equal(clip.hidden(frame.world([60,.16,0]),0),false)
  assert.equal(clip.hidden(frame.world([60,-.05,0]),0),false)
  assert.equal(clip.hidden(frame.world([60,.04,0]),1),false)
  model.dispose()
  t.diagnostic(JSON.stringify({actualPose:[eye.x,eye.y,eye.z,dir,down],uniformTrip,photoMatchingPixels:marks.length,
    photoExtent:[Math.min(...marks.map(m=>m[0])),Math.max(...marks.map(m=>m[0])),Math.min(...marks.map(m=>m[1])),Math.max(...marks.map(m=>m[1]))],
    railChecks:protectedRails.length*3,nativePlatform:artBefore}))
})

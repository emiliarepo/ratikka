import assert from 'node:assert/strict'
import {createHash,webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Group,Raycaster,Scene,Vector3,Mesh,MeshLambertMaterial,ShaderLib,PerspectiveCamera,DataTexture} from 'three'
import {terrainKit} from '../web/view/terrain.js'
import {fitKulosaariShell} from '../web/metro/kulosaari/native-a.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {westKulosaariBallastFragment,westBallastBand,westBallastWidth} from '../web/metro/kulosaari/west-ballast-fragment.js'
import {createM300} from '../web/metro/m300/index.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {createMetrosilta,originalWestKulosaariCut} from '../web/metrosilta/index.js'
import {section} from '../web/bridges/index.js'
import {Ground,hydrate,localSurface,type Tile,SIZE} from '../web/core/spatial.js'

const archive=process.env.RATIKKA_SIGNED_MANUAL_PACKAGE
const sha=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
const key=(x:number,z:number)=>Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE)

test('westbound ballast render-only shear is supported by actual rail and original terrain, excluding pavement and exterior',
  {skip:!archive},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const m=JSON.parse(readFileSync(join(archive!,'delivery/local-only.json'),'utf-8'))
    assert.ok([
      ['d91720630f03cd159ab4585d88644915d3318ef5','9d188efcf0ef4097342d533c2d59263f91b7885709953095b64fa2943f7fbba6'],
      ['596c035d7b31fb38dc3aa8a14681b6f1bcc21580','2f7b9ad211f40a90f2b46ce9d9a4a29684bca916cfa046b0e1348bc8cc4f9d4a'],
    ].some(([app,city])=>m.publishCommit===app&&m.revision===city))
    assert.equal(m.publicationApproved,false)
    const raw=(n:string)=>Uint8Array.from(readFileSync(join(archive!,n))).buffer
    const load=async(n:string)=>raw('delivery/'+(n==='release.json'?n:'city/'+n))
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const files=await releasedMetroFiles(m.revision,m.appSource,load)
    assert.ok(files)
    const home={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const proof=await openLocalCorridorBase(files,original,home)
    const data=await activateReleasedEast(proof.original),grade=gradePrototype(data)
    data.directions=grade.directions;data.stations=grade.stations
    const get=async(n:string)=>decodeEastAsset(await proof.original.checked(n))
    const paths=await get('paths.rc') as {metrosilta:unknown}
    const scene=new Scene(),root=new Group(),offstage=new Scene()
    scene.add(root)
    const metrosilta=createMetrosilta(root,paths.metrosilta,true,data.directions,true)
    assert.ok(metrosilta)
    const args={data,approaches:paths.metrosilta,scene,root,metrosilta}
    const clip=await westKulosaariBallastFragment(proof,args)
    assert.ok(clip)
    assert.equal(clip.renderQualified,false)
    assert.equal(clip.publicationApproved,false)
    assert.equal(await westKulosaariBallastFragment({...proof},args),undefined)
    assert.equal(await westKulosaariBallastFragment(proof,{...args,scene:offstage}),undefined)
    const stale=await openLocalCorridorBase({...files,appSource:'b'.repeat(64)},original,home)
    assert.equal(await westKulosaariBallastFragment(stale,args),undefined)
    const packed=new Ground(await get('city.json'),paths,section)
    const tileKeys=['18_-12','17_-12','17_-11'] as const
    const hl=new Map<string,Tile>()
    for(const k of tileKeys){
      const tile=hydrate(await get('tiles/'+k+'.rc'))
      assert.equal(k,tile.key)
      hl.set(k,tile);packed.tiles.set(k,tile)
    }
    const baseline=new Map([...hl].map(([sign,tile])=>[sign,{
      h:Buffer.from(tile.h.buffer).toString('base64'),ground:sha(tile.ground),blocked:sha(tile.blocked),
    }]))
    const actual=originalWestKulosaariCut(metrosilta,data.directions,paths.metrosilta,scene,root,1,4988)
    assert.ok(actual)
    scene.updateMatrixWorld(true)
    const geometryHash=()=>{
      const hash=createHash('sha256')
      for(const m of actual){
        assert.ok(m instanceof Mesh)
        hash.update(new Uint8Array(m.geometry.attributes.position.array.buffer))
        hash.update(JSON.stringify([m.parent?.uuid,m.matrixWorld.toArray()]))
      }
      return hash.digest('hex')
    }
    const beforeMesh=geometryHash()
    const shaders=new Map([...hl].map(([k,tile])=>[k,clip.shader(tile.x,tile.z,SIZE)]))
    assert.ok([...shaders.values()].every(shader=>shader.includes('discard')&&shader.includes('texelFetch(rcLand')&&
      shader.includes('for(int wz=-1;wz<=1;wz++)')&&shader.includes('wi!=0.&&wi!=15.')&&
      shader.includes('wb>(-0.1370000)')&&shader.includes('wb<0.5400000')))
    for(const {x,z} of hl.values()){
      assert.equal(clip.shader(x,z,193),'')
      assert.equal(clip.shader(x+.1,z,192),'')
    }
    for(const [x,z] of [[3264,-1920],[3456,-2112],[3648,-2304],[2688,-1920]])
      assert.equal(clip.shader(x,z,192),'')
    const cab=metroEastCabPractice(data),west=cab.routes[1],east=cab.routes[0]
    const caster=new Raycaster(),up=new Vector3(),down=new Vector3(0,-1,0)
    let pavement=0,buffer=0,hardApplied=0,around=0,under=0,meshControls=0
    const edgeHold:{s:number;lateral:number;tile:string;h:number;id:number}[]=[]
    const stats={approach:{before:0,after:0,reclaimed:0,loose:0,protected:0,apron:0},
      departure:{before:0,after:0,reclaimed:0,loose:0,protected:0,apron:0}}
    for(let s=4895.183;s<5042;s+=.25){
      const p=west.pose(s)
      for(const lateral of [-1.27,-1.16,-.79,-.762,-.735,-.40,0,.40,.735,.762,.79,1.16,1.27]){
        const x=p.x-p.tz*lateral,z=p.z+p.tx*lateral,t=hl.get(key(x,z))
        if(!t)continue
        const sample=localSurface(t,x,z)
        const old=packed.surface(x,z)
        const cut=clip.wouldCut(x,sample.y,z),rail=Math.abs(Math.abs(lateral)-.762)<.035
        if(sample.id!==0&&sample.id!==15){
          assert.equal(cut,false,'retain every raw paving and other non-loose texel')
          if(sample.id===6)pavement++
        }
        const u=1+Math.floor((x-t.x)*t.factor),v=1+Math.floor((z-t.z)*t.factor)
        const nextToPaving=[-1,0,1].some(j=>[-1,0,1].some(i=>t.ground[(v+j)*t.dim+u+i]===6))
        if(nextToPaving){
          assert.equal(cut,false,'retain mixed shoulders next to marked pavement')
          buffer++
        }
        if(cut||rail){
          caster.set(up.set(x,p.y+3,z),down)
          const hit=caster.intersectObject(actual[0]).find(h=>h.point.y>p.y-.155&&h.point.y<p.y+.17)
          if(cut){
            assert.ok(hit,'any removed fragment must expose actual original ballast or steel')
            assert.deepEqual(packed.surface(x,z),old,'Ground and collision polling are unchanged')
            hardApplied++;meshControls++
          }
          if(rail&&hit&&sample.y-hit.point.y>.04){
            const b=s<4988.85611?stats.approach:stats.departure
            b.before++
            if(sample.id===0||sample.id===15)b.loose++
            if(cut)b.reclaimed++
            else {
              b.after++
              if(sample.id!==0&&sample.id!==15)b.protected++
              else if(nextToPaving)b.apron++
              else edgeHold.push({s,lateral,tile:t.key,h:sample.y-p.y,id:sample.id})
            }
          }
        }
        assert.equal(clip.wouldCut(x,p.y-.22,z),false,'do not hollow under the old bed')
        assert.equal(clip.wouldCut(x,p.y+.56,z),false,'respect higher paths and walls')
        under+=2
      }
      for(const lateral of [-9,-4,-1.45,1.45,4,9]){
        const x=p.x-p.tz*lateral,z=p.z+p.tx*lateral
        assert.equal(clip.wouldCut(x,p.y+.13,z),false,'exterior and side walls are untouched')
        around++
      }
    }
    for(const s of [westBallastBand[0]-.08,westBallastBand[1]+.08,4820,5080,5785.75,5832]){
      const p=west.pose(s)
      for(const d of [-.76,0,.76])
        assert.equal(clip.wouldCut(p.x-p.tz*d,p.y+.12,p.z+p.tx*d),false,'both boundaries and old covered roof stay closed')
    }
    for(let s=16376;s<16545;s+=2){
      const p=east.pose(s)
      for(const d of [-.76,0,.76])assert.equal(clip.wouldCut(p.x-p.tz*d,p.y+.13,p.z+p.tx*d),false,
        'opposite eastbound band is untouched')
    }
    assert.equal(clip.wouldCut(NaN,12.3,-2118),false)
    // Use the actual city terrain material's renderer hooks with actual
    // archived per-tile data and the existing signed shell fitter.
    const actualCity=await get('city.json') as Parameters<typeof terrainKit>[0]
    const actualHorizon=await get('horizon.rc') as Parameters<typeof terrainKit>[1]
    const terrain=terrainKit(actualCity,actualHorizon,{u:{}})
    const compiled=(mat:MeshLambertMaterial)=>{
      const s={...ShaderLib.lambert,uniforms:{}} as Parameters<MeshLambertMaterial['onBeforeCompile']>[0]
      mat.onBeforeCompile(s,null!)
      return s
    }
    const camera=new PerspectiveCamera()
    const changed: string[]=[]
    for(const [k,rawTile] of hl){
      const tile=await fitKulosaariShell(rawTile),art=clip.forTile(tile)
      assert.ok(art,'the exact existing shell fit keeps the west near-ground material')
      const field=terrain.create(tile,2,false,undefined,art),mat=field.material
      const before=compiled(mat)
      assert.ok(before.fragmentShader.includes('uniform bool rcTileOptics;'))
      assert.ok(before.fragmentShader.includes('if(rcTileOptics){'))
      assert.ok(before.fragmentShader.includes('wi!=0.&&wi!=15.'))
      assert.equal((before.uniforms.rcLand.value as DataTexture).image.data,tile.ground)
      assert.equal(before.uniforms.rcTileOptics.value,false)
      mat.onBeforeRender(null!,scene,camera,null!,field,null!)
      assert.equal(before.uniforms.rcTileOptics.value,true)
      mat.onBeforeRender(null!,offstage,camera,null!,field,null!)
      assert.equal(before.uniforms.rcTileOptics.value,false)
      // A reused LOD material retains the exact same texture and gate,
      // and never forces a change to the terrain geometry resolution.
      const recycled=terrain.create(tile,1,false,mat)
      assert.equal(recycled.material,mat)
      const plain=terrain.create(tile,2)
      assert.ok(plain instanceof Mesh&&field instanceof Mesh)
      assert.equal(field.geometry.getAttribute('position').count,plain.geometry.getAttribute('position').count)
      assert.ok(!compiled(plain.material).fragmentShader.includes('rcTileOptics'))
      const unsafeGround=tile.ground.slice()
      unsafeGround[0]^=1
      assert.equal(clip.forTile({...tile,ground:unsafeGround}),undefined)
      const unsafeHeight=tile.h.slice()
      unsafeHeight[0]++
      assert.equal(clip.forTile({...tile,h:unsafeHeight}),undefined)
      const unsafeBlocked=tile.blocked.slice()
      unsafeBlocked[0]^=1
      assert.equal(clip.forTile({...tile,blocked:unsafeBlocked}),undefined)
      offstage.add(actual[0])
      assert.equal(clip.forTile(tile),undefined)
      mat.onBeforeRender(null!,scene,camera,null!,field,null!)
      assert.equal(before.uniforms.rcTileOptics.value,false,'a compiled near material may not clip after owner leaves Stage')
      root.add(actual[0])
      changed.push(k)
      recycled.userData.dispose(true);field.userData.dispose();plain.userData.dispose()
    }
    assert.deepEqual(changed,['18_-12','17_-12','17_-11'])
    const unrelated=hydrate(await get('tiles/18_-11.rc'))
    assert.equal(clip.forTile(unrelated),undefined)
    terrain.cull(3480,-2120,440)
    assert.ok(terrain.distant.children.length>0)
    const far=terrain.distant.children[0] as Mesh<never,MeshLambertMaterial>
    assert.ok(!compiled(far.material).fragmentShader.includes('rcTileOptics'))
    assert.ok(!far.material.customProgramCacheKey().includes('rcTileOptics'))
    // Pin every previously measured obstruction, not a percentage.
    assert.deepEqual([stats.approach.before,stats.approach.after,stats.approach.protected,stats.approach.apron,
      stats.departure.before,stats.departure.after],[886,126,107,19,287,0])
    const optics=[]
    // Same physical M300 eye and ray endpoints with the held fragment off
    // then evaluated. This models intersection, not a screenshot or GPU view.
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    const model=createM300({detail:'far'})
    t.after(()=>{
      model.dispose()
      if(descriptor)Object.defineProperty(globalThis,'document',descriptor);else Reflect.deleteProperty(globalThis,'document')
    })
    for(const [position,target] of [[4904.6,4958.74611],[4966.4,5021.49611]]){
      model.update(west,position,0,'left')
      const eye=model.cab(),p=west.pose(target)
      const x=p.x+p.tz*.762,z=p.z-p.tx*.762
      const dx=x-eye.x,dz=z-eye.z
      assert.ok(dx*eye.tx+dz*eye.tz>8,'the steel is ahead of the active cab, not behind it')
      caster.set(up.set(x,p.y+3,z),down)
      const hit=caster.intersectObject(actual[0]).find(h=>Math.abs(h.point.y-p.y)<.03)
      assert.ok(hit)
      let before=0,after=0
      for(let a=.50;a<=1;a+=.01){
        const px=eye.x+dx*a,pz=eye.z+dz*a,py=eye.y+(hit.point.y-eye.y)*a
        const tile=hl.get(key(px,pz))
        if(!tile)continue
        const t=localSurface(tile,px,pz)
        if(t.y-py>.012){
          before++
          if(!clip.wouldCut(px,t.y,pz))after++
        }
      }
      assert.ok(before>0&&after===0,'same forward sightline loses only the loose dirt obstruction')
      optics.push({position,target,before,after})
    }
    assert.equal(geometryHash(),beforeMesh,'actual original rail/world coordinates were not mutated')
    for(const [k,tile] of hl)assert.deepEqual({
      h:Buffer.from(tile.h.buffer).toString('base64'),ground:sha(tile.ground),blocked:sha(tile.blocked),
    },baseline.get(k),'archive heights, surface categories and collision bytes untouched')
    assert.ok(pavement>45&&buffer>pavement&&hardApplied>800&&meshControls===hardApplied)
    assert.ok(stats.approach.before>400&&stats.departure.before>100)
    assert.ok(stats.approach.reclaimed>stats.approach.loose*.76&&stats.departure.reclaimed>stats.departure.loose*.76)
    assert.ok(stats.approach.after>0,'pavement marks and buffer remain if obstructing the original steel')
    assert.deepEqual(edgeHold,[],'two measured loose rail patches at the approach lip are now accounted for')
    assert.equal(stats.approach.after,stats.approach.protected+stats.approach.apron)
    actual[0].removeFromParent()
    assert.equal(clip.shader(3456,-2304,192),'','a shader cannot be requested after the real original support moves')
    assert.equal(clip.wouldCut(3480.8554037930976,12.553109882276722,-2121.866624696812),false)
    root.add(actual[0])
    t.diagnostic(JSON.stringify({band:westBallastBand,width:westBallastWidth,pavement,buffer,hardApplied,under,around,
      stats,optics,edgeHold,actualNearMaterial:changed,exactGroundAndCollision:true,farMaterialUnaffected:true,browser:false}))
  })

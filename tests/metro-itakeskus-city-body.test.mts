import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {hydrate,renderTriangles,cellKey} from '../web/town/ground/spatial.js'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {derivedStreets} from '../web/stations/metro/itakeskus/street-faces.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import {advanceItisProof,streetTie} from './fixtures/itakeskus-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const dir=process.env.METRO_ITIS_STREET_CITY
const digest=(v:Buffer)=>createHash('sha256').update(v).digest('hex')

test('Raised Itäkeskus public routes clear the actual packed building shells after only the scoped D cut', {skip:!dir},()=>{
  assert.ok(dir)
  const manifest=readFileSync(join(dir,'city.json'))
  assert.equal(digest(manifest),process.env.METRO_ITIS_STREET_MANIFEST)
  const info=JSON.parse(manifest.toString())
  const doors=Object.keys(derivedStreets) as (keyof typeof derivedStreets)[]
  const paths=doors.map(door=>({door,path:itisStreetRoute(door)}))
  const anchor:Point=[streetTie.at[0],streetTie.packedY,streetTie.at[1]]
  const tiles=new Set<string>()
  const size=192
  for(const {path} of paths)for(const p of path){
    const [x,,z]=itisWorld(p)
    for(const a of [-size,0,size])for(const b of [-size,0,size])tiles.add(cellKey(x+a,z+b))
  }
  const material=new MeshBasicMaterial({side:DoubleSide})
  const meshes:{id:string,cell:string,old:Mesh,cut?:Mesh}[]=[]
  function mesh(source:ArrayLike<number>,cx:number,cz:number){
    const p=Array.from(source,(x,i)=>x*.01+(i%3===0?cx:i%3===2?cz:0))
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(p,3))
    g.computeBoundingBox()
    return new Mesh(g,material)
  }
  for(const k of tiles){
    if(!info.cells.includes(k))continue
    const raw:Buffer=readFileSync(join(dir,'tiles',k+'.rc'))
    const packed=JSON.parse(gunzipSync(raw).toString())
    const cx=(packed.i+.5)*size,cz=(packed.k+.5)*size
    const data=hydrate(packed)
    for(const b of data.buildings){
      const o=mesh(b.tri,cx,cz)
      // We are proving head and body clearance on the raised deck, not
      // authorizing the rail level or all of the buildings' ground floors.
      if(o.geometry.boundingBox!.max.y<10.47||o.geometry.boundingBox!.min.y>13.7){
        o.geometry.dispose()
        continue
      }
      let cut:Mesh|undefined
      if(k===dStudyCut.tile&&b.id===dStudyCut.owner){
        assert.equal(digest(raw),dStudyCut.originalTileSha)
        assert.equal(digest(Buffer.from(b.tri.buffer,b.tri.byteOffset,b.tri.byteLength)),dStudyCut.originalTriangleSha)
        cut=mesh(renderTriangles(b.tri,dStudyCut.rows,cx,cz).renderTri,cx,cz)
      }
      meshes.push({id:b.id,cell:k,old:o,cut})
    }
  }
  assert.equal(meshes.filter(b=>b.cut).length,1)
  const ray=new Raycaster(),oldHits=new Map<string,number>(),newHits=new Map<string,number>()
  let count=0
  for(const {door,path} of paths){
    let before=anchor
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
      const n=Math.max(1,Math.ceil(d/.21))
      for(let j=1;j<=n;j++){
        const s=j/n, next=advanceItisProof(before,a[0]+s*dx,a[2]+s*dz)
        assert.ok(next,JSON.stringify({door,i,j,before}))
        for(const offset of [-.31,0,.31])for(const y of [.32,.96,1.66,2.24]){
          const v=([x,h,z]:Point)=>new Vector3(...itisWorld([x-offset*dz/d,h+y,z+offset*dx/d]))
          const p=v(before),q=v(next).sub(p)
          ray.far=q.length();ray.set(p,q.normalize());count++
          for(const row of meshes){
            if(!ray.ray.intersectsBox(row.old.geometry.boundingBox!))continue
            const key=[door,row.cell,row.id].join('/')
            const original=ray.intersectObject(row.old).length>0
            if(original)oldHits.set(key,1+(oldHits.get(key)??0))
            if(row.cut?ray.intersectObject(row.cut).length>0:original)
              newHits.set(key,1+(newHits.get(key)??0))
          }
        }
        before=next
      }
    }
  }
  for(const {old,cut} of meshes){old.geometry.dispose();cut?.geometry.dispose()}
  material.dispose()
  assert.ok((oldHits.get('D/38_-25/bw6188896')??0)>=9,'the original wall must be in the actual swept D path')
  console.log(count,'painted old-city shell rays',JSON.stringify({before:[...oldHits],after:[...newHits]}))
  assert.deepEqual([...newHits],[],'a different packed building still blocks a raised street path')
})

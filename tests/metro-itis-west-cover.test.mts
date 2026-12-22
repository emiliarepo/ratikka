import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readEastService,readMetro,readTapiolaPreview} from '../web/travel/metro/data.js'
import {createItisWestApproach,itisWestBounds} from '../web/stations/metro/itakeskus/west-approach.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {paint} from '../web/render/mesh.js'

const east=process.env.METRO_EAST_CAB??'web/city/metro-east-preview.rc'
const legacy=process.env.METRO_TAPIOLA_BASE??'web/city/metro-tapiola-preview.rc'
const read=(name:string)=>JSON.parse(gunzipSync(readFileSync(name)).toString())

test('western common cover is bounded by both distinct source lips, and cannot activate on 13 or ordinary data',{skip:!existsSync(east)},()=>{
  const data=readEastService(read(east)), [e,w]=data.directions
  const toEast=e.corridorSections!.find(x=>x.way===7970703)!
  const toWest=w.corridorSections!.find(x=>x.way===300905151)!
  assert.ok(toEast.fromS<itisWestBounds.east[1]&&toWest.toS>itisWestBounds.west[1])
  const mat=paint(),fit=createItisWestApproach(data.directions,data.stations,mat)
  fit.group.updateMatrixWorld(true)
  const [cap,northSouth,bed]=fit.group.children
  assert.ok(cap instanceof T.Mesh&&northSouth instanceof T.Mesh&&bed instanceof T.Mesh)
  assert.equal(fit.group.children.length,4)
  // Surface-only cover and walls have no rail/load/movement semantics.
  assert.throws(()=>readMetro(read(east)))
  assert.throws(()=>readTapiolaPreview(read(east)))
  const changed=structuredClone(data.directions)
  changed[1].corridorSections!.find(s=>s.way===300905151)!.toS-=.1
  assert.throws(()=>createItisWestApproach(changed,data.stations,mat),/exact reviewed railway/)
  if(existsSync(legacy)){
    const old=readTapiolaPreview(read(legacy))
    assert.throws(()=>createItisWestApproach(old.directions,old.stations,mat),/exact reviewed railway/)
  }
  fit.dispose();mat.dispose()
})

test('padded articulated stock remains clear of the actual new cover and retaining walls',{skip:!existsSync(east)},()=>{
  const data=readEastService(read(east)),mat=paint(),fit=createItisWestApproach(data.directions,data.stations,mat)
  fit.group.updateMatrixWorld(true)
  const ax=new T.Raycaster(),o=new T.Vector3(),v=new T.Vector3()
  const cap=fit.group.children[0],walls=fit.group.children[1],bed=fit.group.children[2]
  let rays=0,minAbove=Infinity,minFloor=Infinity,wall=Infinity
  function ray(mesh:T.Object3D,x:number,y:number,z:number,dx:number,dy:number,dz:number){
    ax.set(o.set(x,y,z),v.set(dx,dy,dz))
    rays++
    return ax.intersectObject(mesh,false)[0]?.distance??Infinity
  }
  for(const d of [0,1] as const){
    const l=alignment(data.directions[d],data.stations),bounds=d===0?itisWestBounds.east:itisWestBounds.west
    const lo=Math.min(...bounds),hi=Math.max(...bounds)
    for(let s=lo-46;s<=hi+46;s+=.625){
      for(const mid of [-33.11,-11.055,11.055,33.11]){
        const a=l.pose(s+mid-7.85),b=l.pose(s+mid+7.85),len=Math.hypot(b.x-a.x,b.z-a.z)
        const tx=(b.x-a.x)/len,tz=(b.z-a.z)/len,px=(a.x+b.x)/2,pz=(a.z+b.z)/2,py=(a.y+b.y)/2
        for(const z of [-11.75,0,11.75])for(const x of [-1.76,1.76]){
          const xx=px+z*tx+x*tz,zz=pz+z*tz-x*tx,yy=py+z*(b.y-a.y)/len
          const up=ray(cap,xx,yy+3.90,zz,0,1,0)
          const mouthGrade=Math.max(yy,3.8)
          // Also cast from rail level in case a malformed negative
          // height would put the roof beneath the tested origin.
          const h=ray(cap,xx,mouthGrade,zz,0,1,0)
          const floor=ray(bed,xx,yy,zz,0,-1,0)
          const left=ray(walls,xx,yy+2.15,zz,tz,0,-tx)
          const right=ray(walls,xx,yy+2.15,zz,-tz,0,tx)
          minAbove=Math.min(minAbove,h);minFloor=Math.min(minFloor,floor);wall=Math.min(wall,left,right)
          assert.ok(h>3.97&&up>.07&&floor>.20&&left>.85&&right>.85,JSON.stringify({d,s,up,h,floor,left,right}))
        }
      }
    }
  }
  assert.ok(rays>74000&&minAbove<4.4&&minFloor<.45&&wall<2.)
  console.log('Itis western actual rendered geometry:',JSON.stringify({rays,minAbove,minFloor,wall}))
  fit.dispose();mat.dispose()
})

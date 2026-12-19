import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,Color,Group,Mesh,MeshBasicMaterial,MeshPhysicalMaterial,Raycaster,Texture,Vector3,type Object3D} from 'three'
import {drawKeilaPassage} from '../web/metro/keilaniemi/interior.js'
import {keilaPavilion} from '../web/metro/keilaniemi/pavilion.js'
import {keilaFThreshold} from '../web/metro/keilaniemi/f-approach.js'
import {KEILA_A,KEILA_B,KEILA_F,KEILA_G,KEILANIEMI,keilaShells,slide} from '../web/metro/keilaniemi/geometry.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import type {Station} from '../web/metro/stations/frame.js'

const root=process.env.METRO_KEILA_F_CITY
const station=()=>{
  const raw=readFileSync(join(root!,'metro.rc'))
  const p=JSON.parse((raw[0]===31?gunzipSync(raw):raw).toString())
  return (p.stations as Station[]).find(s=>s.id===KEILANIEMI)!
}
function withCanvas(action:()=>void){
  const original=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const pixels=(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
  const ctx=new Proxy({measureText:()=>({width:200}),createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:pixels,getImageData:(_x:number,_y:number,w:number,h:number)=>pixels(w,h)},
    {get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  globalThis.document={createElement:()=>({width:1024,height:1024,getContext:()=>ctx})} as unknown as Document
  try{action()}finally{globalThis.document=original}
}
const hash=(v:BufferAttribute|ArrayBufferView|null|undefined)=>{
  const a=v instanceof BufferAttribute?v.array:v
  return a?createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex'):''
}
function shape(group:Object3D,finish=false){
  const rows:unknown[]=[]
  group.updateMatrixWorld()
  group.traverse(o=>{
    if(!(o instanceof Mesh)||Array.isArray(o.material))return
    const g=o.geometry
    const m=o.material as MeshBasicMaterial|MeshPhysicalMaterial
    const data=(m.map?.image as {data?:ArrayBufferView}|undefined)?.data
    const entry=[o.matrixWorld.toArray(),hash(g.getAttribute('position') as BufferAttribute),
      hash(g.getAttribute('normal') as BufferAttribute),hash(g.index)]
    rows.push(finish?[entry,hash(g.getAttribute('uv') as BufferAttribute),hash(g.getAttribute('color') as BufferAttribute),
      m.map?.name,m.color.getHex(),m.opacity,hash(data)]:entry)
  })
  return rows
}
const model=(st:Station,id:string)=>{
  const p=accessPoints([st],false,false,false,true).find(p=>p.entrance===id)!
  return passage(st,p,0,false,false,true).keila!
}

test('F wall and continuous white finish change only F branch materials, never contact geometry or A/B/G',{skip:!root},()=>withCanvas(()=>{
  const st=station(), f=model(st,KEILA_F)
  for(const quality of ['light','high'] as const){
    const old=drawKeilaPassage(f,st,quality),next=drawKeilaPassage(f,st,quality,true)
    assert.deepEqual(shape(old.group),shape(next.group))
    const before=old.group.children.slice(-10),after=next.group.children.slice(-10)
    // Main station branch, robust existing F footing, signs, and the lower
    // moving bank must be exactly as before with all original vertices/UVs.
    for(const n of [0,1,2,3,4,7,9])assert.deepEqual(shape(after[n],true),shape(before[n],true))
    for(const n of [5,6,8])assert.notDeepEqual(shape(after[n],true),shape(before[n],true))
    const ceilings=(after[8] as Mesh).material as MeshBasicMaterial
    assert.equal(ceilings.map?.name,'F continuous off-white ceiling ribs')
    const wall=(after[6] as Mesh).geometry
    const pos=wall.getAttribute('position'),colors=wall.getAttribute('color')
    const pick=(lateral:number)=>{
      const target=f.link.side(24,lateral*f.link.side(24).half)
      let best=Infinity,result=new Color()
      for(let i=0;i<pos.count;i++){
        const distance=Math.hypot(pos.getX(i)-target.x,pos.getZ(i)-target.z,
          (pos.getY(i)-target.y-1.6)*.015)
        if(distance<best){
          best=distance
          result.setRGB(colors.getX(i),colors.getY(i),colors.getZ(i))
        }
      }
      return result
    }
    const left=pick(-1),right=pick(1)
    assert(left.r>.55&&left.g>.55&&left.b>.55)
    assert(right.b>right.r*3&&right.b<.22)
    old.dispose();next.dispose()
  }
  for(const id of [KEILA_A,KEILA_B,KEILA_G]){
    const route=model(st,id), a=drawKeilaPassage(route,st,'light'),b=drawKeilaPassage(route,st,'light',true)
    assert.deepEqual(shape(a.group,true),shape(b.group,true))
    a.dispose();b.dispose()
  }
}))

test('F dark exterior is strictly the same open cabinet; every neighboring facade is identical',{skip:!root},()=>withCanvas(()=>{
  const st=station(),atlas=new Texture()
  for(const id of [KEILA_A,KEILA_B,KEILA_F,KEILA_G]){
    const shell=keilaShells[id]!,p=accessPoints([st],false,false,false,true).find(e=>e.entrance===id)!
    const a=new Group(),b=new Group()
    for(const group of [a,b])group.position.set(p.x,p.y,p.z)
    const side=id===KEILA_F||id===KEILA_G
    const releases=[keilaPavilion(a,{...shell,outward:p.bearing},atlas,true,side),
      keilaPavilion(b,{...shell,outward:p.bearing},atlas,true,side,true)]
    assert.deepEqual(shape(a),shape(b))
    if(id===KEILA_F){
      assert.notDeepEqual(shape(a,true),shape(b,true))
      const [x,y,z]=keilaFThreshold.point,w=keilaFThreshold.outward
      const apertures=[0,.47,-.47].flatMap(u=>[.15,1.55,2.16].map(h=>{
        const [ax,az]=slide([x,z],w,1.05,u),[bx,bz]=slide([x,z],w,-.68,u)
        const delta=new Vector3(bx-ax,0,bz-az)
        return new Raycaster(new Vector3(ax,y+h,az),delta.clone().normalize(),0,delta.length())
      }))
      // An obvious physical check in addition to identical vertices:
      // the bookended open frame neither blocks centre nor off-centre rays.
      for(const ray of apertures){
        assert.equal(ray.intersectObject(a,true).length,0)
        assert.equal(ray.intersectObject(b,true).length,0)
      }
    }else assert.deepEqual(shape(a,true),shape(b,true))
    releases.forEach(done=>done())
  }
  atlas.dispose()
}))

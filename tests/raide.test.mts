import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,CanvasTexture,Group,LinearMipmapLinearFilter,Mesh,MeshBasicMaterial} from 'three'
import {createRaide} from '../web/town/landmarks/central-tracks/index.js'
import {finite,list,numbers,record} from '../web/core/rc.js'

const paths=new URL('../web/city/paths.rc',import.meta.url)
const raw:unknown=existsSync(paths)?JSON.parse(gunzipSync(readFileSync(paths)).toString()):null
const compiled=record(raw)&&record(raw.yard)?raw.yard:null
const axes=[6,-5,-10,-21,-26,-37,-42,-53,-58,-69,-74,-85,-90,-101,-106,-117,-122,-133,-138]
type Pad={track:number,ref:string,side:number,x:number,bufferZ?:number}
function readPads(value:unknown):value is Pad[]{
  if(!list(value))return false
  for(const p of value)if(!record(p)||!finite(p.track)||typeof p.ref!=='string'||!finite(p.side)||!finite(p.x)||
     !(p.bufferZ===undefined||finite(p.bufferZ)))return false
  return true
}
const data=compiled||{pads:axes.map((x,i)=>({track:i+1,ref:String(i+1),side:i%2?1:-1,x}))}
const {pads}=data
assert.ok(readPads(pads))
const services=[[2,'K Kerava'],[5,'I Lentoasema'],[7,'R Riihimäki'],[10,'P Lentoasema'],
  [13,'E Kauklahti'],[15,'U Kirkkonummi'],[18,'A Leppävaara']] as const
const stock=services.map(([n,s])=>({sm5:{group:{name:'Sm5 36 · '+s}},pad:pads[n-1]}))

function make(t:TestContext){
  const words:string[]=[]
  const noop=()=>{}
  const ctx={fillText:(s:string)=>words.push(s),createLinearGradient:()=>({addColorStop:noop}),
    fillRect:noop,beginPath:noop,arc:noop,fill:noop,translate:noop,save:noop,restore:noop,
    rotate:noop,moveTo:noop,lineTo:noop}
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
  })
  return {...createRaide(data,stock),words}
}

function readMesh(node:Group['children'][number]){
  assert.ok(node instanceof Mesh)
  const geometry:unknown=node.geometry,material:unknown=node.material
  assert.ok(geometry instanceof BufferGeometry)
  return {geometry,material}
}
function attribute(g:BufferGeometry,key:string){
  const value:unknown=g.getAttribute(key)
  assert.ok(value instanceof BufferAttribute)
  return value
}
function atlas(group:Group){
  const {material}=readMesh(group.children[1])
  assert.ok(material instanceof MeshBasicMaterial && material.map instanceof CanvasTexture)
  return material.map
}

test('19 paired faces follow the boarding side, from the hall and the train',t=>{
  const {group,posts,words,dispose}=make(t)
  assert.equal(group.children.length,3)
  assert.deepEqual(posts,[[.46,-270,.29]])
  assert.equal(pads.length,19)
  for(const mesh of group.children)assert.ok(attribute(readMesh(mesh).geometry,'position').array.every(Number.isFinite))
  const {geometry}=readMesh(group.children[1]),p=attribute(geometry,'position'),uv=attribute(geometry,'uv')
  let j=0
  for(const pad of pads){
    const n=pad.track
    assert.ok(words.includes(String(n)))
    for(const d of [-1,1]){
      const x=(p.getX(j)+p.getX(j+1))/2
      assert.ok((x-pad.x)*pad.side>1.8&&(x-pad.x)*pad.side<3.1,'track '+n)
      assert.ok((p.getX(j+1)-p.getX(j))*d>0)
      assert.equal(Math.floor(uv.getX(j)*2048/408)+5*Math.floor((1-uv.getY(j))*1024/204),n-1)
      if(compiled){assert.ok(pad.bufferZ!==undefined);assert.ok(Math.abs(p.getZ(j)-pad.bufferZ)<30)}
      j+=8
    }
    j+=8*(n>=4&&n<=11?4:2)
  }
  assert.equal(words.filter(w=>w==='Lähijuna').length,7)
  for(const word of ['Flygplatsen','Kervo','Köklax','Kyrkslätt','Alberga','1–3','12–19','4–11'])
    assert.ok(words.includes(word))
  assert.ok(!words.some(w=>/\d:\d/.test(w)))
  const map=atlas(group)
  assert.ok(map.generateMipmaps)
  assert.equal(map.minFilter,LinearMipmapLinearFilter)
  const parent=new Group()
  parent.add(group)
  dispose()
  assert.equal(parent.children.length,0)
  assert.equal(group.children.length,0)
})

test('clock hands agree at 15 and 60 steps and leave the atlas untouched',t=>{
  const {group,update,dispose}=make(t)
  const map=atlas(group),version=map.version
  function run(rate:number){
    for(let i=0;i<=rate;i++)update({hour:15+i/rate/10,night:i/rate})
    return attribute(readMesh(group.children[2]).geometry,'position').array.slice()
  }
  assert.deepEqual(run(15),run(60))
  assert.equal(map.version,version)
  dispose()
})

test('the eastern post is on deck and no case enters a running way',{skip:!compiled},t=>{
  const {group,posts,dispose}=make(t)
  const [[x,z,r]]=posts
  assert.ok(compiled)
  assert.ok(list(compiled.spans))
  assert.ok(compiled.spans.some(span=>{
    if(!list(span)||span[0]!=='deck'||!numbers(span.slice(2)))return false
    const [a,b,l,m,h,k]=span.slice(2).filter(finite)
    const f=(z-a)/(b-a)
    return f>=0&&f<=1&&x-r>l+(m-l)*f&&x+r<h+(k-h)*f
  }))
  const tracks=compiled.tracks,branches=compiled.branches
  assert.ok(list(tracks)&&list(branches))
  const lines=[...tracks,...branches].map(track=>{
    assert.ok(record(track)&&list(track.points))
    return track.points.map(point=>{
      assert.ok(numbers(point))
      return point
    })
  })
  const p=attribute(readMesh(group.children[0]).geometry,'position')
  let min=Infinity
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i)
    assert.ok(p.getY(i)>6.6||Math.hypot(u-x,v-z)<r+.02)
    for(const points of lines){
      for(let j=1;j<points.length;j++){
        const [l,a]=points[j-1],[h,b]=points[j]
        if(v>a||v<b)continue
        min=Math.min(min,Math.abs(u-l-(h-l)*(v-a)/(b-a)))
        break
      }
    }
  }
  t.diagnostic('Minimum horizontal distance to a running centreline '+min.toFixed(3)+' m')
  assert.ok(min>1.8)
  dispose()
})

import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {complete} from '../web/core/works.js'
import {readModel} from '../web/render/models.js'
import {putOut,sizes} from '../web/town/buildings/shopfronts/pavement.js'
import {planOf} from '../web/render/shop-hours.js'
import {menus} from '../web/town/streets/clutter/greens.js'
import {canWrite,lengthOf,write} from '../web/town/streets/clutter/letters.js'
import {display,prices,shapeOf,slates} from '../web/town/streets/displays.js'

const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL('../web/models/wares.bin',import.meta.url)))
const {parts,materials}=complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
const seasons=['spring','summer','autumn','winter'],seeds=Array.from({length:40},(_,i)=>i*7919+3)
const kinds=['rail','crate','flowers','table','pot','board'] as const

test('a display stays on the pavement that is kept free for it, and nothing of it hangs in the ground',()=>{
  const p=new Vector3()
  for(const kind of kinds)for(const season of seasons)for(const seed of seeds){
    const [w,d]=sizes[kind]
    for(const {part,at} of display({kind,seed},season)!){
      const {position}=parts.get(part)![2]
      for(let i=0;i<position.length;i+=3){
        p.fromArray(position,i).applyMatrix4(at)
        assert.ok(Math.abs(p.x)<w+.09&&Math.abs(p.z)<d/2+.13&&p.y>(part==='board'?-.12:-.03),`${part} of ${kind} ${seed} reaches ${p.toArray().map(v=>v.toFixed(2))}`)
      }
    }
  }
})

test('a full display gets much lighter with the distance, and its shadow is the lightest of all',()=>{
  const cost=(kind:typeof kinds[number],step:number)=>Math.max(...seasons.flatMap(season=>seeds.map(seed=>
    display({kind,seed},season)!.reduce((sum,{part})=>sum+parts.get(part)![step].index.length/3,0))))
  for(const kind of kinds)assert.ok(cost(kind,0)<42_000&&cost(kind,1)<11_000&&cost(kind,2)<3_500,`${kind}: ${[0,1,2].map(step=>cost(kind,step))} triangles`)
})

test('clothes hang by their hangers from the rail, and no two rails are alike',()=>{
  const hung=seeds.map(seed=>display({kind:'rail',seed},'autumn')!)
  for(const pieces of hung){
    const hangers=pieces.filter(p=>p.part==='hanger')
    assert.ok(hangers.length>12&&hangers.length<30,`${hangers.length} hangers`)
    for(const {at} of hangers)assert.ok(Math.abs(at.elements[13]-1.42)<1e-6&&Math.abs(at.elements[12])<=.6)
    assert.equal(pieces.length,2*hangers.length+2)
  }
  assert.equal(new Set(hung.map(pieces=>JSON.stringify(pieces))).size,hung.length)
  assert.equal(display({kind:'bike',seed:1},'summer'),undefined)
})

test('a shop takes in what it sells for the rain, the snow and the night, and leaves the rest',()=>{
  const out=(kind:keyof typeof sizes,hour:number,rain=false,snowing=false,winter=false)=>putOut({kind,plan:planOf('clothes',2)},hour,rain,snowing,winter)
  for(const kind of ['rail','crate','flowers'] as const){
    assert.ok(out(kind,13))
    for(const hour of [2,6,21.5,23])assert.ok(!putOut({kind,plan:planOf('convenience',1)},hour,false,false,false),`${kind} at ${hour}`)
    assert.ok(!out(kind,13,true)&&!out(kind,13,false,true,true)&&!out(kind,20))
  }
  // Clothes stand a dry winter day, and nothing that grew does.
  assert.ok(out('rail',13,false,false,true)&&!out('crate',13,false,false,true)&&!out('flowers',13,false,false,true))
  for(const kind of ['pot','board','table','bike'] as const)assert.ok(out(kind,23,true,true,true))
})

test('whatever is written has letters for all of it and stays on its card or board',()=>{
  const texts=[...Object.values(prices).flat(),...[...Object.values(menus),...Object.values(slates)].flatMap(([head,...lines])=>[head,...lines.flat()]),'JÄÄTELÖ'].filter(text=>text!==undefined).flatMap(text=>text.split('\n'))
  for(const text of texts){
    assert.ok(canWrite(text),text)
    let strokes=0
    write(text,0,0,1,3,(from,to)=>{
      strokes++
      for(const [x,y] of [from,to])assert.ok(x>-.1&&x<lengthOf(text)+.15&&y>-.35&&y<1.25,`${text} at ${x}, ${y}`)
    })
    assert.ok(strokes>=2)
  }
  assert.ok(!canWrite('?'))
  for(const text of Object.values(prices).flat()){
    const plain=parts.get('card')![0],{position}=shapeOf(plain,materials,text).attributes
    assert.ok(position.count>plain.open.length)
    for(let i=0;i<position.count;i++)assert.ok(Math.abs(position.getX(i))<.106&&position.getY(i)>-.02&&position.getY(i)<.186,text)
  }
  for(const which of Object.keys(slates)){
    const plain=parts.get('board')![0],{position}=shapeOf(plain,materials,which).attributes
    assert.ok(position.count>plain.open.length+400)
    for(let i=0;i<position.count;i++)assert.ok(Math.abs(position.getZ(i))<.3&&position.getY(i)<1.06,which)
  }
})

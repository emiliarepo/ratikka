import test from 'node:test'
import assert from 'node:assert/strict'
import {CELL_MARKS,MARKS,MARK_CELL,MARK_SIDE,MARK_TEXELS,listTexels,rutRows,rutSide} from '../web/render/ruts.js'
import {CRACK,GULLY,LID,OIL,PATCH,SEAL,SEAM,SLAB,drips,packMarks,repairs,slabs} from '../web/town/ground/repairs.js'
import type {Tile} from '../web/town/ground/spatial.js'

const DECK=32
/** A straight street of 180 m that runs south at x = 90, 4 m to each kerb, on asphalt. */
const row=(flags=0,...rest:unknown[])=>[5,flags,2,1,50,0,[9000,500,400,400,0,18000,0,0],...rest]
function tile(i:number,streets:unknown[],surface=7):Tile{
  return {version:1,i,k:0,edgePixels:null,buildings:[],plants:[],key:i+'_0',x:i*192,z:0,dim:194,factor:1,h:new Int16Array(193**2).fill(320),
    ground:new Uint8Array(194**2).fill(surface),blocked:new Uint8Array(4657),walls:[],rails:[],props:[],streets}
}
const all=Array.from({length:60},(_,i)=>tile(i,[row()])),marks=all.flatMap(t=>repairs(t).map(mark=>({...mark,x:mark.x-t.x})))
const kind=(...kinds:number[])=>marks.filter(mark=>kinds.includes(mark.kind))

test('a street is mostly calm, and no two look the same',()=>{
  // A lane with a surface of its own is as wide as the lane.
  const metres=60*180,lane=(m:{long:number;wide:number})=>m.long>3.5&&m.wide>1.5,own=kind(PATCH).filter(lane),small=kind(PATCH).filter(m=>!lane(m))
  const share=(list:typeof own)=>list.reduce((sum,m)=>sum+4*m.long*m.wide,0)/(metres*8),apart=metres/small.length
  assert.ok(apart>20&&apart<60,`a patch every ${apart.toFixed()} m`)
  assert.ok(share(small)<.12,`${(100*share(small)).toFixed()} % of the road is patched`)
  assert.ok(share(own)>.2&&share(own)<.5,`${(100*share(own)).toFixed()} % of the lanes are of another age`)
  assert.ok(kind(SEAL,CRACK).length/metres<.06)
  const first=all.map(t=>JSON.stringify(repairs(t).map(m=>[m.kind,Math.round(m.z)])))
  assert.equal(new Set(first).size,first.length)
  // The same street is the same on every visit.
  assert.deepEqual(repairs(tile(3,[row()])),repairs(all[3]))
})

test('repairs lie along or across the street and between its kerbs',()=>{
  for(const m of marks){
    assert.ok(Math.max(Math.abs(m.tx),Math.abs(m.tz))>.999)
    const across=Math.abs(m.tx)*m.long+Math.abs(m.tz)*m.wide
    assert.ok(Math.abs(m.x-90)+across<4.06,`${m.kind} at ${m.x}`)
  }
  for(const m of kind(GULLY))assert.ok(Math.abs(m.x-90)>3.5,'a gully lies at the kerb')
  for(const m of kind(LID))assert.ok(Math.abs(Math.abs(m.x-90)-1.75)<.5,'a lid lies in the middle of a lane')
})

test('a cable trench lies wholly on an asphalt pavement',()=>{
  const paved=all.slice(0,20).flatMap(({i})=>repairs(tile(i,[row()],23)).map(m=>({...m,x:m.x-i*192}))).filter(m=>m.kind===PATCH&&Math.abs(m.x-90)>4)
  assert.ok(paved.length>40)
  for(const m of paved)assert.ok(Math.abs(m.x-90)-m.wide>4.1&&Math.abs(m.x-90)+m.wide<8,`${m.x}`)
  assert.ok(marks.every(m=>Math.abs(m.x-90)<4),'other paving is laid again without a trace')
})

test('trams drip along the whole platform',()=>{
  const line=Array.from({length:31},(_,i)=>[i,3,10,1,0]),oil=drips(line)
  assert.ok(oil.every(m=>m.kind===OIL&&m.z===10&&m.wide<.5))
  assert.ok(Math.min(...oil.map(m=>m.x-m.long))<.1&&Math.max(...oil.map(m=>m.x+m.long))>29.9)
})

test('engines drip before a stop line, on the lanes that stop there',()=>{
  // One stops at 90 m on the way south, on the right, which is towards the west.
  const oil=repairs(tile(0,[row(0,[],[0,900,1])])).filter(m=>m.kind===OIL)
  assert.equal(oil.length,1)
  const [{x,z,long}]=oil
  assert.ok(x<89&&z+long<95&&z+long>90,`${x} ${z}`)
})

test('a deck has no repairs, and iron stays on asphalt',()=>{
  assert.deepEqual(repairs(tile(0,[row(DECK)])),[])
  assert.ok(repairs(tile(0,[row()],13)).every(m=>m.kind<LID))
})

test('setts are laid again without a trace, but lids and gullies lie in them',()=>{
  const iron=all.slice(0,20).flatMap(({i})=>repairs(tile(i,[row()],22))).filter(m=>[PATCH,LID,GULLY].includes(m.kind)&&m.long<.4)
  assert.ok(iron.filter(m=>m.kind===LID).length>20&&iron.filter(m=>m.kind===GULLY).length>20)
})

test('the map holds every repair whole or not at all',()=>{
  const data=new Uint8Array(rutSide*rutRows*4),lists=rutSide*rutSide*4,rows=lists+listTexels*4,streets=[row(),...[-20,-10,10,20].map(d=>[5,0,2,1,50,0,[9000+d*100,500,400,400,0,18000,0,0]])]
  const crowded=tile(0,streets)
  assert.ok(rows+MARKS*MARK_TEXELS*4<=data.length)
  data.fill(7)
  for(const _ of packMarks(data,[crowded],90,96,m=>m.kind!==LID)){}
  assert.ok(data.subarray(0,lists).every(v=>v===7),'the wheel tracks stay as they are')
  const word=(at:number)=>data[at]+256*data[at+1],found=new Map<number,number>()
  for(let cell=0;cell<MARK_SIDE**2;cell++)for(let n=0;n<CELL_MARKS;n++){
    const texel=lists+(cell*CELL_MARKS/3+Math.floor(n/3))*4,id=data[texel+n%3]+256*(data[texel+3]>>n%3*2&3)
    if(!id)continue
    found.set(id,(found.get(id)??0)+1)
    const at=rows+(id-1)*MARK_TEXELS*4,x=word(at)/256,z=word(at+2)/256,reach=Math.hypot(word(at+6),word(at+8))/1000+3
    assert.ok(Math.hypot(x-(cell%MARK_SIDE+.5)*MARK_CELL,z-(Math.floor(cell/MARK_SIDE)+.5)*MARK_CELL)<reach)
    assert.notEqual(data[at+10],LID)
  }
  assert.ok(found.size>40)
  for(const [id,cells] of found){
    const at=rows+(id-1)*MARK_TEXELS*4,x=word(at)/256-128,z=word(at+2)/256-128,own=repairs(crowded).filter(m=>Math.hypot(m.x-90-x,m.z-96-z)<.01&&m.kind===data[at+10])
    assert.ok(own.length)
    assert.ok(cells*MARK_CELL**2>=4*own[0].long*own[0].wide)
  }
})

test('concrete lies below the whole track, with a joint every 4.5 m',()=>{
  // Half a metre at a time: straight for 40 m, then through a bend of 25 m.
  const at=(s:number)=>s<40?{x:s,z:0}:{x:40+25*Math.sin((s-40)/25),z:25-25*Math.cos((s-40)/25)}
  const piece=(s:number,bridge=false)=>({a:at(s),b:at(s+.5),s:s+100,bridge})
  const laid=[...slabs(Array.from({length:140},(_,i)=>piece(i/2)))]
  assert.ok(laid.every(m=>m.kind===SLAB&&m.long<=2.26))
  assert.ok(Math.abs(laid.reduce((sum,m)=>sum+2*m.long,0)-70)<.1,'nothing is missing or lies twice')
  assert.equal(laid.filter(m=>m.tone).length,15)
  assert.ok(laid.filter(m=>m.x+m.long<40).length<=10,'a straight track needs no more slabs than pours')
  for(let s=0;s<70;s+=.25){
    const p=at(s),off=Math.min(...laid.map(m=>{
      const dx=p.x-m.x,dz=p.z-m.z
      return Math.abs(dx*m.tx+dz*m.tz)<=m.long+.01?Math.abs(dz*m.tx-dx*m.tz):Infinity
    }))
    assert.ok(off<.05,`the track is ${off} m off the middle at ${s}`)
  }
  assert.equal([...slabs([piece(0),piece(.5,true),piece(1)])].length,2,'a bridge has its own bed')
})

test('a road has a history: what is younger is darker, and what was dug has settled',()=>{
  const dug=kind(PATCH).filter(m=>m.wide<1.2),mean=(list:typeof dug,of:(m:typeof dug[number])=>number)=>list.reduce((sum,m)=>sum+of(m),0)/list.length
  const fresh=dug.filter(m=>m.age<2),old=dug.filter(m=>m.age>10)
  assert.ok(fresh.length>20&&old.length>20)
  assert.ok(mean(fresh,m=>m.tone)<mean(old,m=>m.tone)-.15)
  assert.ok(mean(old,m=>m.deep)>mean(fresh,m=>m.deep)+.003)
  for(const m of marks)assert.ok(m.age>=0&&m.age<=32&&Math.abs(m.deep)<.02,`${m.age} years, ${m.deep} m`)
})

test('no joint or edge of a lane runs along the line in the middle of the road',()=>{
  // The line of this street lies at 90 m.
  assert.ok(kind(SEAM).length>60)
  for(const m of kind(SEAM))assert.ok(Math.abs(m.x-90)>.1&&Math.abs(m.x-90)<.5,`${m.x}`)
  for(const m of kind(PATCH).filter(m=>m.wide>1.5&&m.long>3.5))for(const side of [-1,1])assert.ok(Math.abs(m.x+side*m.wide-90)>.1)
})

test('a car that stands in its bay drips below its engine',()=>{
  const cars=Array.from({length:40},(_,i)=>['parked_car',10+4*i,3.2,60,0,1,'bay:'+i]),oil=repairs({...tile(0,[]),props:cars} as unknown as Tile).filter(m=>m.kind===OIL)
  assert.ok(oil.length>15&&oil.length<40)
  assert.ok(oil.every(m=>Math.abs(m.z-60)<.01&&cars.some(([,x])=>Math.abs(Math.abs(m.x-Number(x))-1.35)<.01)))
})

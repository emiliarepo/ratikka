import test from 'node:test'
import assert from 'node:assert/strict'
import {CELL_MARKS,MARKS,MARK_CELL,MARK_SIDE,MARK_TEXELS,firstWay,listTexels,rutRows,rutSide} from '../web/render/ruts.js'
import {BED,FOOTWAY,LAP,packWays,redOf,streetWays,trackWays,type Way} from '../web/town/ground/ways.js'
import {KERB,LARGE,SMALL} from '../web/town/ground/stones.js'
import {RUN} from '../web/town/ground/edges/lines.js'
import type {Tile} from '../web/town/ground/spatial.js'

const tile=(streets:unknown[]):Tile=>({version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,h:new Int16Array(193**2).fill(320),
  ground:new Uint8Array(194**2).fill(22),blocked:new Uint8Array(4657),walls:[],rails:[],props:[],streets})
/** A street that runs south along x = 90 for 60 m, and then turns west over a quarter of a circle of 20 m. */
const bend=()=>{
  const line=[[90,20]]
  for(let i=0;i<=30;i++)line.push([70+20*Math.cos(i/30*Math.PI/2),80+20*Math.sin(i/30*Math.PI/2)])
  const flat=line.flatMap(([x,z],i)=>[Math.round(x*100)-(i?Math.round(line[i-1][0]*100):0),Math.round(z*100)-(i?Math.round(line[i-1][1]*100):0),i?0:300,i?0:500])
  return [5,0,2,1,40,37,flat]
}
/** Metres along the street and across it, as the shader asks for them. */
function at(ways:readonly Way[],x:number,z:number){
  for(const w of ways){
    const ea=(x-w.ax)*w.anz-(z-w.az)*w.anx,eb=(w.bx-x)*w.bnz-(w.bz-z)*w.bnx
    if(ea<0||eb<0)continue
    const u=ea/(ea+eb),nx=w.anx+(w.bnx-w.anx)*u,nz=w.anz+(w.bnz-w.anz)*u,l=Math.hypot(nx,nz)
    const off=((x-w.ax-(w.bx-w.ax)*u)*nx+(z-w.az-(w.bz-w.az)*u)*nz)/l+Math.hypot(w.bx-w.ax,w.bz-w.az)*(w.anx*w.bnz-w.anz*w.bnx)*u*(1-u)/2
    if(Math.abs(off)<w.half)return {off,s:w.s+u*Math.hypot(w.bx-w.ax,w.bz-w.az)}
  }
}

test('rows of stones run straight across a street and fan out in a bend',()=>{
  const ways=streetWays(tile([bend()]))
  // The middle lies a metre right of the drawn line, towards the west.
  const west=at(ways,85.5,50)!,east=at(ways,92.5,50)!
  assert.ok(Math.abs(west.s-east.s)<.02,'one row from kerb to kerb')
  assert.ok(west.off>0&&east.off<0)
  for(let i=1;i<10;i++){
    const turn=i/10*Math.PI/2,inner=at(ways,70+15.5*Math.cos(turn),80+15.5*Math.sin(turn))!,outer=at(ways,70+22.5*Math.cos(turn),80+22.5*Math.sin(turn))!
    assert.ok(Math.abs(inner.s-outer.s)<.12,`a row across the bend is ${(inner.s-outer.s).toFixed(2)} m askew`)
  }
  assert.ok(ways.length<24,`${ways.length} pieces`)
  for(const [i,w] of ways.entries())if(i){
    const last=ways[i-1]
    assert.deepEqual([w.ax,w.az,w.anx,w.anz],[last.bx,last.bz,last.bnx,last.bnz],'no gap opens between two pieces')
    assert.ok(Math.abs(last.s+Math.hypot(last.bx-last.ax,last.bz-last.az)-w.s)<.03)
  }
})

test('whole rows of every stone fit into a lap',()=>{
  for(const [row] of [LARGE,SMALL])assert.ok(Math.abs(LAP/row-Math.round(LAP/row))<1e-9)
  assert.ok(Math.abs(RUN/KERB[0]-Math.round(RUN/KERB[0]))<1e-9,'and whole blocks into the count along a kerb')
})

test('a street has one mix of stone from end to end, and streets differ',()=>{
  const all=[[2,30],[4,30],[5,40],[6,40],[6,50]].map(([rank,speed])=>redOf({rank,speed}))
  assert.ok(new Set(all.map(v=>v.toFixed(2))).size>=4)
  assert.ok(all.every(v=>v>.2&&v<=.8))
  assert.equal(new Set(streetWays(tile([bend()])).map(w=>w.red)).size,1)
})

test('the bed of a track is one line of few pieces that skips bridges',()=>{
  const track=Array.from({length:100},(_,i)=>({a:{x:i,z:5},b:{x:i+1,z:5},s:200+i,bridge:i>=40&&i<50})),ways=[...trackWays(track)]
  assert.ok(ways.length<12)
  assert.ok(ways.every(w=>w.red===-1&&w.half===BED&&Math.abs(w.anx)<1e-9&&w.anz===1))
  assert.ok(ways.every(w=>w.bx<=40||w.ax>=50))
  assert.equal(ways.reduce((sum,w)=>sum+w.bx-w.ax,0),90)
})

test('tar lies along the rails in a bend, although the pieces of the bed are straight',()=>{
  for(const turn of [-1,1]){
    const on=(s:number,off=0)=>({x:turn*(25-(25-turn*off)*Math.cos(s/25)),z:(25-turn*off)*Math.sin(s/25)})
    const ways=[...trackWays(Array.from({length:60},(_,i)=>({a:on(i/2),b:on(i/2+.5),s:i/2})))]
    assert.ok(ways.length<16,`${ways.length} pieces`)
    for(let s=1;s<29;s+=.37)for(const rail of [-.5,.5]){
      const {x,z}=on(s,rail),found=at(ways,x,z)!
      assert.ok(Math.abs(Math.abs(found.off)-.5)<.01,`${turn} ${s} ${found.off}`)
    }
  }
})

test('the list of a square names every piece that reaches it',()=>{
  const data=new Uint8Array(rutSide*rutRows*4),lists=(rutSide*rutSide+firstWay)*4,rows=lists+listTexels*4,city=tile([bend()]),ways=streetWays(city)
  assert.ok(rows+MARKS*MARK_TEXELS*4<=data.length)
  data.fill(7,0,lists)
  for(const _ of packWays(data,[city],90,80)){}
  assert.ok(data.subarray(0,lists).every(v=>v===7),'the wheel tracks and the repairs stay as they are')
  const word=(at:number)=>data[at]+256*data[at+1]
  for(const w of ways)for(const t of [.1,.5,.9])for(const off of [-w.half-FOOTWAY+.2,0,w.half]){
    const x=w.ax+(w.bx-w.ax)*t+off*w.anx,z=w.az+(w.bz-w.az)*t+off*w.anz,cell=Math.floor((z-80)/MARK_CELL+MARK_SIDE/2)*MARK_SIDE+Math.floor((x-90)/MARK_CELL+MARK_SIDE/2)
    const named=Array.from({length:CELL_MARKS},(_,n)=>{
      const texel=lists+(cell*CELL_MARKS/3+Math.floor(n/3))*4
      return data[texel+n%3]+256*(data[texel+3]>>n%3*2&3)
    }).filter(Boolean).map(id=>rows+(id-1)*MARK_TEXELS*4)
    assert.ok(named.some(at=>Math.abs(word(at)/256+90-128-w.ax)<.01&&Math.abs(word(at+2)/256+80-128-w.az)<.01)||named.length===CELL_MARKS,`${x} ${z}`)
  }
})

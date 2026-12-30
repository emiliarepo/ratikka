import test from 'node:test'
import assert from 'node:assert/strict'
import {LINE_REACH,LINE_SCALE,LINE_SIDE,LOWERED,RAISED,linePicture,packLines,trace,withLines} from '../web/town/ground/edges/lines.js'

const ROAD=7,SLABS=6,ASPHALT=23,N=194
/** A tile with one sample a metre, whose material follows from the place, with true crossings and distances beside a road. */
function tile(kind:(x:number,z:number)=>number,kerb=true){
  const ground=new Uint8Array(N*N),place=(i:number)=>i-.5
  for(let z=0;z<N;z++)for(let x=0;x<N;x++)ground[z*N+x]=kind(place(x),place(z))
  const cut=(x:number,z:number,dx:number,dz:number)=>{
    const first=kind(x,z)
    for(let s=1;s<=33;s++)if(kind(x+dx*(s-.5)/33,z+dz*(s-.5)/33)!==first)return s
    return 33
  }
  const across:number[]=[],down:number[]=[],near:number[]=[]
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const i=z*N+x
    if(x<N-1&&ground[i]!==ground[i+1])across.push(cut(place(x),place(z),1,0))
    if(z<N-1&&ground[i]!==ground[i+N])down.push(cut(place(x),place(z),0,1))
    const beside=[-1,0,1].some(a=>[-1,0,1].some(b=>ground[Math.min(N-1,Math.max(0,z+b))*N+Math.min(N-1,Math.max(0,x+a))]===ROAD))
    near.push(kerb&&beside?64:0,0)
  }
  const none=Array.from({length:Math.ceil(N*N/256)},(_,i)=>[0,Math.min(256,N*N-i*256)-1]).flat()
  return {factor:1,ground,edges:Uint8Array.from([...across,...down,...none,...near])}
}
const slant=(x:number,z:number)=>(x*.45-z)/Math.hypot(.45,1)
/** A street 8 m wide that crosses the tile askew. */
const street=(x:number,z:number)=>Math.abs(slant(x,z)+60)<4?ROAD:SLABS

test('a slanting kerb is a straight line, though the map has steps of a metre',()=>{
  const {kerbs,kinds}=trace(tile(street))
  assert.equal(kerbs.length,2)
  kerbs.forEach(({x,z},k)=>{
    for(let i=0;i<x.length;i++)assert.ok(Math.abs(Math.abs(slant(x[i],z[i])+60)-4)<.03)
    assert.ok(kinds[k].slice(2,-2).every(kind=>kind===RAISED))
  })
})

test('a kerb is lowered at the bars of a crossing alone, and ends beside tracks and platforms',()=>{
  const plain=tile(street,false),at=(x:number)=>[x,x*.45+60*Math.hypot(.45,1)] as const
  assert.ok(trace(plain).kinds.every(kind=>kind.every(k=>k===0)))
  const [x,z]=at(100),bars=[-3,-1,1,3].map(by=>{
    const u=x-.41*by,v=z+.91*by
    return [u-1.4,v-.7,u-1.2,v-.3,u+1.4,v+.7,u+1.2,v+.3].map(n=>Math.round(n*100))
  })
  const {kerbs,kinds}=trace({...tile(street),crosswalks:{one:['a','b',false,bars]}})
  kerbs.forEach((line,k)=>line.x.forEach((u,i)=>{
    const away=Math.hypot(u-x,line.z[i]-z)
    if(away<4.4)assert.equal(kinds[k][i],LOWERED)
    if(away>9&&away<60)assert.equal(kinds[k][i],RAISED)
  }))
})

test('a lone sample in the edge of two pavings makes no tooth, and a bed in the middle of one stays',()=>{
  const {rest,seams}=trace(tile((x,z)=>Math.floor(x)===100&&Math.floor(z)===59?11:Math.floor(x)===30&&Math.floor(z)===20?15:z<60?SLABS:ASPHALT))
  assert.ok(!rest.includes(11)&&rest.includes(15))
  const long=seams.reduce((a,b)=>a.x.length>b.x.length?a:b)
  assert.ok(long.z.every(z=>Math.abs(z-60)<.35))
})

test('every texel beside a kerb knows its distance within 3 cm and the way to the pavement',()=>{
  const {data}=linePicture(tile(street))
  let seen=0
  for(let v=4;v<LINE_SIDE-4;v++)for(let u=4;u<LINE_SIDE-4;u++){
    const word=data[2*(v*LINE_SIDE+u)]
    if(!word)continue
    const x=(u-.5)/LINE_SCALE,z=(v-.5)/LINE_SCALE,away=((word&1023)/1023*2-1)*LINE_REACH,turn=(word>>>10&1023)*Math.PI/512
    if(Math.min(x,z)<3||Math.max(x,z)>189)continue
    assert.ok(Math.abs(Math.abs(slant(x,z)+60)-4-away)<.03)
    const out=Math.sign(slant(x,z)+60)/Math.hypot(.45,1)
    assert.ok(Math.cos(turn)*.45*out-Math.sin(turn)*out>.99)
    seen++
  }
  assert.ok(seen>1000)
})

test('packed lines come back whole below the map of edges',()=>{
  const picture=linePicture(tile(street)),packed=packLines(picture)
  assert.ok(packed.length<picture.data.length/4)
  const whole=withLines({data:new Uint8Array(N*N*4).fill(9),width:N},packed)
  assert.deepEqual(new Uint32Array(whole.data.buffer,N*N*4,picture.data.length),picture.data)
  assert.ok(whole.data.subarray(0,N*N*4).every(b=>b===9))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {DIM,FINE,N,layPlanes} from '../compiler/planes.mjs'
import {moor} from '../compiler/moorings.mjs'
import type {Building} from '../web/town/ground/spatial.js'

const SLABS=6,ROAD=7,SOIL=15,LAWN=1
type Place=(x:number,z:number)=>number
/** A window at the origin. Heights are metres. */
function lot(height:Place,kind:Place,houses:readonly {ring:[number,number][];base:number}[]=[]){
  const h=new Int16Array(N*N),ground=new Uint8Array(DIM*DIM)
  for(let p=0;p<h.length;p++)h[p]=Math.round(height(p%N,Math.floor(p/N))*100)
  for(let p=0;p<ground.length;p++)ground[p]=kind((p%DIM+.5)/FINE,(Math.floor(p/DIM)+.5)/FINE)
  const buildings=houses.map(({ring,base},n):Building=>({id:'b'+n,rings:[[ring]],base,top:base+15,tri:new Int16Array()}))
  return {x:0,z:0,h,ground,buildings}
}
const at=(h:Int16Array,x:number,z:number)=>h[z*N+x]/100
const box=(a:number,b:number,c:number,d:number):[number,number][]=>[[a,b],[c,b],[c,d],[a,d]]

test('a pavement that swells like cloth becomes flat, and the road keeps its height',()=>{
  const wave:Place=(x,z)=>10+.02*z+(z>60?.09*Math.sin(x*.9)*Math.min(1,(z-60)/4):0),tile=lot(wave,(_,z)=>z<60?ROAD:SLABS)
  const laid=layPlanes(tile)
  assert.ok(laid)
  let most=0
  for(let z=70;z<180;z++)for(let x=12;x<180;x++)most=Math.max(most,Math.abs(at(tile.h,x-1,z)+at(tile.h,x+1,z)-2*at(tile.h,x,z)))
  assert.ok(most<=.03,String(most))
  for(let z=0;z<59;z++)for(let x=0;x<N;x++)assert.equal(laid.moved[z*N+x],0)
})

test('the rim of the window and everything that is moored stay as surveyed',()=>{
  const tile=lot((x,z)=>10+.15*Math.sin(x)*Math.cos(z),()=>SLABS)
  const at=moor({crossings:[{outline:[[50,50],[90,50],[90,60],[50,60]]}]},[{x:120,z:120}],192)
  const laid=layPlanes(tile,at('0_0'),Float32Array.of(20,100,1,0))
  assert.ok(laid)
  for(let n=0;n<N;n++)for(const p of [n,n*N,n*N+N-1,(N-1)*N+n])assert.equal(laid.moved[p],0)
  for(const [x,z] of [[50,50],[70,48],[90,63],[120,120],[150,120],[20,100],[21,102]])assert.equal(laid.moved[z*N+x],0)
  assert.ok(laid.moved.some(v=>v))
})

test('a heap of a building site goes, also where a house cuts it, but a hillside stays',()=>{
  const heap:Place=(x,z)=>10+5*Math.max(0,1-Math.hypot(x-80,z-80)/14),house={ring:box(84,60,104,100),base:10}
  const flat=lot(heap,()=>SOIL,[house])
  layPlanes(flat)
  for(let z=66;z<96;z++)assert.ok(at(flat.h,82,z)<10.5,String(at(flat.h,82,z)))
  const hill=lot(x=>10+x*.1,()=>SOIL)
  layPlanes(hill)
  for(let x=5;x<188;x+=9)assert.ok(Math.abs(at(hill.h,x,90)-10-x*.1)<.03)
})

test('a hill does not bury the wall of a house, and the bank goes up from there',()=>{
  const tile=lot(x=>10+Math.max(0,x-90)*.5,()=>LAWN,[{ring:box(80,60,110,90),base:10}])
  // Something has to be laid for the rule to look at the tile.
  tile.ground.fill(SLABS,20*FINE*DIM+20*FINE,20*FINE*DIM+24*FINE)
  for(let n=1;n<12;n++)tile.ground.fill(SLABS,(20*FINE+n)*DIM+20*FINE,(20*FINE+n)*DIM+24*FINE)
  layPlanes(tile)
  assert.ok(at(tile.h,112,75)<14,String(at(tile.h,112,75)))
  assert.ok(at(tile.h,140,75)>34)
})

test('nobody can look below a wall',()=>{
  const tile=lot((x,z)=>10+.2*Math.sin(x*.8)+.2*Math.sin(z*.7),()=>SLABS,[{ring:box(80,60,110,90),base:10}]),was=tile.h.slice()
  layPlanes(tile)
  for(let x=79;x<112;x++)for(const z of [59,91])assert.ok(at(tile.h,x,z)>=Math.min(10,at(was,x,z))-.011)
})

test('the ground reaches the stones of a quay, and the sea in front of it stays deep',()=>{
  // The mapped edge lies at z=100, and the survey drops to the seabed five metres before it.
  const tile={...lot((_,z)=>z<95?1.5:-2,()=>LAWN),quays:[['q',0,[40,1.6,100,0,1,0],[80,1.6,100,0,1,40],null,[]]]}
  assert.ok(layPlanes(tile))
  for(const z of [95,97,99])assert.ok(at(tile.h,60,z)>1.3,String(at(tile.h,60,z)))
  for(const z of [100,101,104])assert.equal(at(tile.h,60,z),-2)
  // Beyond its end nothing is filled.
  assert.equal(at(tile.h,90,97),-2)
})

test('paving lies on across the edge of two tiles, and a tile that is kept stays',()=>{
  const folder=mkdtempSync(join(tmpdir(),'planes-')),T=192,side=T+1,dim=T+2
  const base64=(a:Int16Array|Uint8Array)=>Buffer.from(a.buffer).toString('base64'),save=(name:string,data:object)=>writeFileSync(join(folder,name),gzipSync(JSON.stringify(data)))
  const wave=(x:number)=>10+.09*Math.sin(x*.9)
  try{
    mkdirSync(join(folder,'tiles'));mkdirSync(join(folder,'out'))
    save('paths.rc',{routes:{}})
    for(const i of [0,1,2])save(`tiles/${i}_0.rc`,{version:1,i,k:0,factor:1,h:base64(Int16Array.from({length:side*side},(_,p)=>Math.round(wave(i*T+p%side)*100))),
      ground:base64(new Uint8Array(dim*dim).fill(SLABS)),blocked:base64(new Uint8Array(Math.ceil(side*side/8))),props:[],plants:[],buildings:[]})
    execFileSync(process.execPath,[fileURLToPath(new URL('../compiler/lay-planes.mjs',import.meta.url))],
      {input:JSON.stringify({city:folder,out:join(folder,'out'),cells:[[0,0],[1,0],[2,0]],frozen:[[2,0]],doors:[]})})
    const [west,east]=['0_0','1_0'].map(key=>new Int16Array(new Uint8Array(readFileSync(join(folder,'out',key+'.i2'))).buffer))
    for(let k=20;k<170;k+=10){
      assert.equal(west[k*side+T],east[k*side])
      const row=[...west.slice(k*side+T-12,k*side+T),...east.slice(k*side,k*side+12)]
      for(let n=1;n<row.length-1;n++)assert.ok(Math.abs(row[n-1]+row[n+1]-2*row[n])<=3,String(row))
      assert.equal(east[k*side+T],Math.round(wave(2*T)*100))
    }
    assert.ok(!existsSync(join(folder,'out/2_0.i2')))
  }finally{rmSync(folder,{recursive:true})}
})

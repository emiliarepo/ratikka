import test from 'node:test'
import assert from 'node:assert/strict'
import {CELL,sow} from '../web/town/flora/blades.js'
import {PATHS,trodden} from '../web/town/ground/wear.js'
import type {Tile} from '../web/town/ground/spatial.js'

const GRASS=1,GRAVEL=9,dim=196
const path=(x:number,z:number)=>x>=18&&x<21&&z>=18||z>=18&&z<21&&x>=18
/** A flat tile of grass at the origin with two paths that meet in a corner. */
function lawn():Tile{
  const ground=new Uint8Array(dim*dim).fill(GRASS)
  for(let z=0;z<dim;z++)for(let x=0;x<dim;x++)if(path(x,z)&&x+1<dim&&z+1<dim)ground[(z+1)*dim+x+1]=GRAVEL
  return {key:'0_0',i:0,k:0,x:0,z:0,dim,factor:1,h:new Int16Array(193*193).fill(300),ground,blocked:new Uint8Array(Math.ceil(193**2/8)),
    plants:[[30,3,42,12,'linden',7]],props:[['lamp',42,3,30,0,1,'l']]} as unknown as Tile
}

test('feet wear the inside of a corner and leave the grass along a straight path',()=>{
  const share=(x:number,z:number)=>trodden((x,z)=>path(x,z)?GRAVEL:GRASS,x,z)
  for(const at of [21.6,22,22.4])assert.ok(share(at,at)>.55,`${share(at,at)} at ${at}`)
  for(const off of [21.1,21.5,22,23])for(let z=40;z<44;z+=.3)assert.ok(share(off,z)<=.5)
  assert.ok(share(16,16)<.5)
  assert.equal(share(40,40),0)
  assert.ok(!PATHS.includes(GRASS))
})

test('blades thin out where people cut the corner and stand taller at a trunk and a post',()=>{
  const tile=lawn(),walked=()=>null
  const blades=(i:number,k:number)=>{
    const {n,root,kind}=sow(tile,i,k,[],walked,()=>false,undefined,undefined,true)
    return Array.from({length:n},(_,j)=>({x:root[4*j],z:root[4*j+2],tall:kind[2*j]}))
  }
  const near=(all:ReturnType<typeof blades>,x:number,z:number,r:number)=>all.filter(b=>Math.hypot(b.x-x,b.z-z)<r)
  const mean=(all:ReturnType<typeof blades>)=>all.reduce((sum,{tall})=>sum+tall,0)/all.length
  const corner=blades(Math.floor(23/CELL),Math.floor(23/CELL)),open=blades(4,4)
  const bare=near(corner,22.2,22.2,.8).length,full=near(open,54,54,.8).length
  assert.ok(bare<full*.5,`${bare} of ${full}`)
  for(const [x,z] of [[30,42],[42,30]] as const){
    const cell=blades(Math.floor(x/CELL),Math.floor(z/CELL)),foot=near(cell,x,z,.55)
    assert.ok(foot.length>5&&mean(foot)>mean(open)*1.4,`${foot.length} ${mean(foot)} ${mean(open)}`)
  }
})

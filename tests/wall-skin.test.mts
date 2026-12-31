import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {chain,exposure,type Front} from '../web/town/buildings/skin/front.js'
import {GLASS,weather} from '../web/town/buildings/skin/water.js'
import {skinOf} from '../web/town/buildings/skin/coat.js'
import {seen} from '../web/town/buildings/skin/map.js'
import type {PaintedWall} from '../web/town/buildings/index.js'

const wide=6,tall=9,texel=.02,cells=wide*tall
const front=(extra:Partial<Front>={}):Front=>({wide,tall,texel,facing:[-1,0],seed:1907,worn:.4,paint:[.6,.45,.2],stone:[.17,.15,.13],pavement:new Float32Array(wide+2).fill(.3),
  openings:[{left:2,right:4,bottom:5,top:7,door:false}],ledges:[{left:1.8,right:4.2,y:4.94,high:.06,out:.16,sill:true}],pipes:[],irons:[],base:2,bays:[{left:0,right:3,stones:3},{left:3,right:6,stones:3}],course:.44,
  rain:new Float32Array(cells).fill(.8),sun:new Float32Array(cells).fill(.4),sky:new Float32Array(cells).fill(.5),...extra})
const row=(y:number)=>Math.floor((tall-y)/texel)
const mean=(list:Float32Array,across:number,[left,right]:[number,number],[low,high]:[number,number])=>{
  let sum=0,n=0
  for(let r=row(high);r<row(low);r++)for(let x=Math.floor(left/texel);x<right/texel;x++){sum+=list[r*across+x];n++}
  return sum/n
}

test('water runs down a front and never up',()=>{
  // It rains only on the lower four metres.
  const rain=new Float32Array(cells).fill(.8,0,4*wide),{wet,across}=complete(weather(front({rain,openings:[],ledges:[]})))
  assert.ok(wet.subarray(0,row(5)*across).every(v=>v===0),'water above the rain')
  assert.ok(mean(wet,across,[0,6],[1,3])>0)
  // It rains only on the top, and all below gets less and less of that.
  const top=new Float32Array(cells);top.fill(1.5,7*wide)
  const above=complete(weather(front({rain:top,openings:[],ledges:[]}))),at=(y:number)=>mean(above.wet,across,[0,6],[y-.2,y])
  assert.ok(at(6.8)>at(5.5)&&at(5.5)>=at(4),`${at(6.8)}, ${at(5.5)}, ${at(4)}`)
})

test('dirt gathers below a sill and none on the glass',()=>{
  const {dirt,wet,taken,across}=complete(weather(front()))
  assert.ok(taken.some(v=>v===GLASS)&&dirt.every((v,i)=>taken[i]!==GLASS||v===0),'dirt on the glass')
  const below=mean(dirt,across,[2,4],[4.75,4.93]),beside=mean(dirt,across,[.3,1.3],[4.75,4.93])
  assert.ok(below>beside*2,`${below} below and ${beside} beside`)
  // The sill keeps the rain off, and its ends give some of it back.
  assert.ok(mean(wet,across,[2.4,3.6],[4.75,4.93])<mean(wet,across,[.3,1.3],[4.75,4.93]))
})

test('a skin is the same on every computer and stays within its picture',()=>{
  const a=complete(skinOf(front())),b=complete(skinOf(front()))
  assert.equal(a.pixels.length,a.across*a.down*8)
  assert.ok(a.pixels.every((v,i)=>v===b.pixels[i]))
})

test('a fresh coat is calmer than an old one',()=>{
  const dirtOf=(worn:number)=>{const {pixels}=complete(skinOf(front({worn}))),half=pixels.length/2;let sum=0;for(let i=half+2;i<pixels.length;i+=4)sum+=pixels[i];return sum}
  assert.ok(dirtOf(.05)<dirtOf(1)*.7)
})

test('a house to windward keeps the rain off the lower floors',()=>{
  const across={ring:[[-20,-60],[-12,-60],[-12,60],[-20,60]] as const,top:15},low=exposure([across],[-.3,1,0],[-1,0]),high=exposure([across],[-.3,20,0],[-1,0]),free=exposure([],[-.3,1,0],[-1,0])
  assert.ok(low.rain<high.rain&&low.sky<high.sky&&low.sun<high.sun)
  assert.equal(high.rain,free.rain)
  assert.equal(exposure([],[0,1,0],[1,-1]).rain<free.rain,true)
})

test('walls of a curved street are one front, and a corner ends it',()=>{
  const wall=(x:number,z:number,turn:number,long:number)=>({lo:0,hi:long,bottom:0,upright:true,dx:Math.cos(turn),dz:Math.sin(turn),at:(u:number)=>({x:x+Math.cos(turn)*u,z:z+Math.sin(turn)*u})}) as unknown as PaintedWall
  const a=wall(0,0,0,5),b=wall(5,0,.1,5),c=wall(5+5*Math.cos(.1),5*Math.sin(.1),.1+Math.PI/2,5)
  assert.deepEqual(chain([c,b,a],b),[a,b])
})

test('the skin goes to the front that shows itself, and not to its back',()=>{
  const placed=(facing:[number,number],x:number,z:number,dx:number,dz:number)=>({front:front({facing}),around:{blocks:[],spots:new Float32Array()},x,z,dx,dz,foot:0,house:'a',mark:1})
  // Two sides of a block 10 m deep, seen from the west.
  const west=placed([-1,0],0,6,0,-1),east=placed([1,0],10,0,0,1)
  assert.ok(seen(west,-5,3)<seen(east,-5,3))
  assert.equal(seen(west,-5,3),5)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {ShaderLib,type WebGLProgramParametersWithUniforms,type WebGLRenderer} from 'three'
import {buildingKit} from '../web/town/buildings/index.js'
import {closedShops} from '../web/render/weather.js'

// The lines that dress and light a window are plain scalar GLSL. Take them
// from the finished shader and run them, so the test follows the real code.
function shader(){
  const {plaster}=buildingKit({})
  const program={uniforms:{},vertexShader:ShaderLib.lambert.vertexShader,fragmentShader:ShaderLib.lambert.fragmentShader}
  plaster.onBeforeCompile(program as WebGLProgramParametersWithUniforms,{} as WebGLRenderer)
  plaster.dispose()
  return program.fragmentShader
}
const source=shader()
function statement(name:string){
  const found=[...source.matchAll(new RegExp(`^ *(?:float|bool) (${name}=[^;]+);`,'gm'))].map(m=>m[1])
  assert.ok(found.length,`the façade shader sets ${name}`)
  return found
}
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const step=(edge:number,x:number)=>x<edge?0:1
const smoothstep=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
interface Cell {shop:boolean;office:boolean;room:number;glassID:number;x:number;y:number;night:number;open:number}
interface Look {curtain:number;blind:number;lamp:number;lit:number}
const names=['curtain','blind','lamp','lit']
const run=new Function('step','smoothstep','abs','floor','vec2','trading','cell','seed','halfW','inside','shop','office','room','glassID','y','night',
  names.map(name=>`let ${statement(name).at(-1)}`).join('\n')+'\nreturn {curtain,blind,lamp,lit}') as (...args:unknown[])=>Look
const look=(c:Cell)=>run(step,smoothstep,Math.abs,Math.floor,()=>0,()=>c.open,{x:4},7,.4,{x:c.x},c.shop,c.office,c.room,c.glassID,c.y,c.night)
function cells(kind:{shop:boolean;office?:boolean},night:number,open=1){
  const all:Look[]=[]
  for(let room=0;room<1;room+=.05)for(let glassID=0;glassID<1;glassID+=.05)for(const x of [.12,.3,.5,.88])for(const y of [.2,.5,.8])
    all.push(look({office:false,...kind,room,glassID,x,y,night,open}))
  return all
}

test('no shop window gets a curtain or a blind, open or closed',()=>{
  for(const night of [0,1])for(const open of [1,.2])for(const office of [false,true])for(const c of cells({shop:true,office},night,open)){
    assert.equal(c.curtain,0)
    assert.equal(c.blind,0)
  }
})

test('homes and offices keep their curtains, blinds and lit rooms',()=>{
  for(const [office,threshold] of [[false,.54],[true,.65]] as const){
    const all=cells({shop:false,office},1)
    assert.ok(all.some(c=>c.curtain>.5)&&all.some(c=>c.curtain===0))
    assert.ok(all.some(c=>c.blind>.5)&&all.some(c=>c.blind===0))
    const share=all.filter(c=>c.lit>0).length/all.length
    assert.ok(Math.abs(share-(1-threshold))<.06,`${share} of the rooms are lit`)
    for(const c of cells({shop:false,office},0))assert.equal(c.lit,0)
  }
})

test('a closed shop is dim at night but never black',()=>{
  const [weak]=source.match(/float trading\(vec2 shop\)\{return mix\(1\.,(\.\d+),step/)?.slice(1)??[]
  assert.ok(weak,'closed shops have their own light level')
  const lit=(open:number)=>cells({shop:true},1,open).map(c=>c.lit)
  const bright=lit(1),dim=lit(Number(weak))
  assert.ok(Math.min(...dim)>.05)
  assert.ok(Math.max(...dim)<Math.min(...bright)/2)
})

test('only a ground floor with several bays in a shop style is a shop',()=>{
  const [rule]=statement('shop').filter(s=>s.includes('ground'))
  const shop=new Function('ground','vField','historic','funz','office','style',`let ${rule};return shop`) as (...a:unknown[])=>boolean
  assert.equal(shop(true,{w:5},true,false,false,5),true)
  assert.equal(shop(false,{w:5},true,false,false,5),false)
  assert.equal(shop(true,{w:1},true,false,false,5),false)
  assert.equal(shop(true,{w:5},false,false,false,8),false)
})

test('shops close through the evening and open again in the morning',()=>{
  for(const hour of [9,12,17.9])assert.equal(closedShops(hour),0)
  for(const hour of [22,23.99,24,26,3,6.9])assert.ok(Math.abs(closedShops(hour)-.8)<1e-9)
  let last=0
  for(let hour=18;hour<=22;hour+=.25){const now=closedShops(hour);assert.ok(now>=last);last=now}
})

test('the pier of a paired window stops at its frame',()=>{
  const [amount]=source.match(/wall=mix\(wall,trim,(pier[^)]*)\)/)?.slice(1)??[]
  assert.ok(amount,'the façade shader paints a pier')
  const paint=new Function('pier','outer',`return ${amount.replace('.26','0.26')}`) as (pier:number,outer:number)=>number
  assert.equal(paint(1,0),0)
  assert.ok(paint(1,1)>.2)
})

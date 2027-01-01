import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {complete} from '../web/core/works.js'
import {startGraphics} from '../web/render/levels.js'
import {createBlades} from '../web/town/flora/blades.js'
import {CLIMB,LEAF,LONG,SEED,TREAD,TUFTS,drawn,outOfSnow,swardSteps,tuftShape,wayUp} from '../web/town/flora/sward.js'
import {holds} from '../web/town/ground/earth.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import type {Tile} from '../web/town/ground/spatial.js'
import {calm} from './calm-sky.mjs'
import {fragmentOf,vertexOf} from './fixtures/shader-uniforms.mjs'
import {noLand} from './far-land.mjs'

startGraphics(5)
const FACTOR=3,DIM=192*FACTOR+2,GRASS=1,PATH=6
type Paint=(x:number,z:number)=>number
function tile(paint:Paint,high:Paint=()=>300,more:Partial<Tile>={}):Tile{
  const ground=new Uint8Array(DIM*DIM),h=new Int16Array(193*193)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)ground[j*DIM+i]=paint((i-.5)/FACTOR,(j-.5)/FACTOR)
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)h[z*193+x]=high(x,z)
  return {key:'0_0',i:0,k:0,x:0,z:0,dim:DIM,factor:FACTOR,ground,h,blocked:new Uint8Array(193*193/8+1),walls:[],plants:[],props:[],...more} as unknown as Tile
}
const never=()=>false
function grow(t:Tile,i=2,k=2){
  const {n,root,kind,way}=complete(swardSteps(t,i,k,{paved:never,gone:never},[],undefined,2))
  return Array.from({length:n},(_,j)=>({x:root[4*j],z:root[4*j+2],tall:kind[4*j],id:kind[4*j+1],sort:kind[4*j+2],shelter:kind[4*j+3],east:way[4*j],leanX:way[4*j+2],leanZ:way[4*j+3]}))
}
const mean=(row:readonly number[])=>row.reduce((a,b)=>a+b,0)/row.length

test('grass comes up to the edge of a path, hangs over it and leaves bare places there',()=>{
  const all=grow(tile((_,z)=>z<30?GRASS:PATH)),edge=all.filter(({z})=>z>29.7),open=all.filter(({z})=>z<28)
  assert.ok(all.every(({z})=>z<30))
  assert.ok(edge.length>100&&edge.some(({z})=>z>29.85),`${edge.length} at the edge`)
  assert.ok(mean(edge.map(b=>b.leanZ))>.2&&Math.abs(mean(open.map(b=>b.leanZ)))<.01)
  const steps=Array.from({length:24},(_,i)=>edge.filter(({x})=>Math.floor((x-24)*2)===i).length)
  assert.ok(Math.min(...steps)<Math.max(...steps)*.4,`ragged: ${steps}`)
})

test('no mower comes near a wall or a post, and nothing grows inside them',()=>{
  const house:[number,number][]=[[26,26],[31,26],[31,31],[26,31]]
  const all=grow(tile(()=>GRASS,undefined,{walls:[['house',[house]]],props:[['lamp',34,3,34,0,1,'l']]} as unknown as Partial<Tile>))
  assert.ok(!all.some(({x,z})=>x>26&&x<31&&z>26&&z<31))
  const wall=all.filter(({x,z})=>z>27&&z<30&&x>31&&x<31.2),post=all.filter(({x,z})=>Math.hypot(x-34,z-34)<.3),open=all.filter(({x,z})=>x>32.5&&z<30)
  for(const near of [wall,post])assert.ok(near.length>8&&mean(near.map(b=>b.tall))>2*mean(open.map(b=>b.tall)),`${near.length}, ${mean(near.map(b=>b.tall))} m`)
  assert.ok(mean(wall.map(b=>b.leanX))>.1)
})

test('a path that the map draws up a bank is grass, and a gentle one stays a path',()=>{
  const slope=(cm:number)=>grow(tile(()=>PATH,x=>300+Math.max(0,Math.min(6,x-27))*cm)).filter(({x})=>x>28.5&&x<31.5)
  assert.equal(slope(12).length,0)
  const bank=slope(75)
  assert.ok(bank.length>800&&bank.every(b=>b.id===0&&Math.abs(b.east-.75)<.02))
})

test('a steep bank is as thick with grass as a lawn, but for a path up it',()=>{
  const side=(cm:number)=>grow(tile(()=>GRASS,(x,z)=>300+Math.max(0,Math.min(6,x-27))*cm)).filter(({x})=>x>28.5&&x<31.5)
  const level=side(0),steep=side(190),of=({x,z}:{x:number;z:number})=>wayUp(x,z,1.9,0)>TREAD*2.2
  const whole=steep.filter(of),same=level.filter(of)
  assert.ok(whole.length>1.5*same.length,`${whole.length} tufts, ${same.length} on the level`)
  assert.ok(mean(whole.map(b=>b.tall))>2*mean(same.map(b=>b.tall)))
  assert.ok(1.9>CLIMB&&steep.every(({x,z})=>wayUp(x,z,1.9,0)>=TREAD*.3))
})

test('a long bank is closed grass, with a path up it only here and there',()=>{
  // Stripes side by side on a bank looked like scratches on the picture.
  for(const [east,south] of [[1,0],[0,1],[.7,.7]] as const)for(const from of [-4000,-500,300,2500]){
    const paths:number[]=[]
    let on=false
    for(let s=0;s<1500;s+=.1){
      const under=wayUp(from-south*s,from+east*s,east,south)<TREAD
      if(under&&!on)paths.push(s)
      on=under
    }
    const apart=paths.slice(1).map((s,i)=>s-paths[i])
    assert.ok(paths.length<40&&apart.every(gap=>gap>12),`${paths.length} paths, ${Math.min(...apart).toFixed(1)} m apart`)
  }
})

test('rain rings only on paving and in the puddles of trodden earth',()=>{
  const corner=tile((x,z)=>x<30&&z<30?GRASS:PATH)
  assert.equal(holds(corner,40,40),1)
  assert.equal(holds(corner,20,20),0)
  assert.equal(holds(tile((x,z)=>Math.hypot(x-30,z-30)<1?GRASS:PATH),30,30),.5)
})

test('a lawn has clumps and seed heads among its leaves, the same ones every time',()=>{
  const t=tile(()=>GRASS),all=grow(t)
  assert.ok(all.length<=144*TUFTS)
  for(const sort of [LEAF,LONG,SEED])assert.ok(all.some(b=>b.sort===sort))
  assert.ok(all.filter(b=>b.sort===LEAF).length>all.length*.5)
  assert.deepEqual(grow(t),all)
})

test('what is drawn far away is a part of what is drawn close by',()=>{
  const {shape,index}=tuftShape()
  assert.equal(drawn(0),index.length)
  assert.ok(drawn(20)<drawn(0)&&drawn(40)<drawn(20)&&drawn(40)%3===0)
  assert.ok(Math.max(...index)<shape.length/3)
})

test('Three can write the shaders of the grass and of the ground below it',()=>{
  const street=tile((_,z)=>z<30?GRASS:PATH),{u}=calm(),kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),{u} as Parameters<typeof terrainKit>[2])
  const blades=createBlades(kit.shared,{},()=>never,()=>null),eye=new PerspectiveCamera(60,1.6)
  Object.assign(globalThis,{innerHeight:900,devicePixelRatio:1})
  eye.position.copy(new Vector3(28,4.6,28))
  for(let i=0;i<300;i++)blades.update(eye,new Map([['0_0',{tile:street}]]),46,'summer')
  const mesh=blades.group.children.find((o):o is Mesh=>o instanceof Mesh)
  assert.ok(mesh)
  assert.match(vertexOf(mesh),/way/)
  const ground=kit.create(street,0)
  assert.match(fragmentOf(ground),/groundLean/)
  // In winter the stalks stay.
  blades.update(eye,new Map([['0_0',{tile:street}]]),46,'winter')
  assert.ok(blades.group.visible)
  blades.dispose()
})

test('a cell of winter has the stalks that stand out of the snow, the same ones as in summer, and nothing else',()=>{
  const bank=tile((x,z)=>z<24?GRASS:x<20?PATH:3,(x)=>x>28?(x-28)*60:0)
  let few=0,all=0
  for(let i=0;i<4;i++)for(let k=0;k<4;k++){
    const cell=(winter:boolean)=>complete(swardSteps(bank,i,k,{paved:never,gone:never},[],undefined,2,winter)),summer=cell(false),winter=cell(true)
    const out=Array.from({length:summer.n},(_,j)=>j).filter(j=>outOfSnow(summer.kind[j*4+2],summer.kind[j*4]))
    for(const of of ['root','kind','way'] as const)assert.deepEqual(winter[of].slice(0,winter.n*4),Float32Array.from(out.flatMap(j=>[...summer[of].subarray(j*4,j*4+4)])),of)
    few+=winter.n;all+=summer.n
  }
  assert.ok(few>50&&few<all*.5,few+' of '+all)
})

test('no grass grows on the ground below the sea',()=>{
  const lawn=tile(()=>GRASS),{u}=calm(),kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),{u} as Parameters<typeof terrainKit>[2]),eye=new PerspectiveCamera(60,1.6)
  Object.assign(globalThis,{innerHeight:900,devicePixelRatio:1})
  eye.position.copy(new Vector3(28,4.6,28))
  const grown=[-100,100].map(sea=>{
    const blades=createBlades(kit.shared,{},()=>()=>false,()=>null,undefined,sea)
    for(let i=0;i<40;i++)blades.update(eye,new Map([['0_0',{tile:lawn}]]),46,'summer')
    const many=blades.group.children.length
    blades.dispose()
    return many
  })
  assert.ok(grown[0]>0)
  assert.equal(grown[1],0)
})

test('grass that begins on the way comes a little in each picture, and all at once only behind the loading cover',t=>{
  const lawn=tile(()=>GRASS),{u}=calm(),kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),{u} as Parameters<typeof terrainKit>[2])
  const blades=createBlades(kit.shared,{},()=>never,()=>null),eye=new PerspectiveCamera(60,1.6),here=new Map([['0_0',{tile:lawn}]]),none=new Map<string,{tile:typeof lawn}>()
  Object.assign(globalThis,{innerHeight:900,devicePixelRatio:1})
  // Each look at the clock takes a twentieth of a millisecond.
  let clock=0
  t.mock.method(performance,'now',()=>clock+=.05)
  const look=(x:number,active:typeof here,covered=false)=>{
    eye.position.set(x,2,96)
    const began=clock
    blades.update(eye,active,46,'summer',covered)
    return {took:clock-began,cells:blades.group.children.length}
  }
  const loaded=look(60,here,true).cells
  assert.ok(loaded>20,`${loaded} cells behind the cover`)
  // A train leaves the grass behind, rides where there is none, and comes back to it.
  let x=60
  for(;x<300;x+=2){clock+=33;look(x,none)}
  assert.equal(blades.group.children.length,0)
  for(;x>134;x-=2){clock+=33;look(x,none)}
  const first=look(x,here)
  assert.ok(first.took<60,`${first.took} ms in one picture`)
  assert.ok(first.cells<5,`${first.cells} cells in one picture`)
  for(let i=0;i<2000;i++){clock+=33;look(x,here)}
  const grown=blades.group.children.length
  assert.ok(grown>20,`${grown} cells in the end`)
  // A camera that a tool sets down elsewhere finds all of it in the second picture.
  const away=()=>{clock+=33;look(900,none);clock+=33}
  away()
  look(60,here)
  assert.ok(look(60,here).cells>20)
  // The eye falls from the sky so fast that a picture looks like a leap. It is still on the way.
  away()
  for(const height of [900,600,300,180,120,90,70]){
    clock+=33
    eye.position.set(60,height,96)
    const began=clock
    blades.update(eye,here,46,'summer')
    assert.ok(clock-began<60,`${clock-began} ms in one picture at ${height} m`)
  }
  blades.dispose()
})

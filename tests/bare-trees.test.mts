import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,InstancedMesh} from 'three'
import {property,uniform} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {bareTree,evergreen,formsOf,grainOf,habits} from '../web/town/flora/habits.js'
import {growWood} from '../web/town/flora/nursery.js'
import {grow} from '../web/town/flora/grow.js'
import {createFlora,type Plant} from '../web/town/flora/index.js'
import {bareReach,bareTrade} from '../web/town/flora/shader.js'
import {paintGrown} from '../web/town/flora/silhouette.js'
import {outline,profiles,species} from '../web/town/flora/trees.js'
import {valueOf} from './tsl-value.mjs'

// Ultra, where the trees of winter have every twig.
startGraphics(5)
const kinds=Object.keys(habits).map(Number)
let lines=0
const pen=new Proxy({},{get:(_,name)=>()=>{
  if(name==='lineTo')lines++
  return name==='createLinearGradient'?{addColorStop(){}}:undefined
},set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})

test('every kind has its own way to grow, and grows the same each time',()=>{
  assert.deepEqual(kinds.map(id=>species[id]),['birch','linden','pine','spruce','maple','oak','rowan','willow','cherry','street birch','street linden','street maple','street oak'])
  for(const id of [0,13]){
    const reach=(y:number)=>outline(profiles[id].width,habits[id].base,Math.min(1,y)),again=()=>grow(habits[id],reach,7).map(s=>[s.order,s.radii,s.points.map(p=>p.toArray())])
    assert.deepEqual(again(),again())
  }
})

test('every stem grows out of its parent and is no thicker',()=>{
  const id=species.indexOf('oak'),stems=grow(habits[id],y=>outline(profiles[id].width,habits[id].base,Math.min(1,y)),3)
  assert.ok(stems.length>3000,`${stems.length} stems`)
  for(const {parent,node,points,radii,order} of stems.slice(1)){
    assert.ok(parent&&parent.order===order-1)
    assert.deepEqual(points[0].toArray(),parent.points[node].toArray())
    assert.ok(radii[0]<=parent.radii[node]+1e-9)
    assert.ok(radii.every((r,i)=>r>0&&(!i||r<=radii[i-1]+1e-9)),'it only gets thinner towards the tip')
  }
})

test('bare crowns stay inside the reach that the map keeps clear of trams',()=>{
  const known=JSON.parse(readFileSync(new URL('../compiler/crowns.json',import.meta.url),'utf8')) as Record<string,number[]>
  for(const id of kinds){
    for(let form=0;form<formsOf(id,3);form++){
    const [tree]=bareTree(id,form),{position}=tree.attributes,{radius}=grainOf(tree),name=species[id]
    for(let i=0;i<position.count;i++){
      const y=position.getY(i),row=Math.min(19,Math.max(0,Math.floor(y*20))),far=Math.hypot(position.getX(i),position.getZ(i))
      assert.ok(y>=-.03&&y<=1.01,`${name} ends at ${y}`)
      // The trunk leans a little, and no list of crowns holds it.
      if(y<habits[id].base+.05||radius(i)>.004)continue
      assert.ok(far<=Math.max(...known[name].slice(Math.max(0,row-1),row+2))+.004,`${name} reaches ${far.toFixed(3)} at ${y.toFixed(2)}`)
    }
    }
  }
})

test('the copies for further away share their points and have far fewer triangles',()=>{
  for(const id of kinds){
    const [near,middle,far]=bareTree(id),count=(g:typeof near)=>(g.index?.count??0)/3
    assert.equal(middle.attributes.position,near.attributes.position)
    assert.equal(far.attributes.grain,near.attributes.grain)
    assert.ok(count(near)<470_000&&count(middle)<200_000&&count(far)<125_000,`${species[id]} ${[near,middle,far].map(count).join(' ')}`)
    assert.ok(count(far)<count(middle)*.75&&count(middle)<count(near))
    for(const g of [near,middle,far])assert.ok(Math.max(...Array.from(g.index!.array.subarray(0,60000)))<g.attributes.position.count)
  }
})

test('the picture of a tree far away has every twig of the tree nearby',()=>{
  const id=species.indexOf('street linden'),stems=growWood(id)
  const canvas=document.createElement('canvas').getContext('2d')
  assert.ok(canvas)
  lines=0
  paintGrown(canvas,id,0,'winter')
  const pieces=stems.reduce((sum,s)=>sum+s.points.length-1,0)
  assert.ok(lines>=pieces&&lines<pieces*1.2,`${lines} lines for ${pieces} pieces of wood`)
})

test('grown trees stand in for all others, and leaves come and go with the season',async()=>{
  const flora=createFlora(),city=new Group(),plants:Plant[]=Array.from({length:60},(_,i)=>[i*4,0,0,14,['street linden','birch','pine'][i%3],i*7])
  const tile=flora.makeTile(plants,0,true),meshes=tile.children as InstancedMesh[],grove=flora.grove
  assert.ok(grove)
  city.add(tile)
  assert.ok(meshes.every(m=>m.visible)&&!grove.visible)
  await flora.load('winter')
  flora.eye(0,0,135)
  assert.deepEqual(meshes.map(m=>m.visible),[false,false,false],'also the pines have needles of their own')
  assert.ok(grove.visible)
  // Every tree is drawn once, and once more on the layer that only throws shadows.
  const count=(shade:boolean)=>(grove.children as InstancedMesh[]).reduce((sum,m)=>sum+(m.visible&&m.castShadow===shade?m.count:0),0)
  const drawn=()=>{assert.equal(count(true),count(false));return count(false)}
  assert.ok((grove.children as InstancedMesh[]).every(m=>m.castShadow===(m.layers.mask===2)))
  const near=plants.filter(([x])=>x<=bareReach()+3).length
  assert.equal(drawn(),near)
  flora.eye(900,0,135)
  assert.equal(drawn(),0)
  flora.eye(0,0,135)
  assert.equal(drawn(),near)
  tile.userData.dispose()
  flora.eye(20,0,135)
  assert.equal(drawn(),0,'a tile that is gone takes its trees along')
  city.add(flora.makeTile(plants,0,true))
  await flora.load('spring')
  flora.eye(1,0,135)
  assert.equal(drawn(),plants.filter(([x])=>x<=bareReach()+4).length)
  const lime=(grove.children as InstancedMesh[]).find(m=>m.visible&&m.geometry===bareTree(13)[0])
  assert.ok(lime)
  const {twigs,wood}=lime.geometry.userData as {twigs:number;wood:number},shown=async(season:'summer'|'autumn'|'winter')=>{
    await flora.load(season)
    return [lime.geometry.drawRange.start,lime.geometry.drawRange.count]
  }
  const all=lime.geometry.index!.count
  assert.ok(twigs>0&&wood>twigs&&all>wood*1.5)
  assert.deepEqual(await shown('summer'),[twigs,all-twigs],'leaves hide the last twigs')
  assert.deepEqual(await shown('autumn'),[0,all])
  assert.deepEqual(await shown('winter'),[0,wood],'no leaves')
  flora.dispose()
})

test('a tree is there before the shader of its close copy is',async()=>{
  const flora=createFlora(),city=new Group(),plants:Plant[]=Array.from({length:12},(_,i)=>[i*4,0,0,14,'birch',i*7])
  city.add(flora.makeTile(plants,0,true))
  await flora.load('summer')
  const rings=(ring:number)=>(flora.grove!.children as InstancedMesh[]).filter(m=>m.visible&&m.geometry===bareTree(0,0)[ring]||m.visible&&[1,2].some(form=>m.geometry===bareTree(0,form)[ring])).reduce((sum,m)=>sum+m.count,0)
  let there=false
  const look=()=>{flora.eye(0,0,135,0,()=>there);return [rings(0),rings(1)]},[none,plain]=look()
  assert.equal(none,0,'the close copies wait')
  assert.deepEqual(look(),[0,plain],'nothing changes while they do')
  there=true
  const [close,rest]=look()
  assert.equal(close,plants.filter(([x])=>x<18).length)
  assert.equal(close+rest,plain,'every tree stands in one copy, before and after')
  flora.dispose()
})

test('a dense wood has a limit, and an avenue keeps every twig',async()=>{
  const flora=createFlora(),city=new Group(),wood:Plant[]=Array.from({length:900},(_,i)=>[i%30*5-75,0,Math.floor(i/30)*5-75,15,'birch',i*7])
  const avenue:Plant[]=Array.from({length:30},(_,i)=>[500+i%2*12,0,Math.floor(i/2)*9-65,14,'street linden',i*7])
  city.add(flora.makeTile(wood,0,true),flora.makeTile(avenue,0,true))
  await flora.load('winter')
  const drawn=(x:number)=>{
    flora.eye(x,0,135)
    const shown=(flora.grove!.children as InstancedMesh[]).filter(m=>m.visible)
    return {triangles:shown.reduce((sum,m)=>sum+m.count*m.geometry.drawRange.count/3,0),trees:shown.reduce((sum,m)=>sum+(m.castShadow?m.count:0),0)}
  }
  const inside=drawn(0)
  assert.ok(inside.triangles<5_600_000&&inside.trees>60,`${inside.trees} trees of ${inside.triangles} triangles`)
  assert.equal(drawn(506).trees,avenue.filter(([x,,z])=>Math.hypot(x-506,z)<=bareReach()+3).length)
  flora.dispose()
})

test('no flat picture stands around the trunk of a tree beside the eye, however dense the wood',()=>{
  const at=(name:string)=>property('float',name),phases=Array.from({length:21},(_,i)=>i/20*.999)
  // High goes down to 18 m in the park of Munkkiniemi. Both levels have their full reach in a street.
  for(const reach of [15,18.5,27.6,40,52,54,68]){
    const share=bareTrade({reach:uniform(reach)},at('phase'),at('away')),seen=(away:number,phase:number)=>valueOf(share,{away,phase})[0]
    for(const phase of phases){
      for(const away of [0,1.6,3,6])assert.equal(seen(away,phase),0,`the picture shows ${away} m away with a reach of ${reach} m`)
      assert.equal(seen(reach,phase),1,'nothing is left of the grown tree where it ends')
      // In a street all is as it was: 16 m to change in, and up to 12 m between neighbours.
      if(reach>=52)assert.ok(seen(reach-phase*12-16,phase)===0&&Math.abs(seen(reach-phase*12-8,phase)-.5)<1e-6)
    }
  }
})

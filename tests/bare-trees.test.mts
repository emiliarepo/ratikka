import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,InstancedMesh,Matrix4,PerspectiveCamera,Vector3} from 'three'
import {property,uniform} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {RINGS} from '../web/town/flora/timber.js'
import {bareTree,evergreen,formsOf,grainOf,habits} from '../web/town/flora/habits.js'
import {LIFTED,MOST,growTree,growWood,paintTree} from '../web/town/flora/nursery.js'
import {grow} from '../web/town/flora/grow.js'
import {createFlora,type Plant} from '../web/town/flora/index.js'
import {bareReach,bareTrade} from '../web/town/flora/shader.js'
import {ACROSS,HIGH,SIDES} from '../web/town/flora/portrait.js'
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
    for(let form=0;form<formsOf(id,MOST);form++){
    const [tree]=bareTree(id,form),{position}=tree.attributes,{radius}=grainOf(tree),name=species[id]
    for(let i=0;i<position.count;i++){
      const y=position.getY(i),row=Math.min(19,Math.max(0,Math.floor(y*20))),far=Math.hypot(position.getX(i),position.getZ(i))
      assert.ok(y>=-.08&&y<=1.01,`${name} ends at ${y}`)
      // The trunk leans a little, and no list of crowns holds it.
      if(y<habits[id].base+.05||radius(i)>.004)continue
      assert.ok(far<=Math.max(...known[name].slice(Math.max(0,row-1),row+2))+.004,`${name} reaches ${far.toFixed(3)} at ${y.toFixed(2)}`)
    }
    }
  }
})

test('a trunk goes a metre into the ground, and no thick stem ends as an open pipe',()=>{
  for(const id of kinds){
    const {position,rings}=growTree(id),low=position.reduce((least,v,i)=>i%4===1?Math.min(least,v):least,0)/32767
    assert.ok(low*15<-.8,`${species[id]} ends ${(low*15).toFixed(2)} m below the ground`)
    // Every edge of round wood that only one triangle has lies in the ground or inside another stem, never around the end of a trunk.
    const {index,twigs,wood}=rings[0],trunk=growWood(id)[0],end=trunk.points[trunk.points.length-1],thick=trunk.radii[trunk.radii.length-1]
    if(thick<.004)continue
    let over=0
    for(let i=twigs;i<wood;i++){
      const [x,y,z]=[0,1,2].map(k=>position[index[i]*4+k]/32767)
      if(Math.hypot(x-end.x,y-end.y,z-end.z)<thick*.6&&Math.hypot(x-end.x,y-end.y,z-end.z)>thick*.3)over++
    }
    assert.ok(over>=32,`${species[id]} is open where it divides`)
  }
})

test('a lime or maple of a street is as wide as another one, with its low boughs gone over the road and small gaps in its crown',()=>{
  for(const id of [1,7]){
    const wide=(form:number,low:number,high:number,road=false)=>{
      let most=0
      for(const {points,order} of growWood(id,form))if(order)for(const {x,y,z} of points)if(y>=low&&y<high&&(!road||x<-Math.abs(z)))most=Math.max(most,Math.hypot(x,z))
      return most
    }
    for(let form=LIFTED;form<MOST;form++){
      assert.ok(wide(form,.4,.8)>wide(0,.4,.8)*.85,`${species[id]} ${form} is ${wide(form,.4,.8).toFixed(3)} wide`)
      assert.ok(wide(form,.1,.3,true)<wide(0,.1,.3)*.5,`${species[id]} ${form} hangs over the road`)
    }
    // Only Ultra has more leaves.
    const [deep,plain]=[true,false].map(more=>growTree(id,0,more).rings.map(({index})=>index.length))
    assert.ok(deep[1]>plain[1]*1.15,`${deep[1]} ${plain[1]}`)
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

const lime=species.indexOf('street linden'),share=(body:Uint8Array,side:number,from=0,to=1)=>{
  let sum=0
  for(let q=Math.floor(HIGH*from);q<HIGH*to;q++)for(let p=0;p<ACROSS;p++)sum+=body[((side*HIGH+q)*ACROSS+p)*4+3]/255
  return sum/ACROSS
}
test('every corner that a copy draws looks somewhere, or its place in the map of the sun is no number and a whole leaf is sunlit in the shade',()=>{
  for(const id of [0,1,2,7])for(const deep of [false,true]){
    const {normal,rings}=growTree(id,0,deep)
    for(const [ring,{index}] of rings.entries()){
      let blind=0
      for(const i of index)if(Math.hypot(normal[i*4],normal[i*4+1],normal[i*4+2])<90)blind++
      assert.equal(blind,0,`kind ${id}, copy ${ring}`)
    }
  }
})

test('the crown of a lime is closed in June, with a lit top and a deep shade inside',()=>{
  const tree=growTree(lime),june=paintTree(tree,lime,'summer'),bare=paintTree(tree,lime,'winter')
  for(let side=0;side<SIDES;side++){
    assert.ok(share(june.body,side,.35,.95)>share(bare.body,side,.35,.95)*2,'leaves cover what twigs leave open')
    assert.ok(share(june.body,side,.05,.25)>1,'it has a trunk')
  }
  // The light from above, from the top of the crown to its foot.
  const light=(from:number,to:number)=>{
    let sum=0,n=0
    for(let q=Math.floor(HIGH*from);q<HIGH*to;q++)for(let p=0;p<ACROSS;p++){
      const i=(q*ACROSS+p)*4
      if(june.body[i+3]<255||june.body[i+2]<200)continue
      sum+=june.body[i]/255+(june.light[i+1]/255-.5)*4*.6;n++
    }
    return sum/n
  }
  assert.ok(light(.8,.95)>light(.35,.5)*1.55,`${light(.8,.95)} on top, ${light(.35,.5)} below`)
})
test('snow lies on the upper side of bare twigs far away, and a crown is no ball of blossom',()=>{
  for(const id of [0,lime]){
    const {body}=paintTree(growTree(id),id,'winter')
    let white=0,all=0
    for(let q=Math.floor(HIGH*.45);q<HIGH*.95;q++)for(let p=0;p<ACROSS;p++){
      const i=(q*ACROSS+p)*4,there=body[i+3]
      white+=body[i+2]*there/255;all+=there
    }
    assert.ok(white>all*.05&&white<all*.45,`${species[id]} is white on ${(white/all).toFixed(2)} of its twigs`)
  }
})
test('every form of a lime has an outline of its own',()=>{
  const wide=(form:number)=>{
    const {body}=paintTree(growTree(lime,form),lime,'summer')
    return Array.from({length:10},(_,k)=>share(body,0,.3+k*.07,.37+k*.07))
  }
  const forms=Array.from({length:formsOf(lime,4)},(_,form)=>wide(form))
  for(const [i,a] of forms.entries())for(const b of forms.slice(i+1))assert.ok(a.reduce((sum,v,k)=>sum+Math.abs(v-b[k]),0)>a.reduce((sum,v)=>sum+v,0)*.06)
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
  const near13=(grove.children as InstancedMesh[]).find(m=>m.visible&&m.geometry===bareTree(13)[1])
  assert.ok(near13)
  const {twigs,wood}=near13.geometry.userData as {twigs:number;wood:number},shown=async(season:'summer'|'autumn'|'winter')=>{
    await flora.load(season)
    return [near13.geometry.drawRange.start,near13.geometry.drawRange.count]
  }
  const all=near13.geometry.index!.count
  assert.ok(twigs>0&&wood>twigs&&all>wood*1.5)
  assert.deepEqual(await shown('summer'),[twigs,all-twigs],'leaves hide the last twigs')
  assert.deepEqual(await shown('autumn'),[0,all])
  assert.deepEqual(await shown('winter'),[0,wood],'no leaves')
  flora.dispose()
})

test('no green picture hangs among bare trees while those of winter are on their way',async()=>{
  const flora=createFlora(),plants:Plant[]=[[0,0,0,14,'birch',1],[9,0,0,14,'street linden',2]]
  const flat=()=>(flora.makeTile(plants,2,true).children as InstancedMesh[]).filter(m=>m.visible)
  await flora.load('summer')
  const [picture]=flat()
  const winter=flora.load('winter')
  // A tile that comes in now, and one that hung there before.
  const [early]=flat()
  assert.notEqual(early.material,picture.material,'the sheet stands in')
  assert.ok(!picture.visible,'and the crown of summer goes')
  await winter
  assert.ok(picture.visible)
  assert.equal(flat()[0].material,picture.material)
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
  assert.equal(close,plants.filter(([x])=>x<RINGS[1]).length)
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

test('a picture has only the trees that its camera sees, and panes have a light copy of them all',async()=>{
  const flora=createFlora(),city=new Group(),plants:Plant[]=Array.from({length:36},(_,i)=>[30*Math.cos(i/18*Math.PI),0,30*Math.sin(i/18*Math.PI),14,'birch',i*7])
  city.add(flora.makeTile(plants,0,true))
  await flora.load('summer')
  flora.eye(0,0,135)
  const meshes=()=>(flora.grove!.children as InstancedMesh[]).filter(m=>m.visible&&!m.castShadow),count=()=>meshes().reduce((sum,m)=>sum+m.count,0)
  const camera=new PerspectiveCamera(50,1.6,.1,4000),at=new Matrix4(),place=new Vector3()
  for(const turn of [0,1.3,3]){
    camera.position.set(0,2,0)
    camera.rotation.set(0,turn,0)
    camera.updateMatrixWorld()
    const seen=flora.seen(camera,()=>meshes().flatMap(m=>Array.from({length:m.count},(_,i)=>{
      m.getMatrixAt(i,at)
      return place.setFromMatrixPosition(at).applyMatrix4(camera.matrixWorldInverse).clone()
    })))
    assert.ok(seen.length>5&&seen.length<20,`${seen.length} of 36 trees`)
    assert.ok(seen.every(({z})=>z<8),'none stands far behind the eye')
    const wide=Math.tan(25*Math.PI/180)*1.6,ahead=plants.filter(([x,,z])=>{
      const {x:a,z:b}=new Vector3(x,0,z).applyMatrix4(camera.matrixWorldInverse)
      return b<0&&Math.abs(a)<-b*wide
    })
    for(const [x,,z] of ahead){
      const own=new Vector3(x,0,z).applyMatrix4(camera.matrixWorldInverse)
      assert.ok(seen.some(p=>Math.hypot(p.x-own.x,p.z-own.z)<.01),'every tree in the picture is drawn')
    }
    assert.equal(count(),36,'any other view has them all')
  }
  const panes=flora.glimpse!.children as InstancedMesh[],eye=new PerspectiveCamera()
  assert.equal(panes.reduce((sum,m)=>sum+(m.visible?m.count:0),0),36)
  assert.ok(panes.every(m=>!m.layers.test(eye.layers)&&!m.castShadow),'the picture itself leaves them out')
  for(const m of panes)if(m.visible&&m.count>1){
    const sides=Array.from({length:m.count},(_,i)=>{m.getMatrixAt(i,at);return Math.atan2(at.elements[14],at.elements[12])})
    const apart=sides.map(a=>Math.abs(Math.atan2(Math.sin(a-sides[0]),Math.cos(a-sides[0]))))
    assert.ok(Math.max(...apart)<Math.PI/4+1e-6,'trees of one copy stand on one side of the eye')
  }
  const size=(all:readonly InstancedMesh[])=>all.reduce((sum,m)=>sum+m.count*m.geometry.drawRange.count,0)
  const each=size(panes)/3/36
  assert.ok(each<40_000&&size(panes)<size(meshes()),`${Math.round(each)} triangles for a tree in a pane, ${Math.round(size(meshes())/3/36)} in the picture`)
  flora.dispose()
})

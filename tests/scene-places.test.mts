import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setPieceSites} from '../web/life/encounters/setpieces.js'
import {faults,out,shows,spaces,unseen,type Patch} from '../qa/scene_places.mjs'

// The ground around every scene, cut from the published city by qa/scene_places.mjs.
const patches=new Map((JSON.parse(readFileSync(out,'utf8')) as Patch[]).map(p=>[p.id,p])),room=spaces()
const again='. After moving a scene run node qa/scene_places.mjs CITY'

test('every staged street scene stands on open ground or water with room for its whole cast',()=>{
  for(const site of setPieceSites){
    const patch=patches.get(site.id),space=room.get(site.id)
    assert.ok(patch&&space,site.id+' has no ground'+again)
    assert.deepEqual([patch.x,patch.y,patch.z,patch.yaw],[site.x,site.y,site.z,site.yaw],site.id+' has moved'+again)
    assert.deepEqual(faults(space,!!site.water,patch),[],site.id+again)
  }
})

test('a scene in a house, in the air, on a walking route or by the rails is found',()=>{
  const patch=patches.get('wedding-queue'),space=room.get('wedding-queue')
  assert.ok(patch&&space)
  const {kinds,heights}=patch
  for(const [change,want] of [
    [{kinds:'#'.repeat(kinds.length)},'a building'],
    [{heights:heights.map(h=>h-140)},'ground that is higher or lower'],
    [{ways:[...patch.ways,[-9,0,9,0]]},'a walking route'],
    [{rails:[...patch.rails,[0,0]]},'a tram track'],
    [{things:[...patch.things,[0,0,1]]},'a tree or street furniture'],
    [{kinds:'~'.repeat(kinds.length)},'water']
  ] as [Partial<Patch>,string][])assert.ok(faults(space,false,{...patch,...change}).includes(want),want)
})

test('every light show has its whole audience on open ground, in full view of those who walk past',()=>{
  assert.equal(shows.length,10)
  for(const show of shows){
    const patch=patches.get(show.name)
    assert.ok(patch,show.name+' has no ground'+again)
    assert.deepEqual([patch.x,patch.y,patch.z,patch.yaw],[show.x,show.y,show.z,show.yaw],show.name+' has moved'+again)
    assert.deepEqual(unseen(show.depth,patch),[],show.name+again)
  }
})

test('an audience on a road, behind a fence or down a bank is found',()=>{
  const show=shows.find(s=>s.name==='tide'),patch=patches.get('tide')
  assert.ok(show&&patch)
  const {depth}=show,{from,size,kinds,heights}=patch,row=(n:number)=>from[1]+Math.floor(n/size[0])
  for(const [change,want] of [
    [{kinds:'!'.repeat(kinds.length)},'somebody without open ground'],
    [{fences:[[-9,depth+1,9,depth+1,.75]]},'a fence that hides their feet'],
    [{heights:heights.map((h,n)=>row(n)>depth+2?h+150:h)},'ground that hides their feet'],
    [{ways:[[-9,depth,9,depth]]},'a walking route']
  ] as [Partial<Patch>,string][])assert.ok(unseen(depth,{...patch,...change}).includes(want),want)
})

test('staged scenes that can play at the same time keep apart',()=>{
  for(const [i,a] of setPieceSites.entries())for(const b of setPieceSites.slice(i+1)){
    const together=!a.gate.seasons||!b.gate.seasons||a.gate.seasons.some(s=>b.gate.seasons!.includes(s))
    if(together)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>20,`${a.id} and ${b.id}`)
  }
})

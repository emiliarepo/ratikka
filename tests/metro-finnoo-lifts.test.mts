import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Raycaster,Vector3} from 'three'
import {advanceWalkSupport} from '../web/stations/parts/access/walk-surface.js'
import {gradeGround} from '../web/stations/metro/finnoo/ground.js'
import {liftFan} from '../web/stations/metro/finnoo/lift-fan.js'
import {createFinnooWest} from '../web/stations/metro/finnoo/west.js'
import type {Tile} from '../web/town/ground/spatial.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'2000107',fi:'Finnoo',sv:'Finno',entrances:[],platform:[
  [-13041.1799,-35.7,1864.996],[-12958.9599,-35.7,1828.3917],
  [-12964.574,-35.7,1815.436],[-13046.9339,-35.7,1851.7243],
]}

test('the C lifts share one centre, one radius and one pitch',()=>{
  const {cars,centre:[x,z],plan}=liftFan([3,-7],.4)
  const angles=cars.map(({centre:[u,v]})=>Math.atan2(v-z,u-x))
  for(const [i,{centre:[u,v],facing:[a,b]}] of cars.entries()){
    const r=Math.hypot(u-x,v-z)
    assert.ok(Math.abs(r-8.6)<1e-9)
    assert.ok(Math.abs((x-u)*a+(z-v)*b-r)<1e-9,'the door faces the middle')
    if(i)assert.ok(Math.abs(angles[i-1]-angles[i]-27*Math.PI/180)<1e-9)
  }
  for(const [i,[u,v]] of plan.entries()){
    const [a,b]=plan[(i+1)%plan.length]
    assert.ok(Math.hypot(a-u,b-v)>.01,'no doubled corner')
  }
})

test('both Meritie cars open towards the hall in use on each floor',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  const {contact,meritie:{hall,A,B,cars,shaft}}=scene
  for(const v of cars){
    const [x,,z]=hall.world(shaft,B,v),p={x,y:B,z,bearing:0,pitch:0}
    const at=():Point=>[p.x,p.y,p.z]
    for(const [y,side] of [[B,-1],[A,1],[B,-1]] as const){
      if(p.y!==y){
        assert.ok(contact.interaction!(at(),true)?.handled)
        for(let i=0;i<300;i++)advanceWalkSupport(contact,p,1/30)
      }
      assert.equal(p.y,y)
      scene.group.updateMatrixWorld(true)
      for(const w of [-.5,0,.5])for(const h of [.12,1.1,1.6,2.1]){
        const eye=new Vector3(...hall.world(shaft,y+h,v+w))
        const look=(s:number)=>new Raycaster(eye,new Vector3(s*hall.dx,0,s*hall.dz),0,3).intersectObject(scene.group)
        assert.equal(look(side).length,0,'open towards the hall')
        assert.ok(look(-side).length>0,'closed towards the shaft')
      }
    }
  }
})

test('banked ground meets the paving, keeps its fall and leaves the river alone',()=>{
  const h=new Int16Array(193**2).fill(200)
  for(let k=0;k<193;k++)h[k*193+50]=-160
  const tile:Tile={version:1,key:'0_0',i:0,k:0,x:0,z:0,factor:1,dim:194,h,ground:new Uint8Array(194**2),
    blocked:new Uint8Array(4657),edgePixels:null,props:[],plants:[[82,2,65,5,'birch',1]],buildings:[],walls:[]}
  const pad={outline:[[60,60],[80,60],[80,70],[60,70]] as [number,number][],height:3.4,slope:.25}
  const graded=gradeGround(tile,[pad])
  const y=(x:number,z:number)=>graded.h[z*193+x]
  assert.equal(y(70,65),340)
  assert.equal(y(84,65),240)
  assert.equal(y(90,65),200)
  assert.equal(y(50,65),-160)
  assert.equal(graded.plants[0][1],2.9)
  assert.equal(tile.h[65*193+70],200,'the packed tile is untouched')
  assert.equal(gradeGround({...tile,x:1920},[pad]).h,tile.h)
})

test('overlapping banks reach the same dry samples across the tile edge in either order',()=>{
  const h=new Int16Array(193**2).fill(100)
  h[192]=99
  const tile:Tile={version:1,key:'-1_0',i:-1,k:0,x:-192,z:0,factor:1,dim:194,h,ground:new Uint8Array(194**2),
    blocked:new Uint8Array(4657),edgePixels:null,props:[],plants:[],buildings:[],walls:[]}
  const pad={outline:[[1,0],[4,0],[4,3],[1,3]] as [number,number][],height:2.26,slope:.25}
  const other={...pad,height:1.75,slope:.1}
  const graded=gradeGround(tile,[pad,other],1)
  assert.deepEqual(graded.h,gradeGround(tile,[other,pad],1).h)
  assert.equal(graded.h[192],99)
  assert.equal(graded.h[193+192],201)
  assert.equal(graded.h[193+186],105)
  assert.equal(graded.h[193+185],100)
})

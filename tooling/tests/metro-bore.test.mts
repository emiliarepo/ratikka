import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import * as T from 'three'
import {createBores} from '../web/metro/bore/index.js'
import {alignment,type Direction} from '../web/metro/bore/alignment.js'
import {createM300} from '../web/metro/m300/index.js'
import type {Station} from '../web/metro/stations/index.js'

test('both railheads continue through an open island and the bore closes beyond it',()=>{
  const station:Station={id:'a',fi:'a',sv:'a',entrances:[],platform:[[10,1.1,-1.68],[130,1.1,-1.68],[130,1.1,-21],[10,1.1,-21]]}
  const route:Direction={id:0,points:[[0,-100,0,0],[400,300,0,0]],stops:[{station:'a',s:170}]}
  const bore=createBores([route],[station],'light')
  bore.group.updateMatrixWorld()
  const ray=new T.Raycaster()
  function distance(x:number,y:number,z:number,dy:number,dz:number){
    ray.set(new T.Vector3(x,y,z),new T.Vector3(0,dy,dz))
    return ray.intersectObject(bore.group)[0]?.distance??Infinity
  }
  for(const x of [0,9.98,10.02,65,129.98,130.02,150]){
    for(const z of [-.762,.762])assert.ok(Math.abs(distance(x,2,z,-1,0)-2)<.005)
    for(const side of [-1,1]){
      const wall=distance(x,2,0,0,side)
      if(x>10&&x<130)assert.equal(wall,Infinity)
      else assert.ok(wall>1.6&&wall<3.1)
    }
  }
  bore.update({x:0,y:30,z:0})
  assert.ok(bore.group.children.every(c=>!c.visible))
  bore.update({x:0,y:2,z:0})
  assert.ok(bore.group.children.some(c=>c.visible))
  bore.dispose()
  assert.equal(bore.group.children.length,0)
})

const pack='.local/metro/metro.rc'
test('the M300 body clears the fitted bores and portal throats on both tracks',{skip:!existsSync(pack)},()=>{
  const {directions,stations}:{directions:Direction[];stations:Station[]}=JSON.parse(gunzipSync(readFileSync(pack)).toString())
  const bore=createBores(directions,stations,'high'),train=createM300()
  const geometry:T.BufferGeometry[]=[]
  bore.group.traverse(obj=>{
    if(obj instanceof T.Mesh){
      obj.geometry.computeBoundingSphere()
      geometry.push(obj.geometry)
    }
  })
  // Each car uses the same bogie spacing. Sweep the leading body's full rectangular
  // envelope with its real cantilever beyond the bogies, including both gangway ends.
  const body=train.group.children[3]
  const envelope=new T.Box3(new T.Vector3(-1.6,.23,-11.06),new T.Vector3(1.6,3.7,11.06))
  const inverse=new T.Matrix4(),triangle=new T.Triangle()
  for(const direction of directions){
    const track=alignment(direction,stations)
    const route={pose:(s:number)=>({...track.pose(s),tx:0,tz:0})}
    for(let s=12;s<track.end-12;s+=1){
      train.update(route,s-33.11)
      body.updateMatrix()
      inverse.copy(body.matrix).invert()
      for(const mesh of geometry){
        if(mesh.boundingSphere!.distanceToPoint(body.position)>12)continue
        const vertex=mesh.getAttribute('position'),index=mesh.getIndex()!
        for(let i=0;i<index.count;i+=3){
          triangle.a.fromBufferAttribute(vertex,index.getX(i))
          if(triangle.a.distanceToSquared(body.position)>18**2)continue
          triangle.b.fromBufferAttribute(vertex,index.getX(i+1))
          triangle.c.fromBufferAttribute(vertex,index.getX(i+2))
          triangle.a.applyMatrix4(inverse)
          triangle.b.applyMatrix4(inverse)
          triangle.c.applyMatrix4(inverse)
          if(envelope.intersectsTriangle(triangle))assert.fail(`track ${direction.id}, ${s} m, ${triangle.a.toArray()}`)
        }
      }
    }
  }
  train.dispose()
  bore.dispose()
})

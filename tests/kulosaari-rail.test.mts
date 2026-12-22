import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Ray,Triangle,Vector3} from 'three'
import {list,numbers,record} from '../web/core/rc.js'
import {createMetrosilta} from '../web/town/bridges/metro/index.js'
import {alignment} from '../web/stations/tunnel/alignment.js'

function pack(name:string):unknown{
  const path=new URL('../web/city/'+name+'.rc',import.meta.url)
  return existsSync(path)?JSON.parse(gunzipSync(readFileSync(path)).toString()):null
}
const metro=pack('metro'),paths=pack('paths')
const ready=record(metro)&&list(metro.stations)&&metro.stations.length===8&&record(paths)&&paths.metrosilta

// Bin the actual rendered triangles so the half-metre sweep can check
// every railhead and the space above it in a single pass.
function section(root:Group){
  const bins=new Map<number,Triangle[]>()
  for(const mesh of root.children){
    assert.ok(mesh instanceof Mesh)
    const {index,attributes:{position}}=mesh.geometry
    assert.ok(index&&position.array.every(Number.isFinite))
    const vertex=(i:number)=>new Vector3().fromBufferAttribute(position,index.getX(i))
    for(let i=0;i<index.count;i+=3){
      const tri=new Triangle(vertex(i),vertex(i+1),vertex(i+2))
      const {a,b,c}=tri
      for(let x=Math.floor(Math.min(a.x,b.x,c.x));x<=Math.max(a.x,b.x,c.x);x++){
        if(!bins.has(x))bins.set(x,[])
        bins.get(x)!.push(tri)
      }
    }
  }
  const up=new Ray(new Vector3(),new Vector3(0,1,0)),hit=new Vector3()
  return (x:number,y:number,z:number)=>{
    up.origin.set(x,y,z)
    let h=Infinity
    for(const {a,b,c} of bins.get(Math.floor(x))??[]){
      if(up.intersectTriangle(a,b,c,false,hit))h=Math.min(h,hit.y-y)
    }
    return h
  }
}

test('Kulosaari rail contact, bore clearance and open tail road',{skip:!ready},()=>{
  assert.ok(record(paths)&&record(metro)&&list(metro.directions))
  const directions=metro.directions.map((d,i)=>{
    assert.ok(record(d)&&list(d.points)&&numbers(d.underpass)&&numbers(d.bridge)&&(i===0||i===1))
    const points=d.points.map((p):[number,number,number,number]=>{
      assert.ok(numbers(p)&&p.length===4)
      return [p[0],p[1],p[2],p[3]]
    })
    return {points,id:i,underpass:[d.underpass[0],d.underpass[1]] as const,bridge:[d.bridge[0],d.bridge[1]]} as const
  })
  const closed=createMetrosilta(new Group(),paths.metrosilta,true,directions.map(({id,points})=>({id,points})))
  assert.equal(closed?.terrainCut?.(13*192,-1920,192),'')
  const root=new Group()
  const model=createMetrosilta(root,paths.metrosilta,true,directions)
  assert.ok(model?.terrainCut)
  for(const x of [13,14])assert.ok(model.terrainCut(x*192,-1920,192))
  assert.equal(model.terrainCut(15*192,-1920,192),'')
  const height=section(root)
  const tile=pack('tiles/13_-10')
  const next=pack('tiles/14_-10')
  assert.ok(record(tile)&&record(next)&&typeof tile.h==='string'&&typeof next.h==='string')
  const road=[Buffer.from(tile.h,'base64'),Buffer.from(next.h,'base64')]
  for(const d of directions){
    const {pose,end}=alignment({...d,stops:[]},[])
    const sign=1-2*d.id,start=d.underpass[d.id],limit=d.id?start:end-start
    for(let u=-30;u<limit;u+=.5){
      const s=start+sign*u,p=pose(s),a=pose(s-1),b=pose(s+1)
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
      for(const r of [-.76,.76]){
        const h=height(p.x-r*dz/len,p.y-.04,p.z+r*dx/len)
        assert.ok(Math.abs(h-.04)<.003,JSON.stringify({id:d.id,u,r,h}))
      }
      for(const r of [-1.7,0,1.7]){
        const h=height(p.x-r*dz/len,p.y+.25,p.z+r*dx/len)+.25
        assert.ok(h>=4.26,JSON.stringify({id:d.id,u,r,h}))
        if(u>2&&u<37)assert.ok(h<4.4)
      }
      // Keep the crossing, including the north wall, below the packed road.
      if(u>=10&&u<=35){
        for(let r=-2.5;r<=2.5;r+=.25){
          const x=p.x-r*dz/len,z=p.z+r*dx/len
          const index=Math.floor(x/192)-13
          const i=Math.round(x)-(13+index)*192,k=Math.round(z)+1920
          const ground=road[index].readInt16LE(2*(i+k*193))*.01
          assert.ok(ground>8.3&&height(x,ground,z)===Infinity,JSON.stringify({x,z,ground}))
        }
      }
      if(s>d.bridge[0]+8&&s<d.bridge[1]-8){
        const h=height(p.x,p.y-5,p.z)
        assert.ok(h>4&&h<4.2)
      }
    }
  }
})

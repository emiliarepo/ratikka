import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {FrontSide,InstancedMesh,Mesh,Vector3,type Group,type Material} from 'three'
import {createRata} from '../web/stations/rail/index.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'

type Point=[x:number,y:number,z:number]
/** Where a wall cuts a cross-section, across and up, and the side it shows when it has only one. */
type Edge=[r0:number,h0:number,r1:number,h1:number,facing?:[r:number,h:number]]
const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const skip=!existsSync(city+'/paths.rc')&&'No local city'

/** Slice all that stands still where it crosses the plane at `eye`, 16 m to either side. */
function slice(group:Group,eye:Point,tx:number,tz:number){
  const edges:Edge[]=[],v=[new Vector3(),new Vector3(),new Vector3()]
  group.traverseVisible(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh)return
    const {index,attributes:{position}}=o.geometry,one=(o.material as Material).side===FrontSide
    const count=index?index.count:position.count
    for(let i=0;i<count;i+=3){
      const p=v.map((q,k)=>{
        q.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld)
        const x=q.x-eye[0],z=q.z-eye[2]
        return [x*-tz+z*tx,q.y-eye[1],x*tx+z*tz] as const
      })
      if(p.every(q=>q[2]>0)||p.every(q=>q[2]<=0)||p.every(q=>Math.abs(q[0])>16))continue
      const cut:[number,number][]=[]
      for(let k=0;k<3;k++){
        const a=p[k],b=p[(k+1)%3]
        if(a[2]>0===b[2]>0)continue
        const u=a[2]/(a[2]-b[2])
        cut.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u])
      }
      const [a,b,c]=p,e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
      // Across, up and along make a left-handed frame, so the normal turns round.
      edges.push([...cut[0],...cut[1],...one?[[-(e[1]*f[2]-e[2]*f[1]),-(e[2]*f[0]-e[0]*f[2])] as [number,number]]:[]] as Edge)
    }
  })
  return edges
}
function stopped(edges:readonly Edge[],r:number,h:number,dr:number,dh:number){
  return edges.some(([a,b,c,d,facing])=>{
    const er=c-a,eh=d-b,det=dr*eh-dh*er
    if(!det||facing&&facing[0]*dr+facing[1]*dh>=0)return false
    const t=((a-r)*eh-(b-h)*er)/det,u=((a-r)*dh-(b-h)*dr)/det
    return t>0&&u>=-1e-6&&u<=1+1e-6
  })
}

test('from beside the track no sky shows over the white ceiling of the airport stations',{skip},()=>{
  const paths=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString()) as {rata:{airportTunnel?:{airport:Point[],aviapolis:Point[]}}}
  const halls=paths.rata.airportTunnel
  assert.ok(halls)
  withStationCanvas(()=>{
    for(const [name,points] of Object.entries({Lentoasema:halls.airport,Aviapolis:halls.aviapolis})){
      const first=points[0],last=points.at(-1)!,middle=points[Math.floor(points.length/2)],rata=createRata(paths,true)
      assert.ok(rata)
      rata.update({clock:43200,night:0,time:1},{x:(first[0]+last[0])/2,y:middle[1]+2,z:(first[2]+last[2])/2})
      rata.group.updateMatrixWorld(true)
      const open:string[]=[],BITS=20
      for(let n=0;n<BITS;n++){
        const place=(n+.37)/BITS*(points.length-1),i=Math.floor(place),u=place-i,[a,b]=[points[i],points[i+1]]
        const l=Math.hypot(b[0]-a[0],b[2]-a[2]),tx=(b[0]-a[0])/l,tz=(b[2]-a[2])/l
        const edges=slice(rata.group,[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u],tx,tz)
        // The floor is below every eye, so a look down proves that the slice faces the right way.
        assert.ok(stopped(edges,0,2,.1,-1),`${name} has a floor`)
        for(const side of [-1,1])for(const [r,h] of [[10,1.8],[9,2.7],[7.5,3.2]])for(let over=-7;over<=7;over+=.25)
          if(!stopped(edges,side*r,h,over-side*r,17-h))open.push(`from ${side*r},${h} to ${over} at ${place.toFixed(2)}`)
      }
      assert.deepEqual(open.slice(0,8),[],`${name} is open in ${open.length} looks`)
      rata.dispose()
    }
  })
})

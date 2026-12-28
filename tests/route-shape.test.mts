import test from 'node:test'
import assert from 'node:assert/strict'
import {Column,Route,angle,type Point} from '../web/core/route.js'

const bend=(n:number,turn:number)=>{
  const points:Point[]=[[0,0,0]]
  for(let i=1;i<n;i++){
    const [x,,z]=points[i-1],h=Math.sin(i/40)*turn
    points.push([x+Math.sin(h),Math.sin(i/90)*5,z-Math.cos(h)])
  }
  return new Route('t',{length:n-1,first:0,last:n-1,points,speed:points.map(()=>10),stops:[]})
}
/** The same values, measured along the whole route at once. */
function whole({points:survey,step}:Route){
  const points=[...survey],end=points.length-1,around=(i:number,n:number)=>[Math.max(0,i-n),Math.min(end,i+n)] as const
  const bearings=points.map((_,i)=>{const [a,b]=around(i,2);return Math.atan2(points[b][0]-points[a][0],-(points[b][2]-points[a][2]))})
  return points.map((_,i)=>{
    const [a,b]=around(i,2),[c,d]=around(i,3)
    return [bearings[i],(points[b][1]-points[a][1])/((b-a)*step),angle(bearings[c],bearings[d])/((d-c)*step)]
  })
}
const check=(route:Route,from=0)=>whole(route).slice(0,-1).forEach(([bearing,grade,curvature],i)=>{
  if(i<from)return
  const p=route.pose(i)
  assert.deepEqual([p.bearing,p.grade,p.curvature,route.curve(i)],[bearing,grade,curvature,curvature],'point '+i)
})

test('a route has the same shape at the joints of its pieces and at its ends',()=>{
  for(const n of [2,5,256,257,258,513,1000])check(bend(n,1))
})
test('a route is measured again after others have taken its place',()=>{
  const first=bend(600,1)
  check(first)
  const long=bend(300_000,.2)
  for(let s=0;s<long.length;s+=200)long.pose(s)
  check(first)
  check(long,299_000)
})
test('limitAt matches pose().limit everywhere along a route',()=>{
  const r=bend(200,.5)
  Object.assign(r,{speed:Column.of([...r.points].map((_,i)=>5+(i%17)))})
  for(const s of [-5,0,.4,1,55.5,198.9,199,250])assert.equal(r.limitAt(s),r.pose(s).limit)
})

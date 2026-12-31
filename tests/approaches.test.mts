import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {ilmalaSurface} from '../web/town/landmarks/civic/ilmalantori.js'
import {Ground, hydrate} from '../web/town/ground/spatial.js'

const city = new URL('../web/city/', import.meta.url)
const read = (file:string) => readFileSync(new URL(file, city))
const rc = (name:string):unknown => JSON.parse(gunzipSync(read(name+'.rc')).toString())
const paths:unknown = existsSync(new URL('paths.rc',city)) ? rc('paths') : undefined
const ready = {skip: !(record(paths)&&record(paths.routes)&&paths.routes['10-0']) && 'Needs the complete central city'}

type XZ = readonly [number,number]
type Axis = readonly [number,number,number,number,number,number,...number[]]
function record(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function crossing(way:string){
  assert.ok(record(paths) && Array.isArray(paths.crossings))
  const crossings:unknown[]=paths.crossings
  const candidate=crossings.find(p=>record(p)&&p.way===way)
  assert.ok(record(candidate),way)
  return candidate
}
function axis(input:unknown):input is Axis{
  return Array.isArray(input) && input.length>=6 && input.every((n:unknown)=>typeof n==='number' && Number.isFinite(n))
}
function routePoints(key:string): [number,number,number][]{
  assert.ok(record(paths) && record(paths.routes))
  const route=paths.routes[key]
  assert.ok(record(route) && Array.isArray(route.points),key)
  const points:unknown[]=route.points
  return points.map(p=>{
    assert.ok(Array.isArray(p) && typeof p[0]==='number' && typeof p[1]==='number' && typeof p[2]==='number')
    return [p[0],p[1],p[2]]
  })
}

function terrain(cells:readonly string[]) {
  const g = new Ground(JSON.parse(read('city.json').toString()),paths)
  for(const key of cells) g.tiles.set(key,hydrate(rc('tiles/'+key)))
  return g
}

function walk(g:Ground,a:XZ,b:XZ,y:number,maxRise=.085) {
  for(const hz of [15,60]) for(const [[x,z],[endX,endZ]] of [[a,b],[b,a]]) {
    const p = g.surface(x,z,y)
    assert.ok(!p.blocked, 'Start '+[x,z,p.kind])
    const frames = Math.ceil(Math.hypot(endX-x,endZ-z)*hz/1.65)
    const dx = (endX-x)/frames, dz = (endZ-z)/frames
    for(let i=0;i<frames;i++) {
      const was = p.y
      if(!g.move(p,dx,dz)) assert.fail('Blocked at '+[p.x,p.y,p.z])
      assert.ok(Math.abs(was-p.y)<maxRise, 'Broken join at '+[p.x,p.y,p.z])
    }
    assert.ok(Math.hypot(p.x-endX,p.z-endZ)<.001)
  }
}

test('Upper pedestrian and cycle surfaces continue over each western crossing',ready,()=>{
  for(const way of ['w1196555233','w1103647933','w41284830','w1315510717']) {
    const {faces}=crossing(way)
    assert.ok(Array.isArray(faces),way)
    for(const k of [23,24]) assert.ok(faces.some((face:unknown)=>{
      if(!Array.isArray(face))return false
      const [kind,id,vertices]:unknown[]=face
      return kind===k && typeof id==='string' && id.startsWith('s') && Array.isArray(vertices) && vertices.length>0
    }), way+' material '+k)
  }
})

test('Independent street and deck levels are walkable on both sides',ready,()=>{
  const g = terrain(['-17_-16','-17_-15','-14_-17','-14_-16','-13_-17','-13_-16'])
  const crossings: [string,number[]][]=[['w1196555233',[-19,-17,17,19]],['w1103647933',[-12,-11,10,12]]]
  for(const [way,offsets] of crossings) {
    const coords=crossing(way).axis
    assert.ok(axis(coords),way)
    const [x,z,u,v,length,h]=coords
    for(const t of offsets) {
      const at = (s:number):XZ=>[x+u*s-v*t,z+v*s+u*t]
      walk(g,at(-6),at(length+7),h)
    }
  }
  // Paciuksenkatu underpass and the paths on both sides of Tilkanvierto.
  walk(g,[-3165,-2840.9],[-3136.1,-2886.7],.5)
  walk(g,[-3167.3,-2843],[-3140.3,-2888.7],.5)
  walk(g,[-2501,-3068.3],[-2426,-3073.1],7)
  walk(g,[-2501,-3073.65],[-2426,-3078.55],7)
  walk(g,[-2501,-3062.75],[-2426,-3067.2],7)
  // Two more mapped ways pass under the northern arm of Tilkanvierto 4.
  walk(g,[-2443.4,-3097.25],[-2434.5,-3097.56],8.3)
  walk(g,[-2443.2,-3092.35],[-2432.9,-3088.9],8.3)
})

// 6 is slab paving and 23 asphalt, and the footway has either. A cycle path is red (8), or
// asphalt (24) where it is mended or crossed.
test('Pavements below Mannerheimintie and Paciuksenkatu keep their own markings',ready,()=>{
  const g = terrain(['-17_-16','-17_-15','-14_-17','-14_-16','-13_-17','-13_-16'])
  const segments: [XZ,XZ,number,[number,number[]][]][]=[
    [[-3161.56,-2846.36],[-3138.62,-2882.78],.5,[[-3,[6,23]],[0,[24]]]],
    [[-2482.54,-3069.39],[-2454.73,-3071.23],7,[[-5,[23]],[-2.75,[8,24]],[0,[7]],[2.25,[8,24]],[6.5,[23]]]]
  ]
  for(const [[x,z],[a,b],level,lanes] of segments){
    const length = Math.hypot(a-x,b-z), u = (a-x)/length, v = (b-z)/length
    for(const [t,ids] of lanes) for(let s=.5;s<length-.5;s+=.2) {
      const p = g.surface(x+s*u-t*v,z+s*v+t*u,level)
      assert.ok(ids.some(id=>id===p.id),`Lane at ${p.x}, ${p.z} is ${p.id}`)
      assert.ok(!p.blocked && Math.abs(p.y-level)<1)
    }
  }
})

test('Ilmalantori keeps both directions, the connecting loop and paving on the square',ready,()=>{
  const g = terrain(['-8_-22','-8_-21'])
  for(const key of ['9-0','9-1']) {
    let count = 0
    for(const [x,y,z] of routePoints(key)) {
      if(x< -1490 || x> -1390 || z< -4210 || z> -4106) continue
      assert.ok(y>39.8 && y<40.7,'Rail elevation at '+[x,y,z])
      assert.ok(Math.abs(g.surface(x,z,y).y-y)<.15)
      count++
    }
    assert.ok(count>100)
  }
  walk(g,[-1427,-4124],[-1414,-4118],40)
  walk(g,[-1456,-4175],[-1419,-4156],40)
})

test('The Ilmala waterworks stair connects the street and yard past the retaining wall',ready,()=>{
  const g=terrain(['-8_-22','-8_-21','-9_-22'])
  const at=(u:number,v:number):XZ=>[-1501.768+.886302*u-.463108*v,-4106.644+.463108*u+.886302*v]
  const points:XZ[]=[[61,-43.3],[56.75,-43.3],[56.75,-31.44],[53.65,-31.44],
    [53.65,-40.54],[48.3,-40.1],[44.4,-37.5],[35,-29.4]]
  for(let i=1;i<points.length;i++){
    walk(g,at(...points[i-1]),at(...points[i]),41,.21)
  }
  for(const [x,z] of [[58.4,0],[55.25,-35],[52.2,-34],[0,-53.6],[57,-30.2]]){
    assert.ok(g.surface(...at(x,z),41).blocked,'Retaining edge '+[x,z])
  }
  // The railing follows the drop behind the departure ramp. Retain the
  // whole platform and the route along the landward side of the fence.
  for(let x=6;x<47;x+=.5){
    assert.ok(g.surface(...at(x,-108.87),40).blocked)
    assert.ok(!g.surface(...at(x,-107.55),40).blocked)
  }
  for(const key of ['9-0','9-1'])for(const [x,y,z] of routePoints(key)){
    if(x< -1540||x> -1400||z< -4175||z> -4040)continue
    for(const [dx,dz] of [[0,0],[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]]){
      const p={x:x+dx,z:z+dz,y,blocked:false}
      assert.equal(ilmalaSurface(p),p,'Retaining edge on running track at '+[p.x,p.y,p.z])
    }
  }
})

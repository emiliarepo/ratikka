import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Color,Mesh,type Group} from 'three'
import {mockCanvas} from './station-canvas.mjs'
import {createRata} from '../web/stations/rail/index.js'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'
import {roofWidth} from '../web/stations/rail/pasila.js'
import {fitEdges,plainSides} from '../web/town/track/platform.js'
import {trains} from '../web/vehicles/train-type.js'
import type {Point} from '../web/render/mesh.js'

test('a warning line needs a parallel track strictly inside the platform margin',()=>{
  const deck:Point[]=[[0,1,0],[100,1,0],[100,1,8],[0,1,8],[0,1,0]]
  const lines:Point[][]=[[[-100,0,-2.6],[200,0,-2.6]],[[50,0,8],[50,0,8]],[[50,0,-20],[50,0,20]]]
  assert.deepEqual(plainSides(deck,lines),[0,1,2,3])
  assert.deepEqual(plainSides(deck,lines,3.4),[1,2,3])
  assert.deepEqual(plainSides(deck,[...lines,[[200,0,9],[-100,0,9]]]),[0,1,3])
})

function warningLine(group:Group,mark:(x:number,z:number)=>void){
  const ink=new Color()
  group.traverse(o=>{
    if(!(o instanceof Mesh))return
    const p=o.geometry.getAttribute('position'),colour=o.geometry.getAttribute('color')
    if(!colour)return
    for(let i=0;i<colour.count;i++)if(ink.fromBufferAttribute(colour,i).getHex()===0xe2c069)mark(p.getX(i),p.getZ(i))
  })
}

test('the yellow line follows both tracks and leaves the stair opening clear',()=>{
  mockCanvas()
  const points=[[0,1,0],[100,1,0],[100,1,4],[80,1,4],[80,1,6],[100,1,6],[100,1,10],[0,1,10],[0,1,0]]
  const lines=[-1.8,11.8].map(z=>({points:[[-20,0,z],[120,0,z]]}))
  const rail=createRata({rata:{lines,points:[],portals:[],spans:[],footbridge:[[1000,1,0],[1000,1,20]],
    islands:[{ids:['deck'],points}]}},true)
  assert(rail)
  rail.update({},{x:45,y:1,z:5})
  const edges=new Set<number>()
  warningLine(rail.group,(_,z)=>edges.add(Math.round(z)))
  assert.deepEqual(edges,new Set([0,10]))
})

test('the side of a platform moves to its track, and the end stays',()=>{
  // Two metres and a half from one track, and too near to the other.
  const deck:Point[]=[[0,1,0],[100,2,0],[100,2,8],[0,1,8],[0,1,0]]
  const rim=fitEdges(deck,[[[-50,0,-2.5],[150,0,-2.5]],[[-50,0,9.5],[150,0,9.5]]])
  const side=(z:number)=>rim.filter(p=>Math.abs(p[2]-z)<1e-9)
  assert.equal(side(-.7).length+side(7.7).length+rim.filter(p=>p[2]>0&&p[2]<7).length,rim.length)
  assert(side(-.7).every(([x,y])=>Math.abs(y-1-x/100)<1e-9))
  assert.deepEqual(rim[0],rim.at(-1))
  assert.deepEqual([Math.min(...rim.map(p=>p[0])),Math.max(...rim.map(p=>p[0]))],[0,100])
  // Nothing moves without a track beside it.
  assert(fitEdges(deck,[[[-50,0,-9],[150,0,-9]]]).every(p=>p[2]>=0&&p[2]<=8))
})

test('a break in a mapped rail does not pull the platform corner around its end',()=>{
  const deck:Point[]=[[0,1,0],[100,1,0],[100,1,8],[0,1,8],[0,1,0]]
  const rim=fitEdges(deck,[[[1,0,-1.8],[110,0,-1.8]]])
  assert.deepEqual(rim[0],deck[0])
})

test('the outside of a bend fits to the shared rail point in either direction',()=>{
  const deck:Point[]=[[0,1,0],[10,1,0],[10,1,8],[0,1,8],[0,1,0]]
  const rail:Point[]=[[-10,0,-3],[0,0,-2.5],[10,0,-3]]
  for(const line of [rail,rail.slice().reverse()]){
    const [corner]=fitEdges(deck,[line])
    assert.deepEqual(corner,[0,1,1.8-2.5])
  }
})

test('the eaves clear a train even where the tracks draw closer to the posts',()=>{
  const axis:[Point,Point]=[[0,1,0],[0,1,160]]
  const line=(x:number)=>({at:(s:number)=>({x:x+s/100,y:.45,z:s+80,tx:.01,tz:1})})
  assert.equal(roofWidth(axis,6,[line(6)]),6)
  assert.ok(Math.abs(roofWidth(axis,6,[line(5)])-4.8)<.01)
})

// City checks unpack the city in web/city.
const file=`${process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname}/paths.rc`
test('the warning lines run along both sides where Pasilansilta meets the railway',{skip:!existsSync(file)&&'No local city'},()=>{
  mockCanvas()
  const bridge=createPasilansilta(JSON.parse(gunzipSync(readFileSync(file)).toString()))
  assert(bridge)
  // The cut 98 m north of the bridge crosses the two outer islands through their middles.
  const sides=new Set<number>()
  warningLine(bridge.group,(u,v)=>{
    if(Math.abs(v+98)>.15)return
    const edge=[-16.91,-8.35,58.83,66.53].find(x=>Math.abs(u-x)<.15)
    assert.ok(edge,'paint across the platform at '+u)
    sides.add(edge)
  })
  assert.equal(sides.size,4)
})

test('every train at Pasila stops at the same distance from its platform',{skip:!existsSync(file)&&'No local city'},t=>{
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  interface Route {vehicle?:string,points:Point[],stops:{name:string,s:number,side?:number,platform?:string}[]}
  const paths=JSON.parse(gunzipSync(readFileSync(file)).toString()) as {routes:Record<string,Route>},rata=createRata(paths,true)
  assert(rata)
  const tracks=new Set<string>(),wrong:string[]=[]
  let doors=0
  for(const [key,{vehicle,points,stops}] of Object.entries(paths.routes)){
    const stop=stops.find(s=>s.name==='Pasila')
    if(vehicle!=='sm5'||!stop)continue
    tracks.add(stop.platform??'')
    let run=0
    const at=[0,...points.slice(1).map((p,i)=>run+=Math.hypot(p[0]-points[i][0],p[2]-points[i][2]))]
    for(const door of trains.sm5.doorCentres){
      const s=stop.s+door,i=Math.max(1,at.findIndex(v=>v>s)),a=points[i-1],b=points[i],l=at[i]-at[i-1],f=(s-at[i-1])/l
      const [x,y,z]=a.map((v,k)=>v+(b[k]-v)*f),u=(b[0]-a[0])/l,v=(b[2]-a[2])/l
      const reach=(side:number)=>{
        for(let d=1.2;d<3;d+=.01){
          const floor=rata.surface(x-v*d*side,z+u*d*side,y+.6)
          if(floor&&floor.y>y+.2)return floor.blocked?NaN:d
        }
        return Infinity
      }
      const gap=Math.min(reach(1),reach(-1))
      doors++
      if(!(gap>1.78&&gap<1.84))wrong.push(`${key} on track ${stop.platform}: ${gap.toFixed(2)} m at the door ${door} m from the middle`)
    }
  }
  t.diagnostic(`${doors} doors on tracks ${[...tracks].sort().join(', ')}`)
  assert.deepEqual(wrong,[])
})

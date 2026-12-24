import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createRata} from '../web/stations/rail/index.js'
import {triplaBlocks} from '../web/town/landmarks/tripla/index.js'
import {PASILA_ARMS,PASILA_LOW,PASILA_SOUTH,PASILA_TOP,doorsOf,pasilaBelts,pasilaSouth,pasilaTubes,southHeight} from '../web/stations/rail/pasila-plan.js'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'
import {pasilaLanes} from '../web/stations/rail/pasila-stairs.js'

// City checks unpack the city in web/city.
const file=`${process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname}/paths.rc`
test('people walk from both streets to every platform of Pasila and back up',{skip:!existsSync(file)&&'No local city'},()=>{
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  const paths=JSON.parse(gunzipSync(readFileSync(file)).toString()) as {pasila:{rows:Parameters<typeof triplaBlocks>[3]}},rata=createRata(paths,true)
  assert(rata)
  const c=Math.cos(.233),s=Math.sin(.233),wrong:string[]=[]
  const walk=(points:readonly (readonly [number,number])[],from:number,name:string)=>{
    let y=from,[u,v]=points[0]
    for(const [a,b] of points.slice(1)){
      const n=Math.ceil(Math.hypot(a-u,b-v)/.1),du=(a-u)/n,dv=(b-v)/n
      for(let i=0;i<n;i++){
        u+=du;v+=dv
        const x=-700+u*c+v*s,z=-3133-u*s+v*c,hit=rata.surface(x,z,y+.3)
        if(!hit||hit.blocked||Math.abs(hit.y-y)>.35||triplaBlocks(x,z,hit.y+.9,paths.pasila.rows,true)){
          wrong.push(`${name}: stopped at ${u.toFixed(1)}, ${v.toFixed(1)}, ${y.toFixed(2)} ${hit?`${hit.kind??''} ${hit.y.toFixed(2)} ${hit.blocked?'blocked':''}`:'no floor'}`)
          return y
        }
        y=hit.y
      }
    }
    return y
  }
  for(const tube of pasilaTubes)for(const door of [1.2,45.2]){
    const lanes=pasilaLanes(tube),arm=tube.head===PASILA_ARMS,way=door<20?14.4:35,name=`track ${tube.tracks} from the door at ${door}`
    const hall:[number,number][]=!arm?[]:tube.step<0?[[-8,-109],[-19.4,-109],[-19.4,-137]]:[[63.5,-109]]
    const start:[number,number][]=[[door,-62.4],[door,-72],[way,-84],[way,-108.6],[arm?way:lanes.down,-108.6],...hall]
    const out=doorsOf(tube)-3
    const low=walk([...start,[lanes.down,tube.head+1.5],[lanes.down,out]],PASILA_TOP,name)
    if(Math.abs(low-PASILA_LOW)>.15)wrong.push(`${name}: ends at ${low}`)
    // The lift stands beside the stairs, on both floors.
    walk([...start,[tube.car,tube.head+.8]],PASILA_TOP,name)
    walk([[lanes.down,out],[tube.car,out],[tube.car,tube.head-3.6]],low,name)
  }
  // Down the stairs at the southern end and out under the hall.
  const deck=createPasilansilta(paths,null,true)
  assert(deck)
  for(const {tracks,u} of pasilaSouth){
    const name='south stairs to '+tracks,foot=PASILA_SOUTH.foot
    const low=walk([[1.2,-62.4],[1.2,-72],[14.4,-84],[14.4,-108],[u,-108],[u,foot-.1]],PASILA_TOP,name)
    if(Math.abs(low-southHeight(foot))>.2)wrong.push(`${name}: ends at ${low}`)
    for(const [a,b] of [[u,foot+3],[u+3,foot+3],[u+3,foot-1],[u-3,foot+3]]){
      const x=-700+a*c+b*s,z=-3133-a*s+b*c,hit=rata.surface(x,z,low)??deck.surface(x,z,low)
      if(!hit||hit.blocked||Math.abs(hit.y-low)>.25||triplaBlocks(x,z,hit.y+.9,paths.pasila.rows,true))wrong.push(`${name}: no way on at ${a}, ${b}`)
    }
    // Nobody walks into the stairs from the side.
    const x=-700+(u+1.2)*c+(foot-1)*s,z=-3133-(u+1.2)*s+(foot-1)*c
    if(!rata.surface(x,z,low)?.blocked)wrong.push(name+': open side')
  }
  // Up to the balcony, along it and down on the other side.
  const [up,,down]=pasilaBelts.lanes
  const y=walk([[1.2,-62.4],[1.2,-72],[up.u,-84],[up.u,-98.4],[up.u,-104],[-9.3,-104],[-9.3,-75],[-9.3,-109],[57.7,-109],[57.7,-75],[57.7,-104],[down.u,-104],[down.u,-84.6],[45.2,-72],[45.2,-62.4]],PASILA_TOP,'balcony')
  if(Math.abs(y-PASILA_TOP)>.1)wrong.push(`balcony: ends at ${y}`)
  assert.deepEqual(wrong,[])
})

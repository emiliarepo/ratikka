import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Mesh,Texture,type Material,type Object3D} from 'three'
import {Ground,hydrate} from '../../web/town/ground/spatial.js'
import {stepWalker,type WalkInput} from '../../web/core/stride.js'
import {readReleasedEastService} from '../../web/travel/metro/data.js'
import {releasedEast} from '../../web/stations/metro/admission/release.js'
import {MetroJourney,type DirectionId} from '../../web/travel/metro/journey.js'
import {metroService} from '../../web/travel/metro/service.js'
import {stationWalk,StreetPortals,type StreetPortal,type StreetThreshold} from '../../web/stations/parts/access/street-portal.js'
import {createStations} from '../../web/stations/parts/platforms/index.js'
import type {Plan} from '../../web/stations/parts/access/passage.js'
import type {Obstacle,Point} from '../../web/stations/parts/platforms/frame.js'

export const geometryDir=process.env.RATIKKA_GEOMETRY_DIR

/** The released Metro service as it is packed, and the reader that the game uses for it. */
export function releasedPack(){
  assert.ok(geometryDir)
  const raw=(name:string)=>readFileSync(join(geometryDir,name))
  const sha=(name:string)=>createHash('sha256').update(raw(name)).digest('hex')
  const read=(name:string):unknown=>JSON.parse((name.endsWith('.rc')?gunzipSync(raw(name)):raw(name)).toString())
  assert.equal(sha('city.json'),releasedEast.manifest)
  assert.equal(sha('metro.rc'),releasedEast.metro)
  const tile=sha('tiles/-41_-3.rc')
  return {sha,read,pack:read('metro.rc'),parse:(pack:unknown)=>readReleasedEastService(pack,{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },tile)}
}

export function geometry(keys:string[]){
  const {sha,read,pack,parse}=releasedPack(),data=parse(pack)
  const ground=new Ground(read('city.json'),{bridges:[],platforms:[]})
  for(const key of keys){
    const t=hydrate(read('tiles/'+key+'.rc'))
    assert.equal(t.key,key)
    ground.tiles.set(key,t)
  }
  let service:ReturnType<typeof metroService>|undefined
  return {data,ground,sha,get service(){return service??=metroService(data)}}
}

/** The released line and week from Aalto University to Herttoniemi. Trains turn back beside the line at
 * Tapiola, which tests/metro-turn.test.mts drives, and nobody gets off at the other two before their rooms load. */
export function plainLine(){
  const {tapiolaPocket:_,...data}=geometry([]).data,left=new Set(['2000103','1000110','1000111'])
  const directions=data.directions.map(({eastLeadouts:_,...d})=>{
    const keep=<T,>(row:readonly T[])=>row.filter((_,i)=>!left.has(d.stops[i].station))
    return {...d,stops:keep(d.stops),trips:d.trips.map(({tapiolaCall:_,...t})=>({...t,departures:keep(t.departures),arrivals:keep(t.arrivals)}))}
  })
  return {...data,stations:data.stations.filter(s=>!left.has(s.id)),directions}
}

/** The released stations from Keilaniemi to Kulosaari. The others have their own doors and halls from the start. */
export const trunkStations=()=>geometry([]).data.stations.filter(s=>s.id==='2000101'||s.id.startsWith('1000')&&s.id<='1000108'||s.id>='1000117'&&s.id<='1000119')

export function platformModels(...args:Parameters<typeof createStations>){
  return withStationCanvas(()=>createStations(...args))
}

export function withStationCanvas<T>(build:()=>T,draw:Partial<CanvasRenderingContext2D>={}){
  const before=Object.getOwnPropertyDescriptor(globalThis,'document')
  const pixels=(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
  const context=new Proxy({measureText:()=>({width:200}),createImageData:pixels,
    getImageData:(_x:number,_y:number,w:number,h:number)=>pixels(w,h),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),...draw},
    {get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  const value={createElement:()=>({getContext:()=>context})}
  Object.defineProperty(globalThis,'document',{configurable:true,value})
  try{return build()}
  finally{
    if(before)Object.defineProperty(globalThis,'document',before)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

/** Read pictures as the renderer does for an upload: once for each version,
 * from the material and from the uniforms its shader adds. */
export function uploads(){
  const done=new WeakMap<Texture,number>()
  return (mesh:Object3D)=>{
    if(!(mesh instanceof Mesh))return
    for(const material of [mesh.material].flat() as Material[]){
      const shader={uniforms:{} as Record<string,{value:unknown}>,vertexShader:'',fragmentShader:''}
      Reflect.apply(material.onBeforeCompile,material,[shader])
      for(const map of [...Object.values(material) as unknown[],...Object.values(shader.uniforms).map(u=>u.value)]){
        if(!(map instanceof Texture)||done.get(map)===map.version)continue
        done.set(map,map.version)
        const image=map.image as {width?:number}|null
        assert.ok(image?.width,'a blank picture was uploaded')
      }
    }
  }
}

export function approach({point:[x,,z],outward:a}:StreetThreshold,d:number,v=0):Plan{
  return [x+d*Math.sin(a)+v*Math.cos(a),z-d*Math.cos(a)+v*Math.sin(a)]
}

// Pressed once, a three-stop lift takes the next floor. A ride names both floors, so a reversed
// path rides back.
export type Ride={between:readonly [number,number]}
export const rideLift=(...between:[number,number]):Ride=>({between})

export function walkingRoom({service,ground}:ReturnType<typeof geometry>,doors:readonly StreetPortal[],
                            core?:Parameters<typeof stationWalk>[1],obstacles:readonly Obstacle[]=[],hz:15|60=60){
  const stations=new Set(doors.map(d=>d.station))
  const portals=new StreetPortals(doors,stations,new Set(doors.map(d=>d.surfaceKey)))
  ground.passageContact=(from,x,z)=>portals.pavement(from,x,z)
  ground.passageSurface=portals
  const walks=new Map([...stations].map(id=>[id,stationWalk(portals.componentsAt(id),core)!]))
  return walkingNetwork({service,ground},obstacles,walks,portals,undefined,hz)
}

type StreetDoor=Pick<StreetPortal,'entrance'|'station'|'threshold'|'label'>
type Crossing=(from:Point,p:MetroJourney['person'],entering:boolean,station?:string)=>StreetDoor|undefined

export function walkingNetwork({service,ground}:Pick<ReturnType<typeof geometry>,'service'|'ground'>,
    obstacles:readonly Obstacle[],walks:ConstructorParameters<typeof MetroJourney>[3],
    portals:Partial<Pick<StreetPortals,'streetLift'|'advanceStreetLifts'>>&{crossing:Crossing},
    east?:ConstructorParameters<typeof MetroJourney>[2],hz:15|60=60){
  return function start(door:StreetDoor,offset=0,direction:DirectionId=0,start=1.6,time=47000){
    let j=new MetroJourney(service,obstacles,east,walks)
    const [x,z]=approach(door.threshold,start,offset),f=ground.surface(x,z,east||ground.rata?door.threshold.point[1]:undefined)
    assert.ok(!f.blocked&&!f.missing,'Missing or blocked pavement at '+door.entrance)
    let person={x,y:f.y,z,bearing:door.threshold.outward+Math.PI,pitch:-.12}
    const at=():Point=>[person.x,person.y,person.z]
    const velocity={x:0,z:0},dt=1/hz,crossings:string[]=[]
    let inside=false
    function step(input:WalkInput={}){
      const from=at()
      if(!inside){
        stepWalker<typeof person>(person,velocity,input,dt,ground)
        portals.advanceStreetLifts?.(person,dt)
        const hit=portals.crossing(from,person,true)
        if(hit){
          const index=service.routes[direction].stations.findIndex(s=>s.id===hit.station)
          j.start({index,direction,mode:'walk',entrance:hit.entrance,time},{person,velocity})
          crossings.push('in '+hit.label)
          inside=true
        }
      }else{
        j.advance(dt,input)
        const hit=portals.crossing(from,person,false,j.station.id)
        if(hit){
          crossings.push('out '+hit.label)
          Object.assign(velocity,j.walkVelocity)
          inside=false
        }
      }
      assert.ok(Math.abs(from[1]-person.y)<.215,'Vertical discontinuity at '+from)
      time+=dt
    }
    function go(goal:Plan){
      let best=Infinity,stuck=0
      for(let i=0;i<12000;i++){
        const dx=goal[0]-person.x,dz=goal[1]-person.z,dist=Math.hypot(dx,dz)
        if(dist<.13)return
        if(dist<best-.01){best=dist;stuck=0}
        const diff=Math.atan2(dx,-dz)-person.bearing,gap=Math.atan2(Math.sin(diff),Math.cos(diff))
        const speed=Math.min(1,dist*3)
        step({forward:speed*Math.cos(gap),right:speed*Math.sin(gap),turn:Math.min(3,Math.max(-3,gap*9))})
        if(++stuck>70)assert.fail(door.label+' stopped at '+at()+' towards '+goal)
      }
      assert.fail('Timed out walking to '+goal)
    }
    function lift(seconds:number){
      for(let i=0;i<16;i++)step()
      const before=person.bearing
      const handled=j.mappedWalk?.contact?.interaction?.(at(),true)?.handled
      assert.equal(handled,true,'No lift at '+at())
      for(let i=0;i<seconds/dt;i++)step()
      assert.equal(person.bearing,before)
    }
    function rideBetween({between:[a,b]}:Ride){
      const near=(y:number)=>Math.abs(person.y-y)<.05
      assert.ok(near(a)!==near(b),'Lift ride between '+a+' and '+b+' starts at '+person.y)
      const to=near(a)?b:a,ready=()=>/^(?!Change )/.test(j.mappedWalk?.contact?.interaction?.(at())?.label??'Change ')
      for(let press=0;press<2&&!near(to);press++){
        lift(1)
        let i=0
        while(!ready()&&i++<40/dt)step()
        assert.ok(ready(),'Lift still moving at '+person.y)
      }
      assert.ok(near(to),'Lift stopped at '+person.y+' instead of '+to)
    }
    function walk(path:readonly (Plan|number|Ride)[]){
      for(const goal of path){
        if(typeof goal==='number')lift(goal)
        else if('between' in goal)rideBetween(goal)
        else go(goal)
      }
    }
    function resume(){
      const saved=j.save()
      assert(saved)
      const restored=new MetroJourney(service,obstacles,east,walks)
      assert(restored.restore(JSON.parse(JSON.stringify(saved))))
      j=restored
      person=j.person
      return j
    }
    return {get j(){return j},get person(){return person},resume,at,step,go,lift,walk,crossings,call:()=>portals.streetLift?.(person,true)}
  }
}

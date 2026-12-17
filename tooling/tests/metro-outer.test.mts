import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readMetro} from '../web/metro/data.js'
import {signs} from '../web/metro/stations/finishes.js'

import {Raycaster,Vector3,Mesh} from 'three'
import {createStations} from '../web/metro/stations/index.js'
import {platformFor,stationFrame} from '../web/metro/stations/frame.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {alignment} from '../web/metro/bore/alignment.js'
import {createM300,M300_DOORS,M300_DOOR_WIDTH} from '../web/metro/m300/index.js'

const path=process.env.METRO_FILE??'web/city/metro.rc'
const packed={skip:!existsSync(path)}
const pack=()=>readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()))

test('each hall displays the loaded line in order and both endpoints',packed,t=>{
  const labels:string[]=[]
  const context={fillText:(name:string)=>labels.push(name),fillRect(){},beginPath(){},arc(){},fill(){},ellipse(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const {stations}=pack()
  for(const line of [stations,stations.filter(s=>s.id>='1000102'&&s.id<='1000104')]){
    for(const station of line){
      labels.length=0
      signs(station,line).map.dispose()
      for(const e of station.entrances)assert.ok(labels.includes('↑   '+e.label+'    Ulos'))
      assert.deepEqual(labels.slice(-2-line.length,-2),line.map(s=>s.fi))
      const junctions:Record<string,string>={
        '1000104':'A · B', '1000106':'A · B · C · D · E','2000101':'A · B · F · G'
      }
      const exits=junctions[station.id]
      if(exits)for(const arrow of ['↑','←','→'])assert.ok(labels.includes(arrow+'   '+exits+'    Ulos'))
      if(exits||station.id==='2000102'){
        if(!exits)assert.ok(labels.includes('↑   A · B    Ulos'))
        // The playable strip above still names both actual end stations.
        // On the landing boards each service follows its real headsign,
        // in east-then-west atlas order and with both languages intact.
        const first=labels.indexOf('M1')
        assert.deepEqual(labels.slice(first,first+12),[
          'M1','Vuosaari','Nordsjö','M2','Mellunmäki','Mellungsbacka',
          'M1','Kivenlahti','Stensvik','M2','Tapiola','Hagalund'
        ])
      }else{
        assert.ok(labels.includes('Itään  ·  '+line.at(-1)!.fi))
        assert.ok(labels.includes('Länteen  ·  '+line[0].fi))
      }
    }
  }
})

test('both M300 door edges and centre open onto clear platform with reachable landings',packed,t=>{
  const context={fillText(){},fillRect(){},beginPath(){},arc(){},fill(){},ellipse(){},drawImage(){},putImageData(){},
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const {stations,directions}=pack()
  const train=createM300()
  for(const quality of ['light','high'] as const){
    const halls=createStations(stations,quality)
    const decks=stations.some(s=>s.platforms)?createKalasatama(quality):undefined
    const east=stations.find(s=>s.id==='1000108')
    const island=east?createKulosaari(east,quality):undefined
    if(east)assert.equal(halls.group.getObjectByName(east.fi),undefined,'no underground shell over Kulosaari')
    island?.group.updateMatrixWorld()
    decks?.group.updateMatrixWorld()
    halls.group.updateMatrixWorld()
    let meshes=0,released=0
    halls.group.traverse(o=>{
      if(o instanceof Mesh){
        meshes++
        o.geometry.addEventListener('dispose',()=>released++)
      }
    })
    for(const direction of directions){
      const track=alignment(direction,stations)
      const route={pose(s:number){
        const p=track.pose(s),a=track.pose(s-1),b=track.pose(s+1),len=Math.hypot(b.x-a.x,b.z-a.z)
        return {...p,tx:(b.x-a.x)/len,tz:(b.z-a.z)/len}
      }}
      for(const stop of direction.stops){
        const station=platformFor(stations.find(s=>s.id===stop.station)!,direction.id)
        const exterior=station.platforms?decks:station.id===east?.id?island:undefined
        const room=exterior?.group??halls.group.getObjectByName(station.fi)!
        const frame=stationFrame(station)
        const obstacles=(exterior??halls).obstacles.filter(o=>o.stationId===station.id)
        function walkable(x:number,z:number){
          for(const o of obstacles)assert.ok(Math.hypot(x-o.x,z-o.z)>o.radius+.4,station.fi)
        }
        for(const {landing:[x,,z]} of station.entrances)walkable(x,z)
        if(station.id==='1000106'){
          const [u,,v]=frame.local(station.entrances[0].landing)
          for(let offset=-frame.half(u)+1;offset<frame.half(u)-1;offset+=.25){
            const [x,,z]=frame.world([u,0,offset])
            walkable(x,z)
          }
          assert.ok(Math.abs(v)<frame.half(u))
        }
        train.update(route,stop.s,1,stop.side)
        for(const i of M300_DOORS.keys()){
          const {x,y,z,tx,tz}=train.door(i,stop.side)
          halls.update({x,y,z})
          assert.ok(room.visible)
          for(const dx of [-M300_DOOR_WIDTH/2,0,M300_DOOR_WIDTH/2]){
            const a=new Vector3(x+dx*tx,y+.1,z+dx*tz)
            const inward=new Vector3(tz,0,-tx).multiplyScalar(stop.side==='left'?1:-1)
            const p=a.clone().addScaledVector(inward,1.8)
            const [u,,v]=frame.local([p.x,p.y,p.z])
            assert.ok(u>1&&u<frame.length-1&&frame.half(u)-Math.abs(v)>1.4)
            walkable(p.x,p.z)
            for(const h of [.1,1.1,2.1]){
              a.y=station.platform[0][1]+h
              assert.equal(new Raycaster(a,inward,0,2.4).intersectObject(room).length,0,station.fi+' door '+i)
            }
          }
        }
      }
    }
    decks?.dispose()
    island?.dispose()
    halls.dispose()
    assert.equal(released,meshes)
    assert.equal(halls.group.children.length,0)
  }
  train.dispose()
})

import * as T from 'three'
import {metroService} from '../../travel/metro/service.js'
import {helsinkiTime} from '../../travel/session.js'
import {readLight} from '../../ui/map/light.js'
import type {Host,Part} from '../part.js'
import {Flight} from './flight.js'
import {Glow} from './glow.js'
import {district,Houses} from './houses.js'
import {createLand,streets} from './land.js'
import {u} from './look.js'
import {Traffic} from './traffic.js'
import {network} from './ways.js'

/** Metres between two points of a shore or a street that are kept. */
const GAPS={sea:9,water:9,green:28,main:6}
/** Milliseconds of building before the page gets its turn. */
const SLICE=24
const turn=()=>new Promise<void>(done=>setTimeout(done))

/** The living map of the city at night. */
export function createLights({stage,settings,subway}:Host):Part{
  const {display,city,table}=stage,phone=matchMedia('(pointer:coarse)').matches
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,20,90000),stop=new AbortController()
  const traffic=new Traffic(table,subway?.service??(stage.metro&&metroService(stage.metro)),settings.time??helsinkiTime())
  const houses=new Houses(phone?.55:1),lines=new Glow(network(traffic.ways),{least:.9,behind:.22})
  const flight=new Flight(traffic,Math.random,settings.reduced)
  const own:{dispose():void}[]=[traffic,houses,lines]
  scene.add(houses.group,lines.group,traffic.glow.group)
  scene.matrixWorldAutoUpdate=true
  let land:ReturnType<typeof createLand>|undefined
  // The picture is painted in the colours of the screen, so nothing may bend them.
  const {toneMapping}=display,recording=display.recorder?.on
  const size=new T.Vector2()

  async function build(){
    const {ways,bounds}=await readLight(GAPS,stop.signal)
    if(stop.signal.aborted)return
    land=createLand(ways,bounds)
    const roads=new Glow(streets(ways),{least:.5,flat:true})
    own.push(land,roads)
    scene.add(land.group,roads.group)
    let due=performance.now()+SLICE
    for await(const shells of city.horizon.shells()){
      if(stop.signal.aborted)return
      const made=district(shells,phone?90:undefined)
      if(made)houses.add(made)
      if(performance.now()<due)continue
      await turn()
      due=performance.now()+SLICE
    }
  }
  function frame(seconds:number){
    if(stop.signal.aborted)return
    display.toneMapping=T.NoToneMapping
    if(display.recorder)display.recorder.on=false
    display.beginFrame()
    display.getDrawingBufferSize(size)
    const step=Math.min(seconds,.1)
    u.time.value+=step
    traffic.update(step)
    const {x,z,far,high,turn}=flight.update(step),flat=far*Math.cos(high)
    camera.aspect=size.x/Math.max(1,size.y)
    // A tall screen sees as much of the city across as a wide one sees up and down.
    camera.fov=camera.aspect<1?58:42
    camera.position.set(x-Math.sin(turn)*flat,far*Math.sin(high),z+Math.cos(turn)*flat)
    camera.up.set(0,1,0)
    camera.lookAt(x,0,z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    u.pixel.value=2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,size.y)
    land?.follow(camera.position)
    houses.look(camera.position,u.pixel.value)
    display.setRenderTarget(null)
    display.render(scene,camera)
  }
  return {
    ready:build().then(()=>{
      // Only phones rest by themselves. The street makes its shadow maps and light buffers again when it is next drawn.
      if(stage.rest())return
      stage.shadows.release()
      stage.optics.release()
      display.letGo()
    }),
    frame,
    caption:()=>flight.caption(),
    dispose(){
      stop.abort()
      for(const part of own)part.dispose()
      scene.clear()
      display.toneMapping=toneMapping
      if(display.recorder&&recording!==undefined)display.recorder.on=recording
    },
  }
}

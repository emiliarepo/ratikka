import {Vector3,type PerspectiveCamera} from 'three'
import {castId} from '../life/encounters/company.js'
import type {Routes} from '../core/route.js'
import type {MetroJourney} from '../travel/metro/journey.js'
import {scenes} from '../life/sketches/scenes.js'
import {Sightings,pages,entries} from './sightings.js'

const performers=new Map([[castId('H0342',3),'H0342'],[castId('H0872',1),'H0872'],[castId('H0889',0),'H0889']])
type Position={x:number;y:number;z:number}
interface StreetView {
  camera:PerspectiveCamera
  game:{walking:boolean;stock:string;pose:Position}
  fleet:{visible:readonly {pos:Position;stock:string}[]}
  hetki:{cast:readonly (Position&{id:number})[]}
  scenes:{playing:{id:string;t:number}|undefined}
}
const point=new Vector3()
export class Notebook extends Sightings{
  private readonly since=new Map<string,number>()
  private last=-Infinity
  private readonly stops:(Position&{name:string})[]=[]
  constructor(saved:unknown,routes:Routes){
    super(saved)
    const names=new Set(pages.Stations.map(e=>e.id))
    for(const route of Object.values(routes))for(const {name,s,edge} of route.stops){
      if(name&&!edge&&names.has(name))this.stops.push({name,...route.pose(s)})
    }
  }
  /** Sample only during play. A gap in observation starts a new look. */
  observe(now:number,{camera,game,fleet,hetki,scenes:street}:StreetView,metro?:MetroJourney){
    if(now-this.last<150)return 0
    if(now-this.last>600)this.since.clear()
    this.last=now
    const here=new Set<string>()
    const visible=({x,y,z}:Position,range:number)=>{
      point.set(x,y+1.5,z)
      if(point.distanceToSquared(camera.position)>range*range)return false
      point.project(camera)
      return Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<=1
    }
    if(metro){
      if(metro.train)here.add(metro.stockFor(metro.train))
      if(metro.walking||metro.train?.stop!==undefined)here.add(metro.station.fi)
    }else{
      if(!game.walking)here.add(game.stock)
      for(const car of fleet.visible)if(visible(car.pos,55))here.add(car.stock)
      for(const actor of hetki.cast){
        const id=performers.get(actor.id)
        if(id&&visible(actor,32))here.add(id)
      }
      const playing=street.playing
      const scene=playing&&playing.t>0&&scenes.find(s=>s.id===playing.id)
      if(scene&&visible(scene,32))here.add(scene.id)
      const aboard=game.walking?null:game.pose
      for(const stop of this.stops){
        if(this.found.has(stop.name))continue
        if(visible(stop,38)||aboard&&point.set(stop.x,stop.y,stop.z).distanceToSquared(aboard)<18**2)here.add(stop.name)
      }
    }
    let added=0
    for(const {id} of entries){
      if(this.found.has(id))continue
      if(!here.has(id)){this.since.delete(id);continue}
      const start=this.since.get(id)??now
      this.since.set(id,start)
      if(now-start>=750){this.found.add(id);added++}
    }
    return added
  }
}

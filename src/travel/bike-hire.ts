import {finite,record} from '../core/rc.js'
import {Bicycle} from '../core/cycling.js'
import {changeStock,stations} from './city-bikes.js'

type Station=typeof stations[number]
interface Place {x:number;y:number;z:number;bearing:number;pitch?:number}
interface Ground {surface(x:number,z:number,y:number):{blocked:boolean;y:number}}

export type BikeOffer=
  | {label:'Take a bike'|'Return bike';station:Station;near:number}
  | {label:'Get off'|'Ride bike'|'Get up';full?:boolean}

export interface BikeSave {
  station:string
  index:number
  ride:ReturnType<Bicycle['save']>|null
}

export function isBikeSave(value:unknown):value is BikeSave{
  if(!record(value))return false
  const station=stations.find(s=>s.id===value.station),{index,ride}=value
  return !!station&&finite(index)&&Number.isInteger(index)&&index>=0&&index<station.docks&&
    (ride===null||record(ride)&&finite(ride.heading)&&finite(ride.speed)&&ride.speed>=0&&ride.speed<=12&&
      finite(ride.down)&&ride.down>=0&&ride.down<=2&&(!ride.down||!ride.speed))
}

export class BikeHire{
  private hire?:{station:Station;index:number;taken:number;ride?:Bicycle}
  get active(){return !!this.hire}
  get ride(){return this.hire?.ride}
  get pushing(){return this.active&&!this.ride}
  save():BikeSave|undefined{
    const h=this.hire
    if(h)return {station:h.station.id,index:h.index,ride:h.ride?.save()??null}
  }
  reset(saved?:BikeSave){
    if(this.hire)changeStock(this.hire.station,1,this.hire.index)
    this.hire=undefined
    if(!saved)return
    const station=this.rows.find(s=>s.id===saved.station)
    if(station)this.take(station,saved.index,-Infinity,saved.ride?new Bicycle(saved.ride.heading,saved.ride):undefined)
  }
  private take(station:Station,near:number,taken:number,ride?:Bicycle){
    const index=changeStock(station,-1,near)
    if(index!==undefined)this.hire={station,index,taken,ride}
  }
  constructor(private readonly rows:readonly Station[]=stations){}

  leaving(station:Station,elapsed:number){
    return this.hire?.station===station&&elapsed-this.hire.taken<5
  }

  destination(p:{x:number;z:number}){
    if(!this.active)return
    let station:Station|undefined,best=Infinity
    for(const row of this.rows){
      if(row.bikes>=row.docks)continue
      const d=(p.x-row.x)**2+(p.z-row.z)**2
      if(d<best){station=row;best=d}
    }
    if(station)return {station,metres:Math.round(Math.sqrt(best))}
  }

  offer(p:Place,ground:Ground):BikeOffer|undefined{
    if(this.ride?.fallen)return {label:'Get up'}
    let nearest:Station|undefined,best=2.35,near=0,full=false
    for(const row of this.rows){
      const dx=p.x-row.x,dz=p.z-row.z
      if(Math.abs(dx)>12||Math.abs(dz)>12)continue
      const c=Math.cos(row.yaw),s=Math.sin(row.yaw)
      const along=Math.max(-row.docks*.375,Math.min(row.docks*.375,dx*c-dz*s))
      const x=row.x+c*along,z=row.z-s*along
      const distance=Math.hypot(p.x-x,p.z-z)
      if(distance>=best)continue
      const surface=ground.surface(x,z,p.y)
      if(surface.blocked||Math.abs(surface.y-p.y)>1)continue
      if(this.hire&&row.bikes>=row.docks){full=true;continue}
      if(!this.hire&&!row.bikes)continue
      near=along/.75+(row.docks-1)/2
      nearest=row
      best=distance
    }
    if(nearest)return {station:nearest,near,label:this.hire?'Return bike':'Take a bike'}
    if(this.ride)return {label:'Get off',full}
    if(this.pushing)return {label:'Ride bike',full}
  }

  use(offer:BikeOffer,p:Place,elapsed=0){
    switch(offer.label){
      case 'Take a bike':{
        if(this.hire)return
        this.take(offer.station,offer.near,elapsed,new Bicycle(p.bearing))
        if(this.active)p.pitch=-.065
        break
      }
      case 'Return bike':
        if(!this.hire||changeStock(offer.station,1,offer.near)===undefined)return
        this.hire=undefined
        break
      case 'Get up':
        if(this.ride){
          this.ride.recover()
          p.bearing=this.ride.heading
        }
        break
      case 'Get off':
        if(this.hire)this.hire.ride=undefined
        break
      case 'Ride bike':
        if(!this.hire||this.ride)return
        p.pitch=-.065
        this.hire.ride=new Bicycle(p.bearing)
        break
    }
  }
}

import {Bicycle} from '../core/cycling.js'
import {changeStock,stations} from './city-bikes.js'

type Station=typeof stations[number]
interface Place {x:number;y:number;z:number;bearing:number;pitch?:number}
interface Ground {surface(x:number,z:number,y:number):{blocked:boolean;y:number}}

export type BikeOffer=
  | {label:'Take a bike'|'Return bike';station:Station;near:number}
  | {label:'Get off'|'Ride bike'|'Get up';full?:boolean}

/** Everyone on the beta can ride. A local copy, which may be the desktop app, asks for ?bike=1. */
export function bikeTrial({hostname,search}:Pick<Location,'hostname'|'search'>){
  return hostname==='beta.ratikka.pages.dev'||
    ['localhost','127.0.0.1','[::1]'].includes(hostname)&&new URLSearchParams(search).get('bike')==='1'
}

export class BikeHire{
  private bike:Bicycle|'walking'|undefined
  get active(){return this.bike!==undefined}
  get ride(){return this.bike==='walking'?undefined:this.bike}
  get pushing(){return this.bike==='walking'}
  private origin?:{station:Station;index:number;taken:number}
  reset(){
    if(this.origin)changeStock(this.origin.station,1,this.origin.index)
    this.origin=undefined
    this.bike=undefined
  }
  constructor(private readonly rows:readonly Station[]=stations){}

  leaving(station:Station,elapsed:number){
    return this.origin?.station===station&&elapsed-this.origin.taken<5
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
      if(this.bike&&row.bikes>=row.docks){full=true;continue}
      if(!this.bike&&!row.bikes)continue
      near=along/.75+(row.docks-1)/2
      nearest=row
      best=distance
    }
    if(nearest)return {station:nearest,near,label:this.bike?'Return bike':'Take a bike'}
    if(this.ride)return {label:'Get off',full}
    if(this.pushing)return {label:'Ride bike',full}
  }

  use(offer:BikeOffer,p:Place,elapsed=0){
    switch(offer.label){
      case 'Take a bike':{
        if(this.bike)return
        const index=changeStock(offer.station,-1,offer.near)
        if(index===undefined)return
        this.origin={station:offer.station,index,taken:elapsed}
        p.pitch=-.065
        this.bike=new Bicycle(p.bearing)
        break
      }
      case 'Return bike':
        if(!this.bike||changeStock(offer.station,1,offer.near)===undefined)return
        this.origin=undefined
        this.bike=undefined
        break
      case 'Get up':
        if(this.ride){
          this.ride.recover()
          p.bearing=this.ride.heading
        }
        break
      case 'Get off':
        if(this.ride)this.bike='walking'
        break
      case 'Ride bike':
        if(!this.pushing)return
        p.pitch=-.065
        this.bike=new Bicycle(p.bearing)
        break
    }
  }
}

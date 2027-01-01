import {smooth} from '../../../core/route.js'
import {SIZE,type Tile} from '../../../town/ground/spatial.js'
import {carInBay} from '../../../town/streets/bay.js'
import {overlaps} from '../index.js'
import type {FleetCar} from './fleet.js'
import type {Flow} from './index.js'

/** Vans of the shops flash the lamps of both sides, as HAZARD in fleet.ts says. */
const HAZARD=2
/** Shapes of coachwork.ts that deliver and that wait for a fare. */
const VAN=4,TAXI=5
/** Metres from a shop door to the van that serves it, and up to which the lamps of a car at the kerb are drawn. */
const SHOP=18,SEEN=300
/** Metres of street that have only one such van. */
const ROUND=90
/** Seconds between two departures from a bay by day, how long before one the traffic takes the car over, and how long its driver signals. */
const STAY=1500,SOON=420,READY=6
/** Seconds after which the cars of a tile are looked over again, and metres from the player at which that may be.
 * At first sight of a tile many of its streets are still too far off to have cars. */
const AGAIN=20,AWAY=60
/** Metres from the middle of a car to its axles, and those it drives until it is in its lane. */
export const AXLE=1.4,PULL=8
/** How much of the way to its lane is left for an axle after so many metres. */
export const aside=(way:number)=>1-smooth(way/PULL)

type Bay=Tile['props'][number]
type Car=ReturnType<typeof carInBay>
interface Standing {id:string;number:number;car:Car;role:'van'|'taxi'|'leaver';due:number}
interface Row {at:number;cars:Standing[]}
interface Streets {tiles:ReadonlyMap<string,Tile>}
interface Focus {x:number;z:number}

/**
 * What goes on at the kerb: a van with its hazard lights on by a shop, a taxi that waits, a car that leaves its space.
 * All stand in the bays of the city data, so none is in the way of a tram, a cyclist or anybody on foot, and they
 * look as they did when they were only parked.
 */
export class Kerb {
  /** Whether a shop has its window within so many metres. */
  shop:(tile:Tile,x:number,z:number,reach:number)=>boolean=()=>false
  private rows=new Map<Tile,Row>()
  private at=NaN
  constructor(private readonly flow:Flow,private readonly ground:Streets){}

  begin(){
    for(const tile of this.rows.keys())delete tile.liveBays
    this.rows.clear();this.flow.parking.forget();this.at=NaN
  }
  update(clock:number,focus:Focus){
    const now=Math.floor(clock*2)
    if(now===this.at)return
    if(now<this.at||now-this.at>1200)this.begin()
    this.at=now
    const near=(tile:Tile)=>Math.hypot(Math.max(tile.x-focus.x,0,focus.x-tile.x-SIZE),Math.max(tile.z-focus.z,0,focus.z-tile.z-SIZE))
    for(const tile of this.rows.keys())if(this.ground.tiles.get(tile.key)!==tile)this.rows.delete(tile)
    let next:Tile|undefined,least=SEEN
    for(const tile of this.ground.tiles.values()){
      const row=this.rows.get(tile),d=near(tile)
      if(d<least&&(!row||clock-row.at>AGAIN&&d>AWAY)){least=d;next=tile}
    }
    // One tile at a time. A car only changes hands, so nobody sees it.
    if(next)this.look(next,clock)
    for(const [tile,row] of this.rows)if(near(tile)<SEEN)for(const a of row.cars)if(a.role==='leaver'&&clock>=a.due)this.leave(tile,row,a)
  }
  private look(tile:Tile,clock:number){
    const bays=tile.props.filter(p=>p[0]==='parked_car'),was=this.rows.get(tile)
    // Wait for the streets, which come after the ground.
    if(bays.length&&this.flow.parking.lanes(tile.key)[Symbol.iterator]().next().done)return
    const hour=clock/3600%24,day=hour>=7&&hour<21,open=hour>=7&&hour<18,cars:Standing[]=[]
    const others=({x,z}:Car)=>[cars,...[...this.rows.values()].map(row=>row.cars)].some(row=>row.some(a=>a.role==='van'&&Math.hypot(a.car.x-x,a.car.z-z)<ROUND))
    for(const bay of bays){
      const id=bay[6],old=was?.cars.find(a=>a.id===id)
      if(old){if(old.role!=='leaver'||old.due-clock<SOON)cars.push(old);continue}
      if(tile.emptyBays?.has(id)||tile.liveBays?.has(id)&&was)continue
      const car=carInBay(tile,bay),{h}=car,base={id,number:(h&0x3fffffff)+0x40000000,car}
      const stay=day?STAY:STAY*4,due=Math.ceil((clock-h%stay)/stay)*stay+h%stay
      if(car.shape===VAN&&open&&!(h>>>9&3)&&!others(car)&&this.beside(car)&&this.shop(tile,car.x,car.z,SHOP))cars.push({...base,role:'van',due:0})
      else if(car.shape===TAXI&&!(h>>>9&3)&&this.beside(car))cars.push({...base,role:'taxi',due:0})
      else if(due-clock<SOON&&this.beside(car)&&this.room(tile,bay,car))cars.push({...base,role:'leaver',due})
    }
    this.rows.set(tile,{at:clock,cars})
    const gone=[...tile.liveBays??[]].filter(id=>tile.emptyBays?.has(id))
    if(cars.length||gone.length||tile.liveBays)tile.liveBays=new Set([...cars.map(a=>a.id),...gone])
  }
  /** The lane that the car would drive off into. */
  private beside({x,y,z,tx,tz}:Car){return this.flow.laneBeside(x,y,z,tx,tz)}
  /** Whether a car gets out of its bay in one go, past those that are parked ahead. */
  private room(tile:Tile,bay:Bay,car:Car){
    const lane=this.beside(car)
    if(!lane)return false
    const others=[]
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
      const around=this.ground.tiles.get((tile.i+i)+'_'+(tile.k+k))
      for(const p of around?.props??[])if(p[0]==='parked_car'&&p!==bay&&Math.hypot(p[1]-car.x,p[3]-car.z)<16)
        others.push({x:p[1],y:p[2],z:p[3],tx:Math.cos(p[4]),tz:Math.sin(p[4]),h:2.43,w:.95})
    }
    if(!others.length)return true
    for(let way=.5;way<PULL+2*AXLE;way+=.5){
      // Left of a heading is (tz, -tx).
      const side=lane.across,front=side*(1-aside(way)),rear=side*(1-aside(way-2*AXLE)),on=way
      const fx=car.x+car.tx*(on+AXLE)+car.tz*front,fz=car.z+car.tz*(on+AXLE)-car.tx*front
      const rx=car.x+car.tx*(on-AXLE)+car.tz*rear,rz=car.z+car.tz*(on-AXLE)-car.tx*rear,l=Math.hypot(fx-rx,fz-rz)
      const box={x:(fx+rx)/2,y:car.y,z:(fz+rz)/2,tx:(fx-rx)/l,tz:(fz-rz)/l,h:2.25,w:.9}
      if(others.some(o=>overlaps(box,o)))return false
    }
    return true
  }
  private leave(tile:Tile,row:Row,a:Standing){
    const lane=this.beside(a.car)
    if(!lane||!this.flow.leave(lane,a.number,a.car))return
    row.cars.splice(row.cars.indexOf(a),1)
    this.flow.parking.left(tile,a.id)
  }
  /** Those who stand at the kerb near a place. The ones on their way are among the cars of the road. */
  *visible(clock:number,{x,z}:Focus):Generator<FleetCar>{
    for(const [tile,{cars}] of this.rows)for(const {id,number,car,role,due} of cars){
      const d=(car.x-x)**2+(car.z-z)**2
      if(d>SEEN**2||tile.emptyBays?.has(id))continue
      const ready=role==='leaver'&&clock>due-READY,off=role==='van'||role==='leaver'&&!ready
      yield {id:number,x:car.x,y:car.y,z:car.z,yaw:car.yaw,pitch:car.pitch,speed:0,d,signal:role==='van'?HAZARD:ready?-1:0,
        look:{shape:car.shape,paint:car.paint,h:car.h,off}}
    }
  }
}

import {isTrain} from '../../vehicles/train-type.js'
import type * as T from 'three'
import {Cab} from '../../travel/drive.js'
import {cellKey,type Ground} from '../../town/ground/spatial.js'
import type {Session,SessionTraffic} from '../../travel/session.js'
import type {Antic} from '../../audio/index.js'
import type {Prompt} from '../../ui/prompt.js'
import type {Neighbours} from '../../scene/street.js'
import {breathAll,breathe,exhales} from './breath.js'
import {Crossing,pavement,type Visitors} from './crossing.js'
import {findSite,ParkedCar,type Cue,type Street} from './parked.js'
import {exhaustAll} from './exhaust.js'
import {throwSnow} from './plough.js'
import {createPuffs,type Steam} from './puffs.js'

interface Parts {
  game:Session
  life:Neighbours
  ground:Ground
  sound:{antic(kind:Antic,seconds?:number):void}
  /** Half the length of the player's vehicle. */
  half():number
}
export interface Light {season?:string;night:number}
// A red hatchback, so that something shows under the snow.
const CAR=9052,OWNER=9015

export const lines:Readonly<Record<Exclude<Cue,'seen'|'stopped'|'away'>,string>>={
  window:'Joo joo, kuullaan! / Ja ja, vi hör!',
  report:'Auto kiskoilla, selvä. Etsitään omistaja. / Bil på spåret, uppfattat. Vi letar upp ägaren.',
  sauna:'Anteeksi! Olin saunassa. / Förlåt! Jag satt i bastun.',
  engine:'Kiitos kärsivällisyydestä. / Tack för tålamodet.',
}

/** Breath, sand, snow lorries and the odd badly parked car. */
export function createWinter({game,life,ground,sound,half}:Parts){
  const puffs=createPuffs()
  let last=NaN,trail=0,offer=0,car:ParkedCar|undefined,route='',bell:number|undefined
  let driven=0,due=Infinity,look=0,crossing:Crossing|undefined,choice=0
  const street:Street={
    surface:(x,z,y)=>ground.surface(x,z,y),
    crossing(x,z){
      let near=Infinity
      for(const p of ground.tiles.get(cellKey(x,z))?.props??[])if(p[0]==='zebra')near=Math.min(near,Math.hypot(p[1]-x,p[3]-z))
      return near
    }
  }
  let rolling=false
  const winter={
    /** From an open sauna door, off warm shoulders, or out of the flue of a stove. */
    steam(x:number,y:number,z:number,dx:number,dz:number,from:Steam){
      if(!rolling)return
      // The air stops a puff within a metre, so a column starts at several heights, each wider and thinner than the last.
      if(from==='flue')for(let i=0;i<5;i++)puffs.add('steam',game.clock-.12-i*.07,x+dx*.42*i,y+.62*i,z+dz*.42*i,dx,1.75,dz,1.5,.2+.2*i,.62+.3*i,.46-.075*i)
      else if(from==='door')puffs.add('steam',game.clock-.12,x,y,z,dx,1.05,dz,2.05,.77,1.86,.57)
      else puffs.add('steam',game.clock-.12,x,y,z,dx,1.9,dz,1.65,.27,.92,.66)
    },
    puffs,
    /** Told about everything worth a caption. */
    on:undefined as ((cue:Cue)=>void)|undefined,
    random:Math.random as ()=>number,
    /** For checks: leave a car at the next place that fits. */
    summoned:false,
    visitors:undefined as Visitors|undefined,
    get crossing(){return crossing},
    /** Something else goes wrong on this trip, so nobody parks badly now. */
    quiet:false,
    get car(){return car},
    /** A new journey. About one winter drive in four meets a car. */
    reset(){
      drop()
      life.lastGeese=life.lastFamily=undefined
      life.lastMovers=life.lastSofa=undefined
      last=NaN;trail=offer=driven=look=0
      choice=winter.random()
      due=choice<.25?450+1100*winter.random():Infinity
      puffs.clear()
    },
    prompt():{urgent:boolean;prompt:Prompt}|undefined{
      if(game.mode!=='drive')return
      if(car?.waiting)return {urgent:true,prompt:car.rings?{action:'transfer',label:'Report the car'}:{action:'bell',label:'Ring the bell'}}
      return offer>0?{urgent:true,prompt:{action:'transfer',label:'Sand the rails'}}:undefined
    },
    /** Returns true when the main button did something here. */
    action(name:string){
      if(name!=='transfer'||game.mode!=='drive'||!(game.train instanceof Cab))return false
      if(car?.waiting&&car.rings)return car.report()
      if(!game.train.dropSand())return false
      offer=0
      return true
    },
    /** One frame, after the vehicles have moved and before the street is drawn. */
    update(dt:number,{season,night}:Light,camera:T.PerspectiveCamera){
      const now=game.clock,step=now-last,flows=step>0&&step<1,before=last
      rolling=flows&&Math.floor(now*3)!==Math.floor(before*3)
      last=now
      const cold=season==='winter',t=game.train
      if(flows&&game.mode==='drive'&&t instanceof Cab){
        offer=t.slip>.35&&t.sand<=0?.7:Math.max(0,offer-dt)
        driven+=Math.abs(t.speed)*step
        if(t.sand>0&&Math.abs(t.speed)>.2)sand(t,now,step)
      }else offer=0
      if(cold&&flows){
        breathAll(puffs,life.people,camera.position,before,now)
        exhaustAll(puffs,life.cars,camera.position,before,now)
        throwSnow(puffs,life.cars,camera.position,now,step)
        const w=game.walker
        if(game.mode==='walk'&&game.view==='walk'&&w&&exhales(5,game.pace,before,now)){
          const e=camera.matrixWorld.elements,l=Math.hypot(e[8],e[10])||1,dx=-e[8]/l,dz=-e[10]/l
          breathe(puffs,now,camera.position.x+dx*.32,camera.position.y-.13,camera.position.z+dz*.32,dx,dz,game.pace,.2)
        }
      }
      if(!game.work)park(season,flows?step:0,now)
      puffs.update(now,night)
    },
    dispose(){drop();puffs.dispose()},
  }
  // Two sanders on each side, and what they leave on the rail.
  function sand(t:Cab,now:number,step:number){
    const along=half()-2.6,dir=t.direction,v=t.speed,{s}=game.car
    for(const at of [along*dir,-along*.35*dir])for(const side of [-.5,.5])for(let n=Math.floor(step*42+Math.random());n>0;n--){
      const p=game.route.pose(s+at+.5*dir,side),f=.35+.3*Math.random(),w=()=>(Math.random()-.5)*.35
      puffs.add('grain',now-step*Math.random(),p.x,p.y+.36,p.z,p.tx*v*f+w(),-.6,p.tz*v*f+w(),.26,.03,.06,.95)
      if(n%3===0)puffs.add('dust',now,p.x-p.tz*side*1.7,p.y+.12,p.z+p.tx*side*1.7,p.tx*v*.5-p.tz*side*1.6,.35,p.tz*v*.5+p.tx*side*1.6,1.1,.18,.75,.3)
    }
    trail+=Math.abs(v)*step
    if(trail<.7)return
    trail=0
    for(const side of [-.5,.5]){
      const p=game.route.pose(s+along*dir,side)
      puffs.add('trail',now,p.x,p.y+.035,p.z,p.tx,0,p.tz,14,.26,.32,.85)
    }
  }
  function drop(){
    crossing?.dispose(life)
    crossing=undefined
    car=undefined
    game.obstacle=undefined
    life.extra.cars.length=life.extra.people.length=life.extra.boxes.length=0
  }
  /** Service trams on the same track, as metres ahead of a point on the player's route. */
  function onTrack(entry:SessionTraffic,from:number,to:number){
    if(entry.uid===game.controlled||entry.uid===game.displaced)return
    const p=game.routes[entry.key].pose(entry.s),hit=game.route.nearest(p.x,p.z,from,to)
    if(hit.distance<2.2&&Math.abs(game.route.pose(hit.s).y-p.y)<3)return hit.s
  }
  function place(visitors?:Visitors){
    const t=game.train
    let site=findSite(game.route,street,t.s+210,t.s+330),end:number|undefined
    if(visitors)while(site){
      end=pavement(game.route,street,site.s)
      if(end)break
      site=findSite(game.route,street,site.s+7,t.s+330)
    }
    if(!site)return
    const p=game.route.pose(site.s)
    if(visitors==='geese'&&life.lastFamily&&Math.hypot(p.x-life.lastFamily.x,p.z-life.lastFamily.z)<450)return
    if(visitors==='movers'&&life.lastSofa&&Math.hypot(p.x-life.lastSofa.x,p.z-life.lastSofa.z)<450)return
    if(life.cars.some(a=>(a.x-p.x)**2+(a.z-p.z)**2<17**2)||life.roadUsers?.some(a=>(a.x-p.x)**2+(a.z-p.z)**2<17**2))return
    if(game.traffic.some(e=>onTrack(e,t.s+10,site.s+60)!==undefined))return
    route=game.key
    bell=game.lastBellTime
    if(visitors&&end){
      if(visitors==='geese')life.lastGeese=p
      if(visitors==='movers')life.lastMovers=p
      crossing=new Crossing(game.route,site.s,visitors,end)
    }else car=new ParkedCar(game.route,site,cue=>{
      if(cue==='report'||cue==='engine')sound.antic(cue==='report'?'radio':'engine')
      winter.on?.(cue)
    })
    life.stories?.action(visitors==='geese'?'family':visitors==='movers'?'sofa':'parked',game.clock)
    const obstacle=car??crossing
    game.obstacle=(s,direction)=>direction>0&&obstacle&&game.key===route?obstacle.room(s,half()):Infinity
    winter.visitors=undefined
    due=Infinity
    winter.summoned=false
  }
  function park(season:string|undefined,step:number,now:number){
    const obstacle=car??crossing
    if(!obstacle){
      if(!step||winter.quiet||game.mode!=='drive'||isTrain(game.stock))return
      // One chance per journey. Visitors are rarer than badly parked cars in snow.
      const cold=season==='winter'
      if(!winter.summoned&&!winter.visitors&&(driven<=due||!cold&&choice>=.09))return
      if((look-=step)>0)return
      look=1
      const birds=season==='spring'||season==='summer'
      place(winter.visitors??(cold?undefined:birds&&choice<.055?'geese':'movers'))
      return
    }
    if(game.key!==route)return drop()
    if(game.lastBellTime!==bell){bell=game.lastBellTime;obstacle.ring()}
    let ahead=Infinity
    if(step){
      for(const e of game.traffic){
        const s=onTrack(e,obstacle.s-60,obstacle.s+60)
        if(s===undefined)continue
        if(s>obstacle.s)ahead=Math.min(ahead,s-obstacle.s-20)
        // Another line joins behind the car. It cannot wait for the owner.
        else if(s>game.train.s+20)obstacle.hurry()
      }
      if(car?.phase==='leaving'){
        const p=car.pose
        for(const a of life.roadUsers??[]){
          const x=a.x-p.x,z=a.z-p.z,far=x*p.tx+z*p.tz
          if(far>0&&far<40&&Math.abs(z*p.tx-x*p.tz)<1.7)ahead=Math.min(ahead,far-4.6)
        }
      }
      obstacle.update(step,game.mode==='drive'?game.train:{s:game.train.s,speed:0},ahead)
    }
    if(!car){
      if(!crossing||crossing.clear&&game.train.s>crossing.s+60)return drop()
      life.extra.people.length=life.extra.boxes.length=0
      crossing.draw(life,street)
      return
    }
    if(car.phase==='gone')return drop()
    const p=car.pose,yaw=Math.atan2(-p.tx,-p.tz),{cars,people,boxes}=life.extra
    cars.length=people.length=boxes.length=0
    cars.push({id:CAR,type:'car',x:p.x,y:p.y,z:p.z,yaw,speed:car.speed,snowed:true,braking:car.phase==='inside'})
    boxes.push({x:p.x,y:p.y,z:p.z,tx:p.tx,tz:p.tz,h:2.25,w:.95,speed:car.speed})
    const owner=car.owner()
    if(!owner)return
    people.push({id:OWNER,...owner,y:ground.surface(owner.x,owner.z,owner.y).y,speed:3.5,pose:'walk',robe:true})
    // Still steaming.
    if(step&&Math.random()<step*30)puffs.add('breath',now,owner.x+(Math.random()-.5)*.4,owner.y+.7+Math.random()*.9,owner.z+(Math.random()-.5)*.4,
      0,.8,0,1.7,.3,1.05,.2)
  }
  return winter
}

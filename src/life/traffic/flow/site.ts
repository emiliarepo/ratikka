import {SIZE,cellKey,type Ground} from '../../../town/ground/spatial.js'
import {frame} from '../../../town/places/junatie/surface.js'
import {close,type Net} from './net.js'
import type {Site} from './lanes.js'

type Cars=readonly (readonly [x:number,z:number,cos:number,sin:number])[]
const parked=new WeakMap<object,Cars>(),PAVEMENT=10
/** Whether a car in a marked bay stands within these metres, along it and to its side. */
function taken(tile:{props?:readonly (readonly [string,number,number,number,number,number,string,...unknown[]])[]},x:number,z:number,along:number,side:number){
  let cars=parked.get(tile)
  if(!cars){
    const rows=new Map<string,{seat:number;x:number;z:number;c:number;s:number}[]>()
    for(const [kind,x,,z,yaw,,id] of tile.props??[])if(kind==='parked_car'&&id.startsWith('bay:')){
      const cut=id.lastIndexOf(':'),row=id.slice(0,cut),car={seat:+id.slice(cut+1),x,z,c:Math.cos(yaw),s:Math.sin(yaw)}
      rows.get(row)?.push(car)??rows.set(row,[car])
    }
    const all:(readonly [number,number,number,number])[]=[]
    for(const row of rows.values()){
      row.sort((a,b)=>a.seat-b.seat)
      for(const [i,{x,z,c,s}] of row.entries()){
        all.push([x,z,c,s])
        // An empty bay between two cars is no way through either.
        const next=row[i+1],gap=next?Math.hypot(next.x-x,next.z-z):0
        if(gap<20)for(let d=1.5;d<gap;d+=1.5)all.push([x+(next.x-x)*d/gap,z+(next.z-z)*d/gap,c,s])
      }
    }
    parked.set(tile,cars=all)
  }
  return cars.some(([u,v,c,s])=>Math.abs((x-u)*c+(z-v)*s)<along&&Math.abs((z-v)*c-(x-u)*s)<side)
}

// The rebuilt motorway at Kalasatama brings its own cars on its own deck.
export function reserveMotorway(net:Net,ground:Ground){
  if(!ground.junatie)return
  const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
  close(net,(x,z,tx,tz)=>{
    const dx=x-frame.x,dz=z-frame.z,u=c*dx+s*dz,v=c*dz-s*dx
    return u>-500&&u<700&&v>-75&&v<45&&Math.abs(tx*c+tz*s)>.9
  })
}

// Tiles near the player and the distant relief everywhere else.
export function createSite(ground:Ground,horizon:{step:number;h:ArrayLike<number>},bounds:readonly number[]):Site{
  const {step,h}=horizon,[x0,z0,x1]=bounds,wide=Math.round((x1-x0)/step)+1,deep=Math.floor(h.length/wide)
  return {
    surface:(x,z,y)=>ground.surface(x,z,y),
    deck:(x,z,y)=>(ground.levels.at(x,z,y)??ground.levels.secondary(x,z,y)??ground.levels.at(x,z)??ground.levels.secondary(x,z))?.y,
    parked(x,z){
      const tile=ground.tiles.get(cellKey(x,z))
      return !!tile&&taken(tile,x,z,2.15,.875)
    },
    relief(x,z){
      const u=(x-x0)/step,v=(z-z0)/step,i=Math.floor(u),j=Math.floor(v)
      if(i<0||j<0||i>=wide-1||j>=deep-1)return
      const s=u-i,t=v-j,o=j*wide+i
      return ((h[o]*(1-s)+h[o+1]*s)*(1-t)+(h[o+wide]*(1-s)+h[o+wide+1]*s)*t)*.01
    },
    paving(x,z){
      const tile=ground.tiles.get(cellKey(x,z))
      if(!tile)return
      const last=SIZE*tile.factor-1,f=tile.factor
      const u=Math.max(0,Math.min(last,Math.floor((x-tile.x)*f))),v=Math.max(0,Math.min(last,Math.floor((z-tile.z)*f)))
      // Traffic keeps to what the parked cars and the gaps in front of them leave of the road.
      return taken(tile,x,z,3.2,1)?PAVEMENT:tile.ground[(1+v)*tile.dim+u+1]
    },
  }
}

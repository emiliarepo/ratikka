import {SIZE,cellKey,type Ground} from '../../../town/ground/spatial.js'
import {frame} from '../../../town/places/junatie/surface.js'
import {close,type Net} from './net.js'
import type {Site} from './lanes.js'

type Cars=readonly (readonly [x:number,z:number,cos:number,sin:number])[]
const parked=new WeakMap<object,Cars>(),PAVEMENT=10
/** Whether a car in a marked bay, or the gap in front of it, takes this bit of the road. */
function taken(tile:{props?:readonly (readonly [string,number,number,number,number,number,string,...unknown[]])[]},x:number,z:number){
  let cars=parked.get(tile)
  if(!cars)parked.set(tile,cars=(tile.props??[]).filter(p=>p[0]==='parked_car'&&p[6].startsWith('bay:')).map(([,x,,z,yaw])=>[x,z,Math.cos(yaw),Math.sin(yaw)]))
  return cars.some(([u,v,c,s])=>Math.abs((x-u)*c+(z-v)*s)<3.2&&Math.abs((z-v)*c-(x-u)*s)<1)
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
      // Traffic keeps to what the parked cars leave of the road.
      return taken(tile,x,z)?PAVEMENT:tile.ground[(1+v)*tile.dim+u+1]
    },
  }
}

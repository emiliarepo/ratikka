import {finite, list, numbers, record} from '../../../core/rc.js'
import {radius} from '../../buildings/walls.js'

export type Road=[u:number,y:number,north:number,left:number,median:number,right:number,south:number]
export type Ramp=[u:number,y:number,north:number,south:number]
type Pier=[u:number,v:number,y:number,width:number,depth:number,drop:number]
type Stair=[u:number,y:number,v:number,end:number,top:number,side:number]
type Bent=[u:number,v:number,y:number,size:number]
type Crown=[u:number,v:number,y:number]
type Lamp=[source:string,u:number]
export interface Junatie {road:Road[],ramp:Ramp[],columns:Pier[],lamps:Lamp[],wing:Crown[],spur:Ramp[],bents:Bent[],stairs:Stair[]}

function crown(p:unknown):p is Crown{
  return numbers(p)&&p.length===3&&p[0]>=-65&&p[0]<=-54&&p[1]>=37&&p[1]<53&&p[2]>=6&&p[2]<=12
}
function lamp(p:unknown):p is Lamp{
  return list(p)&&p.length===2&&typeof p[0]==='string'&&finite(p[1])&&p[1]>=-96&&p[1]<=573
}
const angle=Math.atan2(.222,.975), C=Math.cos(angle), S=Math.sin(angle)
export const frame={x:1742,z:-1942,angle}

function road(p:unknown):p is Road{
  return numbers(p)&&p.length===7&&p[2]>=-5&&p[6]<=38&&p[3]-p[2]>3&&
    p[4]-p[3]>9&&p[5]-p[4]>9&&p[6]-p[5]>4
}
function ramp(p:unknown):p is Ramp{
  return numbers(p)&&p.length===4&&p[2]>=-7.3&&p[3]<=-1&&p[3]-p[2]>4
}
function spur(p:unknown):p is Ramp{
  return numbers(p)&&p.length===4&&p[2]>=-50&&p[3]<=11&&p[3]-p[2]>10&&p[3]-p[2]<12
}
function stair(p:unknown):p is Stair{
  return numbers(p)&&p.length===6&&p[0]>=-424&&p[0]<=-423&&p[3]>=-437&&p[3]<=-435&&
    p[1]>=3&&p[1]<=4&&p[4]>=11&&p[4]<12&&p[2]>-51&&p[2]<-34&&Math.abs(p[2]-p[5])<2
}
function bent(p:unknown):p is Bent{
  return numbers(p)&&p.length===4&&p[0]>=-433&&p[0]<=-269&&p[1]>=-50&&p[1]<11&&
    p[2]>9&&p[2]<12&&p[3]>1&&p[3]<2
}
function pier(p:unknown):p is Pier{
  return numbers(p)&&p.length===6&&p[0]>=-96&&p[0]<=573&&p[1]>=-8&&p[1]<=38&&
    p[2]>3&&p[2]<13&&p.slice(3).every(n=>n>0&&n<3)
}
function rows<T extends Road|Ramp>(value:unknown,test:(row:unknown)=>row is T,
                                   start:number,end:number):value is T[]{
  if(!list(value)||value.length<2||value.length>512||!value.every(test))return false
  return value[0][0]===start&&value[value.length-1][0]===end&&
    value.every(([u,y],i)=>y>=3&&y<13&&(!i||u>value[i-1][0]))
}

function seams(rows:Road[]){
  const i=rows.findIndex(([u])=>u===-38)
  if(i<0||rows[i+1]?.[0]!==222)return false
  return rows.slice(i,i+2).every(([,y,n,l,m,r,s])=>
    y===12.8&&n===-2&&l===3.18&&m===16.075&&r===29&&s===35)
}

export function readJunatie(paths:unknown):Junatie|undefined{
  if(!record(paths)||paths.junatie===undefined)return
  const p=paths.junatie
  if(!record(p)||!rows(p.road,road,-96,573)||!seams(p.road)||
     !rows(p.ramp,ramp,292.65,435)||
     !rows(p.spur,spur,-433,-269)||!list(p.bents)||p.bents.length!==5||!p.bents.every(bent)||
     !list(p.stairs)||p.stairs.length!==2||!p.stairs.every(stair)||
     !list(p.wing)||p.wing.length<2||p.wing.length>16||!p.wing.every(crown)||
     !list(p.lamps)||p.lamps.length>32||!p.lamps.every(lamp)||
     !list(p.columns)||p.columns.length>100||!p.columns.every(pier))
    throw Error('Bad Junatie section')
  return {road:p.road,ramp:p.ramp,columns:p.columns,lamps:p.lamps,wing:p.wing,spur:p.spur,bents:p.bents,stairs:p.stairs}
}

function segment(rows:Road[]|Ramp[],u:number){
  let lo=0,hi=rows.length-1
  while(hi-lo>1){
    const i=(hi+lo)>>1
    if(rows[i][0]<=u)lo=i
    else hi=i
  }
  return lo
}

export function section(rows:Road[],u:number):Road{
  const i=segment(rows,u),a=rows[i],b=rows[i+1],t=(u-a[0])/(b[0]-a[0])
  const at=(k:number)=>a[k]+(b[k]-a[k])*t
  return [u,at(1),at(2),at(3),at(4),at(5),at(6)]
}

export function narrow(rows:Ramp[],u:number):Ramp{
  const i=segment(rows,u),a=rows[i],b=rows[i+1]
  const t=(u-a[0])/(b[0]-a[0]),at=(k:number)=>a[k]+(b[k]-a[k])*t
  return [u,at(1),at(2),at(3)]
}

// A height-bearing query always selects the traveller's level. For a fresh
// ground probe keep the streets under REDI and Capellan puistotie accessible.
export function surface(model:Junatie,x:number,z:number,near:number){
  const dx=x-frame.x,dz=z-frame.z,u=C*dx+S*dz,v=C*dz-S*dx
  if(u< -437||u>573||v< -53||v>38)return
  if(u<=-423){
    for(const [a,base,n,b,top,s] of model.stairs){
      if(u>b&&u<a){
        const t=(u-a)/(b-a),d=Math.abs(v-(n+(s-n)*t))
        if(d>1.16)continue
        const y=base+(top-base)*t
        if(finite(near)&&Math.abs(near-y)>1.25)continue
        return {x,z,y,blocked:d>1.08-radius,id:10,kind:'walk',object:model.stairs,
          source:n>-40?'w17366344':'w37624660'}
      }
    }
    if(u< -433)return
  }
  if(u<=-269){
    // No sidewalk on this two-lane bridge. Never divert a ground query
    // from the street and cycle tracks below it.
    if(!finite(near))return
    const [,y,n,s]=narrow(model.spur,u)
    if(v<n||v>s||Math.abs(near-y)>1.25)return
    return {x,z,y,blocked:v<n+.48+radius||v>s-.48-radius,id:7,kind:'road',
      object:model.spur,source:'w17436865'}
  }
  if(u< -96||v< -7.3)return
  const known=finite(near),merge=u>=424&&u<=435
  if(u>=292.65&&u<=435&&v< -1.15){
    const [,y,n,s]=narrow(model.ramp,u)
    if(v>=n&&v<=s&&(!known||Math.abs(near-y)<1.25)){
      const blocked=v<n+.15+radius||(!merge&&v>s-.15-radius)||u>435-.15-radius
      return {x,z,y,blocked,id:24,kind:'walk',object:model.ramp,source:'w265932306'}
    }
  }
  if(!known&&u> -56&&u<310)return
  const [,level,n,left,mid,right,s]=section(model.road,u)
  if(v<n||v>s)return
  const walk=v<left||v>right,y=level+(walk ? .06 : 0)
  if(known&&Math.abs(near-y)>1.25)return
  const blocked=(!merge&&v<n+.55+radius)||v>s-.55-radius||Math.abs(v-mid)<.275+radius||
    Math.abs(v-left)<.18+radius||Math.abs(v-right)<.18+radius
  return {x,z,y,blocked,id:walk?23:7,kind:walk?'walk':'road',object:model.road,
    source:u>=222?'w442578579':u>=-38?'w1069670013':v>mid?'s64919':'s64918'}
}

import * as T from 'three'
import {clamp} from '../core/route.js'
import {MOVING,WINDOW} from '../render/gpu/lamplight.js'
import {SHADES,type Upright} from '../render/gpu/panes.js'
import type {Lamp} from '../render/optics/lamps.js'
import type {Bystander,Solids} from '../town/ground/solids.js'
import {sideOf,type DoorState} from '../vehicles/saloon/index.js'
import {interior,type Stock} from '../vehicles/stock.js'
import {isTrain} from '../vehicles/train-type.js'

interface Car {stock:Stock;halfWidth:number;sections:readonly {group:T.Object3D;length:number}[]}
/** How brightly an open door shines, which shows the ceiling lamps, and the share of that through tinted glass. More than this share, and the bars of
 * a railing beside the tram turn white and flash past whoever sits at the window. */
const FACE=38,GLASS=.05
/** The share through the tinted glass of a whole row of windows. New snow throws nearly all of it back, and with more of it the field beside a tram is one white floor. */
const ROW=.02
/** The same for whoever looks on from outside where no snow lies. A lit saloon shows about 50 cd/m² and its glass lets six tenths of that out. Two metres
 * beside a tram that is about 10 lux, where the lamps of a main street give 15 to 20, and it is much of what the shadow of the tram has left. */
export const FROM_STREET=.24
/** Metres that this light reaches from an open door and from the rest, and the watts that a lamp needs to be as bright from afar as a square metre of such a window. */
const REACH=9,NEAR=5,PASSES=8,WATT=1/(2.8*Math.PI)
/** Metres of a window, of the cab at each end, which is dark, and of the wall between the last window and a door or a joint. */
const PITCH=1.5,CAB=1.9,WALL=.3
const at=new T.Vector3(),out=new T.Vector3()

/** The light that falls out of a tram or a train: the windows between two doors throw their panes on the ground and a door throws a patch, which grows
 * while it opens and reaches down to its floor. People and bins that stand there throw shadows. */
export function saloonLight(list:Lamp[],{stock,halfWidth,sections}:Car,state:DoorState&{doors?:number;lamps?:string},beam:number,standing:readonly Upright[]=[],row=ROW){
  const {doors,centres}=interior(stock),sill=isTrain(stock)?.55:.36,open=sideOf(state),share=clamp(state.doors??0,0,1)
  for(const [i,{group,length}] of sections.entries()){
    group.updateWorldMatrix(true,false)
    const pane=(side:number,from:number,to:number,low:number,high:number,glow:number,parts:number,/** Which end it closes, if it is no side window. */end=0)=>{
      const wide=to-from,area=wide*(high-low)*WATT
      at.set(end?(from+to)/2:side*halfWidth,(low+high)/2,end?end*length/2:(from+to)/2).applyMatrix4(group.matrixWorld)
      out.set(end?0:side,0,end).transformDirection(group.matrixWorld)
      const {x,y,z}=at,{x:u,z:v}=out,near:[number,Upright][]=[]
      for(const one of standing){
        const dx=one[0]-x,dz=one[2]-z,before=dx*u+dz*v,aside=Math.abs(dx*v-dz*u)-wide/2
        if(before>0&&before<4&&aside<1.5&&Math.abs(one[1]-y)<3)near.push([Math.hypot(before,Math.max(0,aside)),one])
      }
      near.sort(([a],[b])=>a-b)
      list.push([x,y,z,glow===row&&row>GLASS?PASSES:NEAR+(REACH-NEAR)*Math.max(0,glow-GLASS)/(1-GLASS),beam*FACE*glow*area,1,.86,.66,Math.atan2(u,v)+WINDOW+MOVING,[wide/2,(high-low)/2,1/area,parts,near.slice(0,SHADES).map(([,one])=>one)]])
    }
    // The saloon shines through the empty cab at the rear as well, and the shadow of a tram often falls behind it. The driver sits in the dark.
    if(row>GLASS&&!isTrain(stock)&&i===(state.flip?0:sections.length-1)&&state.lamps!=='front'&&state.lamps!=='none')
      pane(0,.2-halfWidth,halfWidth-.2,sill+.8,sill+2,row,1,state.flip?-1:1)
    for(const side of [-1,1]){
      // The glass of a shut door is one more window in the row, which saves most of the price. An open one reaches down to the floor.
      const ajar=side===open&&share>0,own=!ajar?[]:doors.filter(d=>d.section===i&&d.side===side).map(d=>({z:d.z-centres[i],half:d.width/2,step:d.sill??sill})).sort((a,b)=>a.z-b.z)
      let from=(i===0?CAB:WALL)-length/2
      for(const {z,half} of [...own,{z:length/2-(i===sections.length-1?CAB:WALL)+WALL,half:0}]){
        const to=z-half-WALL
        if(to-from>.9)pane(side,from,to,sill+.8,sill+2,row,clamp(Math.round((to-from)/PITCH),1,15))
        from=Math.max(from,z+half+WALL)
      }
      for(const {z,half,step} of own)pane(side,z-half,z+half,step+.8*(1-share),sill+2-.15*share,GLASS+(1-GLASS)*share,1)
    }
  }
}

/** Everybody and everything around the eye that can stand in this light. What does not move is looked up again every few metres. */
export function createStanding(){
  const from=new T.Vector3(Infinity,0,0),fixed:Upright[]=[],all:Upright[]=[]
  let since=0
  return (eye:T.Vector3,solids:Pick<Solids,'within'>|undefined,people:readonly Bystander[])=>{
    if(from.distanceToSquared(eye)>16||since++>120){
      from.copy(eye)
      since=fixed.length=0
      for(const {x,y,z,r,high=3} of solids?.within(eye,40)??[])fixed.push([x,y,z,high,r])
    }
    all.length=0
    for(const {x,y,z,aboard} of people)if(!aboard&&(x-eye.x)**2+(z-eye.z)**2<1600)all.push([x,y,z,1.74,.2])
    all.push(...fixed)
    return all
  }
}

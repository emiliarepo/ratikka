import * as T from 'three'
import {clamp} from '../core/route.js'
import {MOVING,WINDOW} from '../render/gpu/lamplight.js'
import type {Lamp} from '../render/optics/lamps.js'
import {sideOf,type DoorState} from '../vehicles/saloon/index.js'
import {interior,type Stock} from '../vehicles/stock.js'
import {isTrain} from '../vehicles/train-type.js'

interface Car {stock:Stock;halfWidth:number;sections:readonly {group:T.Object3D;length:number}[]}
/** How brightly the windows shine, a shut door with its narrower glass, and an open one that shows the ceiling lamps. */
const FACE=12,SHUT=.55,OPEN=1.8
/** Metres that this light reaches, and the watts that a lamp needs to be as bright from afar as a square metre of such a window. */
const REACH=10,WATT=1/(2.8*Math.PI)
const at=new T.Vector3(),out=new T.Vector3()

/** The light that falls out of a tram or a train: one band of windows along each side of every body, which follows it through a bend, and
 * a patch before each door, which grows while the door opens. */
export function saloonLight(list:Lamp[],{stock,halfWidth,sections}:Car,state:DoorState&{doors?:number},beam:number){
  const {doors,centres}=interior(stock),sill=isTrain(stock)?.55:.36,open=sideOf(state),share=clamp(state.doors??0,0,1)
  for(const [i,{group,length}] of sections.entries()){
    group.updateWorldMatrix(true,false)
    const pane=(side:number,z:number,low:number,high:number,wide:number,glow:number)=>{
      at.set(side*halfWidth,(low+high)/2,z).applyMatrix4(group.matrixWorld)
      out.set(side,0,0).transformDirection(group.matrixWorld)
      const area=wide*(high-low)*WATT
      list.push([at.x,at.y,at.z,REACH,beam*FACE*glow*area,1,.86,.66,Math.atan2(out.x,out.z)+WINDOW+MOVING,[wide/2,(high-low)/2,1/area]])
    }
    for(const side of [-1,1])pane(side,0,sill+.8,sill+2,length-.5,1)
    for(const {section,side,z,width,sill:step=sill} of doors)if(section===i)
      pane(side,z-centres[i],step,step+1.85,width,side===open?SHUT+(OPEN-SHUT)*share:SHUT)
  }
}

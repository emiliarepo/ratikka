import * as T from 'three'
import {BLOCKS,SHADES,type Block,type Pane,type Upright} from '../gpu/panes.js'
import {WINDOW} from '../gpu/lamplight.js'
import type {CinemaFrame} from './cinema.js'
import type {Lamp} from './lamps.js'
import {bounds} from './velocity.js'

/** Metres before a shop within which people and vehicles throw shadows, and how far to the side of the glass. */
const PEOPLE=7,CARS=16,ASIDE=1.5
/** Share of the way to the first one that finds no place, from which a shadow fades. Nothing springs up when somebody walks by. */
const LEAVES=.7
type Parked=Readonly<{at:T.Matrix4;half:readonly [number,number]}>
interface Tile {props?:{userData:object}|null}

/** The nearest `most` of them, each with how much of its shadow shows. */
export function nearest<A>(all:{far:number;one:A}[],most:number){
  all.sort((a,b)=>a.far-b.far)
  const end=all.length>most?all[most].far:Infinity
  return all.slice(0,most).map(({far,one})=>[one,end===Infinity?1:1-T.MathUtils.smoothstep(far,end*LEAVES,end)] as const).filter(([,much])=>much>.02)
}

/** What stands in the light of the shops: people, and trams and cars as boxes. Parked cars too. */
export function createShopShade(city:{active:ReadonlyMap<string,Tile>;changed?:number}){
  const people:Upright[]=[],boxes:Block[]=[],still:Block[]=[],way=new T.Vector3()
  let changed=-1,age=0
  function park(){
    // Tiles get their parked cars a little after they come.
    if(changed===(city.changed??0)&&age++<120)return
    changed=city.changed??0
    age=still.length=0
    for(const {props} of city.active.values())for(const {at,half:[wide,long]} of (props?.userData as {parked?:readonly Parked[]}|undefined)?.parked??[]){
      const {elements:e}=at,run=Math.hypot(e[8],e[10])||1
      still.push([e[12],e[13]+.7,e[14],.6,e[8]/run,e[10]/run,wide-.06,long-.05])
    }
  }
  /** Look around once in each picture. */
  function gather({cars,tram,road,people:passers}:Pick<CinemaFrame,'cars'|'tram'|'road'|'people'>){
    people.length=boxes.length=0
    for(const {train} of tram?[{train:tram},...cars??[]]:cars??[])for(const {group,length} of train.sections){
      way.set(0,0,1).applyQuaternion(group.quaternion)
      const run=Math.hypot(way.x,way.z)||1,{x,y,z}=group.position
      boxes.push([x,y+1.77,z,1.53,way.x/run,way.z/run,train.halfWidth-.06,length/2-.05])
    }
    for(const {type,x,y,z,yaw} of road??[])if(type){
      const [long,wide,high]=bounds[type],top=type==='car'?high*.85:high
      boxes.push([x,y+(top+.24)/2,z,(top-.24)/2,Math.sin(yaw),Math.cos(yaw),wide-.06,long-.05])
    }
    for(const {x,y,z,pose,aboard} of passers??[])if(!aboard)people.push([x,y,z,pose==='sit'?1.25:1.7,.2])
    park()
  }
  /** The window of a shop with what stands before it now. */
  function before(x:number,y:number,z:number,ahead:number,pane:Pane):Pane{
    const u=Math.sin(ahead-WINDOW),v=Math.cos(ahead-WINDOW),half=pane[0]
    const near=<A extends readonly number[]>(from:readonly A[],reach:number,size:(one:A)=>number,out:{far:number;one:A}[]=[])=>{
      for(const one of from){
        const dx=one[0]-x,dz=one[2]-z
        if(Math.abs(dx)>reach+half+20||Math.abs(dz)>reach+half+20||Math.abs(one[1]-y)>4)continue
        const big=size(one),out1=dx*u+dz*v-big,aside=Math.abs(dx*v-dz*u)-half-big
        if(out1<reach&&dx*u+dz*v>0&&aside<ASIDE)out.push({far:Math.hypot(Math.max(.3,out1),Math.max(0,aside)),one})
      }
      return out
    }
    const standing=nearest(near(people,PEOPLE,()=>0),SHADES).map(([[px,py,pz,high,wide],much]):Upright=>[px,py,pz,high,wide*much])
    const reachOf=([,,,,a,b,wide,long]:Block)=>Math.abs(a*u+b*v)*long+Math.abs(a*v-b*u)*wide
    const blocks=nearest(near(still,CARS,reachOf,near(boxes,CARS,reachOf)),BLOCKS).map(([[bx,by,bz,high,...rest],much]):Block=>[bx,by-high*(1-much),bz,high*much,...rest])
    return [pane[0],pane[1],pane[2],pane[3],standing,blocks]
  }
  return {gather,before:(...[x,y,z,,,,,,ahead,pane]:Lamp)=>pane&&ahead!==undefined?before(x,y,z,ahead,pane):pane}
}

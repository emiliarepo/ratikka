import {uv} from 'three/tsl'
import {DoubleSide,Group,MeshBasicMaterial,type Vector3Tuple as Point} from 'three'
import {dress,ink} from '../../render/dress.js'
import {batch} from '../artic/geometry.js'
import {notices,NEWS} from '../metro-screens/notices.js'
import type {Look} from '../saloon/daylit.js'
import type {Grid,Hall,Shape,Solid} from '../saloon/gather.js'
import {bar,black,cup,paper,run,solid,steel,windowWall} from '../saloon/railparts.js'
import {CLOTH,LAMP,LINING,SHELL,STEEL,insides,owned,panel,type Fit} from '../saloon/railroom.js'
import type {TrainInterior} from './interior.js'
import {doorPanes,openings,type Leaf} from './saloon.js'

/* The saloon of the Sm5 on Ultra: grey cloth with red rests for the head, a pale blue floor, round windows in smooth walls, and one row of warm lamps
 * sunk into the middle of the ceiling. */

const sides=[-1,1],WALL=1.437,GLASS=1.53,LOW=.6
/** Metres from one lamp to the next. */
const PITCH=1.49
export const colours={wall:0xf0eee8,ceiling:0xe2e1dd,floor:0x9aabbd,cloth:0x6d6974,rest:0x96342f,shell:0xc6c6c4}
export const sm5Fit:Fit={seat:0x6a4148,wall:colours.wall,ceiling:colours.ceiling,lamp:0xfff1da,pitch:PITCH,power:1.55,lacquer:.35,gloss:.75,groove:0,aisle:.42,holes:2}
const grid:Grid={cell:[.27,.18,.27],foot:.45}
const shape:Shape={half:1.43,floor:LOW,edge:3.02,top:3.19,raised:1.1}
export const look:Look={half:1.45,ceiling:3.19,floor:LOW,artic:false,lamps:[[0,.135],[1,0]],tubes:[PITCH,0]}

interface Bay {side:number;left:number;right:number;base:number;top:number;from:number;to:number;high:boolean}
/** Every window of a car with the piece of wall that belongs to it, and the two ends of its room. */
export function plan(i:number,room:TrainInterior){
  const {lengths,centres,doors,floorAt,cabDepth}=room,half=lengths[i]/2,centre=centres[i],end=i===0?-1:i===lengths.length-1?1:0
  const front=end<0?-half+cabDepth:-half,back=end>0?half-cabDepth:half,bays:Bay[]=[]
  for(const side of sides){
    let start=front
    for(const stop of [...doors.filter(d=>d.section===i&&d.side===side).map(d=>d.z-centre),back+.67]){
      const finish=stop-.67,row=openings(room,centre,start,finish)
      for(const [j,{at,left,right}] of row.entries()){
        const high=floorAt(at+centre)>.85
        bays.push({side,left,right,base:high?1.86:1.5,top:high?2.79:2.55,from:j?(row[j-1].right+left)/2:start,to:j<row.length-1?(right+row[j+1].left)/2:finish,high})
      }
      start=stop+.67
    }
  }
  return {bays,front,back,end,centre}
}
/** What decides how light spreads in a car. */
export function hallOf(i:number,room:TrainInterior,leaf:Leaf):Hall{
  const {bays,front,back,end,centre}=plan(i,room),solids:Solid[]=[]
  for(const {section,x,z,facing} of room.seats)if(section===i){
    const y=room.floorAt(z),at=z-centre
    solids.push(solid(x,y+.45,at-facing*.03,.43,.1,.42,colours.cloth),solid(x,y+.86,at+facing*.2,.43,.72,.09,colours.cloth))
  }
  for(const d of room.doors)if(d.section===i)for(const k of sides)solids.push(solid(d.side*1.04,1.04,d.z-centre+k*.738,.8,.86,.04,0xb3bfc0),solid(d.side*1.43,1.8,d.z-centre+k*.738,.14,2.4,.13,colours.wall))
  // Where the floor is high, it fills the car up to there.
  const step=.5
  for(let z=front;z<back;z+=step)if(room.floorAt(z+centre+step/2)>.85){
    const last=solids.at(-1)
    if(last&&last.from[0]<-1.4&&Math.abs(last.to[2]-z)<.01)solids[solids.length-1]={...last,to:[1.43,1.12,z+step]}
    else solids.push(solid(0,.86,z+step/2,2.86,.52,step,colours.floor))
  }
  if(room.wc!==undefined&&i===room.lengths.length/2)solids.push(solid(-.8,1.76,7.75-centre+room.wc,1.3,2.32,2.3,colours.wall))
  return {panes:[...bays.map(({side,left,right,base,top})=>({side,left:left+.03,right:right-.03,base:base+.03,top:top-.03})),
    ...room.doors.filter(d=>d.section===i).flatMap(({side,z})=>doorPanes(leaf,side,z-centre))],solids,from:front,to:back,open:[end<0?'wall':true,end>0?'wall':true],shape,grid}
}

/** The material of what `saloon` still makes by itself, whose cloth knows its own threads. */
export const sewn=()=>owned(dress(new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),{colorNode:panel(ink,uv() as never)}),sm5Fit)
/** The surface of the shared material for a finish of the commuter trains and its colour. */
export const surfaceOf=(finish:number,ink:number,walls:readonly number[])=>finish===2?CLOTH:finish===3?SHELL:finish===4?STEEL:finish===9?LAMP:finish>4&&finish<8||walls.includes(ink)?LINING:0

/** Walls, ceiling, lamps and racks of one car. */
export function shell(i:number,room:TrainInterior){
  const group=new Group(),b=batch(group,insides(sm5Fit,notices(),new MeshBasicMaterial())),{bays,front,back,centre}=plan(i,room)
  group.name='Room'
  for(const side of sides){
    b.surface(LINING)
    // A flat field in the middle, a joint, and a long slope that rolls over into the wall.
    run(b,colours.ceiling,[[.178,3.2],[.78,3.2]],front,back,side)
    b.surface(0)
    run(b,0x6f6d69,[[.78,3.2],[.782,3.209],[.79,3.209],[.792,3.199]],front,back,side,false)
    b.surface(LINING)
    run(b,colours.ceiling,[[.792,3.199],[.9,3.185],[1.05,3.15],[1.2,3.1],[1.33,3.04],[1.4,2.99],[1.43,2.93],[WALL,2.86]],front,back,side)
    // The trough of the lamps.
    run(b,0xb9b4aa,[[.178,3.2],[.172,3.196],[.15,3.214],[.137,3.216]],front,back,side,false)
    for(const {side:s,left,right,base,top,from,to,high} of bays)if(s===side){
      windowWall(b,{side,left,right,base,top},from,to,LOW,2.87,WALL,GLASS,colours.wall,colours.wall,.13,.03)
      b.surface(0)
      b.box(0x8c8982,side*(WALL-.0005),(base+2.87)/2,from,.002,2.87-base+.3,.0035)
      b.box(0x8c8982,side*(WALL-.0005),base-.11,(from+to)/2,.002,.0035,to-from)
      // Warm air comes out of a dark grille along the floor.
      const floor=high?1.12:LOW
      b.box(0x222427,side*(WALL-.004),floor+.12,(from+to)/2,.012,.14,to-from-.05)
      b.surface(STEEL)
      for(let k=0;k<6;k++)b.box(0x6d7072,side*(WALL-.011),floor+.065+k*.022,(from+to)/2,.004,.007,to-from-.06)
      // A coat hook on each post.
      b.rod(0x55585a,[side*WALL,top-.2,from+.02],[side*(WALL-.012),top-.2,from+.02],.021,'paint',24)
      b.rod(steel,[side*(WALL-.01),top-.2,from+.02],[side*(WALL-.05),top-.195,from+.02],.0065,'paint',14)
      b.rod(steel,[side*(WALL-.05),top-.195,from+.02],[side*(WALL-.056),top-.195,from+.02],.0125,'paint',18)
      if(!high)continue
      // The rack: five aluminium boards that rise to a rounded lip, on brackets that sweep up into the ceiling.
      b.surface(STEEL)
      for(let k=0;k<5;k++){
        const x=1.395-k*.083
        b.grid(0xc9cccc,2,7,(c,j)=>[side*(x-.07*j/6),2.872+k*.012+.006*Math.sin(j/6*Math.PI),c?to:from])
      }
      b.grid(0xd4d7d7,2,15,(c,j)=>[side*(.985-.024*Math.cos(j/14*2*Math.PI)),2.94+.017*Math.sin(j/14*2*Math.PI),c?to:from])
      bar(b,[[side*1.43,2.86,from+.03],[side*1.0,2.925,from+.03],[side*1.12,3.09,from+.03],[side*1.24,3.09,from+.03]],.0125,0xc9cccc,.09)
    }
  }
  const first=Math.ceil(front/PITCH)
  for(let n=first-1;n*PITCH<back;n++){
    const from=Math.max(front+.02,n*PITCH+.13),to=Math.min(back-.02,(n+1)*PITCH-.13)
    if(to-from<.3)continue
    b.surface(LAMP)
    b.grid(0xffffff,2,9,(i,j)=>{const u=j/4-1;return [u*.136,3.205+.011*u*u,i?to:from]})
    b.surface(LINING)
    if(to<back-.1)b.box(0xb9b4aa,0,3.212,to+.13,.29,.012,.26)
    b.surface(0)
    if(n%2&&to<back-.1){
      b.rod(0xe5e3de,[0,3.206,to+.13],[0,3.188,to+.13],.052,'paint',32)
      b.rod(0x101214,[0,3.19,to+.13],[0,3.172,to+.13],.034,'paint',32)
    }
    // Slots for the air on both sides of every other lamp.
    if(n%2===0)for(const s of sides)for(let k=0;k<6;k++)for(let c=0;c<11;c++)b.box(0x57554f,s*(.3+k*.062),3.1992,from+.2+c*.034,.012,.0014,.019)
  }
  b.surface(STEEL)
  for(const d of room.doors)if(d.section===i&&d.side>0)for(const s of sides)for(const k of [-.45,.45])b.rod(0xb9bdbd,[s*.62,3.2,d.z-centre+k],[s*.62,3.193,d.z-centre+k],.088,'paint',40)
  b.surface(LAMP)
  for(const d of room.doors)if(d.section===i&&d.side>0)for(const s of sides)for(const k of [-.45,.45])b.rod(0xffffff,[s*.62,3.195,d.z-centre+k],[s*.62,3.1915,d.z-centre+k],.067,'paint',40)
  b.surface(0)
  b.box(black,0,3.29,(front+back)/2,3.1,.1,back-front)
  const own=room.seats.filter(s=>s.section===i),spot=own[(7+i*11)%own.length],mug=own[(20+i*7)%own.length]
  paper(b,[spot.x,room.floorAt(spot.z)+.508,spot.z-centre],.2+Math.PI*Number(spot.facing>0),NEWS,i)
  const by:Point=[Math.sign(mug.x)*1.37,room.floorAt(mug.z),mug.z-centre+mug.facing*.27]
  cup(b,by)
  b.finish()
  return group
}

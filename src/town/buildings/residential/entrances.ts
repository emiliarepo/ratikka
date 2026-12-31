import type {paintedWalls} from '../index.js'
import {gateways,type Mouth} from '../solid/gateways.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import {inside,type Residence} from './layout.js'
import {clearance,frame,LAMP,type Instance} from './place.js'
import {houseNumber,plateHeight,plateWidth,type Plate} from './numbers.js'
import {socketBeside} from '../../streets/flags/places.js'
import {doorPaint,type Fitter} from './units.js'
import {ageOf} from './sashes.js'
import {approach,border} from '../../yards/approach.js'

type House=Building & Pick<Residence,'base'|'top'|'seed'>
const granite=0x7d7a76,concrete=0xb9b5ac,iron=0x24282a,sheet=0x4a4f51
/** What lies in front of a gateway on a street: the asphalt of a pavement, road setts or a square. A driveway in a yard has none of them. */
const STREET:Readonly<Record<number,number>>={23:2,24:2,22:1,11:1,10:.5,25:1}
export const OLD:ReadonlySet<unknown>=new Set(['classic','jugend','civic'])

/** Steps, surrounds and canopies at the street doors of a house, and the frames, gates and lamps of its gateways.
 * The doors themselves are painted by the shader of the wall. Only for tiles close by. */
export function entrances(b:House,painted:ReturnType<typeof paintedWalls>,tile:Tile,shops:boolean,solids:Instance[],stone:number,plates?:Plate[],fitter?:Fitter){
  const cx=tile.x+96,cz=tile.z+96,old=OLD.has(b.kind),age=fitter&&typeof b.kind==='string'?ageOf(b.kind,typeof b.year==='number'?b.year:null):undefined
  for(const {ceiling,mouths,length} of gateways(b.tri,b.base)){
    // One gate for each passage, at the end on the street.
    const score=mouths.map(front),best=Math.max(...score),street=best<2?-1:score.indexOf(best)
    mouths.forEach((m,i)=>mouth(m,ceiling,i===street,i===0,mouths.length>1?length:6))
  }
  if(shops)return
  const number=plates&&houseNumber(b.address)
  if(painted)for(const wall of painted.walls)if(wall.upright&&wall.hi-wall.lo>5)for(const {left,right,bottom,top,door} of wall.openings)if(door){
    const w=right-left,{x,z}=wall.at((left+right)/2,bottom),{dx,dz}=wall
    if(!inside(b,x+dz*.3,z-dx*.3)||inside(b,x-dz*.5,z+dx*.5))continue
    const box=frame(solids,x,z,dx,dz),ground=localSurface(tile,x-dz*.45,z+dx*.45).y,rise=bottom-ground
    if(rise>-.1&&rise<.55)approach(tile,solids,x,z,-dz,dx,b.seed)
    // Up to three steps. Where the floor lies higher, the map has stairs or the door is not real.
    if(rise>.03&&rise<.55){
      const n=Math.max(1,Math.round(rise/.17))
      for(let k=0;k<n;k++){
        const h=rise*(1-k/n)
        box(0,ground+h/2-.06,(k+1)*.15,w+.36+k*.24,h+.12,(k+1)*.3,old?granite:concrete)
      }
    }
    if(wall.covers(right,right+.46,bottom+1.2,bottom+1.55)){
      // The door phone, with the names of the flats behind a small pane.
      box(w/2+.36,bottom+1.37,.02,.13,.29,.05,sheet)
      box(w/2+.36,bottom+1.42,.046,.09,.13,.01,0xd9d5c8)
      box(w/2+.36,bottom+1.29,.046,.05,.04,.012,iron)
    }
    if(number){
      const wide=plateWidth(number),u=-(w/2+(old?.32:.16)+wide/2),y=Math.min(top-.2,ground+2.35)
      if(wall.covers((left+right)/2+u-wide/2,(left+right)/2+u+wide/2,y-.12,y+.12)){
        box(u,y,.045,wide,plateHeight,.09,0xefece2)
        plates.push([x+dx*u-dz*.092,y,z+dz*u+dx*.092,dx,dz,number])
      }
    }
    if(fitter&&age){
      if(w>1.2&&top-bottom>1.9&&top-bottom<3.4)fitter.fit('door-'+age,[x,bottom,z,dx,dz],[w,top-bottom],{coat:doorPaint(b.seed),trim:stone,bay:[0,0,b.seed%251,wall.room],opening:'square'})
      const u=(left+right)/2,belt=b.base+painted.storey,{low,aside}=socketBeside(ground,belt,old),pole=-(w/2+aside)
      /** Whether nothing but plain wall lies there, clear of the mouldings of the windows. */
      const plain=(at:number,half:number,low:number,high:number)=>wall.covers(u+at-half,u+at+half,low,high)&&!wall.openings.some(o=>o.left-.14<u+at+half&&o.right+.14>u+at-half&&o.bottom-.06<high&&o.top+.12>low)
      const side=[1,-1].map(s=>s*(w/2+(old?.52:.3))).find(at=>plain(at,.12,top-.58,top-.08))
      if(plain(pole,.08,low-.1,low+.2))fitter.fit('flag',[x+dx*pole,low,z+dz*pole,dx,dz],[1,1],{reach:16})
      if(side!==undefined)frame(fitter.fit('lamp-'+(age==='jugend'?age:old?'classic':'functional'),[x+dx*side,top-.24,z+dz*side,dx,dz],[1,1],{reach:36}),x,z,dx,dz)(side,top-.35,.1,.14,.24,.16,LAMP)
    }
    if(old){
      // A stone surround with a small ledge above.
      const foot=Math.min(bottom,ground),tall=top+.12-foot
      if(!wall.covers(left-.24,right+.24,bottom+.1,top+.42))continue
      const parts=fitter&&age&&w>1.2?fitter.fit(age==='jugend'?'surround-jugend':'surround-classic',[x,foot,z,dx,dz],[w,top-foot],{reach:40,trim:stone,deep:1.3}):solids
      const box=frame(parts,x,z,dx,dz)
      for(const side of [-1,1])box(side*(w/2+.12),foot+tall/2,.05,.22,tall,.12,stone)
      box(0,top+.18,.06,w+.5,.2,.14,stone)
      box(0,top+.31,.12,w+.66,.07,.26,stone)
    }else if(b.seed%4&&clearance(tile,b,x,z,dx,dz,w+.5,.95,true)<top-1.9){
      box(0,top+.2,.5,w+.5,.09,1,sheet)
      box(0,top+.145,.5,w+.4,.03,.9,concrete)
    }
    if(!fitter||!age)box(w/2+.3,top-.35,.1,.14,.24,.16,LAMP)
  }

  // Last, so that no shrub stands on the way to a door.
  if(painted&&(b.kind==='timber'||b.kind==='small')&&b.top-b.base<9)for(const wall of painted.walls)if(wall.upright)border(tile,wall,b.seed)

  function outside({x,z,dx,dz}:Mouth,d=1.2){return localSurface(tile,cx+x-dz*d,cz+z+dx*d)}
  /** How much the ground in front looks like a street. Streets with a model of their own leave the ground below without a name. */
  function front(m:Mouth){
    const ids=[1.2,2.5,4,6,8].map(d=>outside(m,d).id)
    return ids.every(id=>id===0)?3:ids.reduce((sum,id)=>sum+(STREET[id]??0),0)
  }

  function mouth(m:Mouth,ceiling:number,gated:boolean,first:boolean,length:number){
    const {dx,dz,width:w}=m,x=cx+m.x,z=cz+m.z,ground=outside(m).y,tall=ceiling-ground
    if(tall<1.9||tall>6)return
    const box=frame(solids,x,z,dx,dz),post=w>5?.3:.22,wall=(u:number)=>inside(b,x+dx*u+dz*.4,z+dz*u-dx*.4)&&!inside(b,x+dx*u-dz*.4,z+dz*u+dx*.4)
    const sides=[-1,1].filter(s=>wall(s*(w/2+post)))
    // Stone jambs with a granite block at the foot, where wheels would scrape the corner.
    for(const s of sides){
      box(s*(w/2+post/2),ground+tall/2,.03,post,tall+.1,.1,stone)
      box(s*(w/2+post/2),ground+.22,.08,post+.02,.62,.2,granite)
    }
    const from=sides.includes(-1)?-post:0,to=sides.includes(1)?post:0
    box((from+to)/2,ceiling+.15,.04,w+to-from,.3,.12,stone)
    // The shader lights the passage as if a lamp hung every 6 m, 3 m from the first end.
    if(first)for(let s=3;s<Math.min(length,60);s+=6)box(0,ceiling-.05,-s,.34,.1,.34,LAMP)
    if(old)box(0,ceiling+.2,.07,.3,.48,.16,stone)
    if(!gated)return
    // Iron gates stand open against the side walls.
    const leaf=Math.min(w/2-.1,1.9),high=Math.min(tall-.25,2.7),deep=-.45
    for(const s of [-1,1]){
      const u=s*(w/2-.07)
      for(const y of [.14,high*.55,high])box(u,ground+y,deep-leaf/2,.045,.05,leaf,iron)
      for(let k=0,n=Math.round(leaf/.16);k<=n;k++)box(u,ground+.1+(high-.05)/2,deep-leaf*k/n,k%n?.022:.05,high-.05,k%n?.022:.05,iron)
      box(u,ground+high*.32,deep-leaf/2,.02,high*.42,leaf-.06,iron)
    }
  }
}

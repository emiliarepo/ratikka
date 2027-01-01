import {Color,Vector3} from 'three'
import type {Opening,PaintedWall} from '../index.js'
import {BLOCKS,JOINT,PROUD,SOIL,SOILS} from './carving.js'
import {bareBrick} from './districts.js'
import {mitre} from './trim.js'
import {dice,quarry,type Fitter,type Spot} from './units.js'

/** A number from 0 to 1 for a house and what is asked about it. */
const lot=(seed:number,what:number)=>dice(seed*7+what,what*3+seed%13)
/** How far from the camera a block, the dirt at the foot and a small thing of iron still have a shape. The wall paints the joints beyond. */
const SEEN=30,LIES=17,THING=24,FOOT=40
/** The moulding round a window, the one round a door, and the stones in a fan over an opening, as the shader of the wall draws them. */
const ROUND=.15,DOOR=.2,FAN=.62
/** The widest opening that has a fan, from its middle to its side. */
const ARCHED=1.4

/** The height of the pavement at a place. */
export type Ground=(x:number,z:number)=>number
interface House {base:number;seed:number;kind?:unknown;facade?:unknown}
interface Floor {
  ground:Ground;/** Whether the ground before the wall is there yet. */ready?:()=>boolean
  /** A house of one storey has its stone foot and no more. */
  small?:boolean
  b:House;walls:readonly PaintedWall[];wall:PaintedWall;storey:number
  /** The height of the course above the street floor. `foot` lays the stone foot and tells how high it stands above the pavement. */
  course:number;foot:(own:Own)=>number;paint:number
  /** What shops take, and at what heights. */
  shops:readonly Opening[]
  /** Whether nobody has let another house or wing stand there. */
  bare:(left:number,right:number,bottom:number,top:number,least?:number)=>[number,number][]
}

/** What `taken` leaves free of a wall between two places and two heights, down to the width of a hand. */
function free(taken:readonly Opening[],left:number,right:number,bottom:number,top:number,least=.13){
  const runs:[number,number][]=[]
  let from=left
  for(const cut of taken.filter(o=>o.top>bottom&&o.bottom<top).sort((a,b)=>a.left-b.left)){
    if(Math.min(cut.left,right)-from>least)runs.push([from,Math.min(cut.left,right)])
    from=Math.max(from,cut.right)
  }
  if(right-from>least)runs.push([from,right])
  return runs
}
/** What somebody meets who walks along a house: its stones with real joints, the dirt at its foot, and the doors, bars and boxes that a hundred
 * years have put on it. Nothing of it exists before the camera is close to the wall. */
export function streetFloor(fitter:Fitter,floor:Floor){
  const {wall,b,course,ready}=floor,long=wall.hi-wall.lo
  if(wall.bottom>b.base+.2)return
  const {x,z}=wall.at((wall.lo+wall.hi)/2,b.base)
  fitter.crowd(new Vector3(x,b.base+Math.min(6,(course-b.base)/2),z),Math.hypot(long/2,course-b.base),FOOT,own=>{
    const foot=floor.foot(own)
    if(long<.5||floor.small)return
    const laid={...floor,foot},things=furnish(own,laid)
    if(blocky(b))stones(own,laid,things)
    dirt(own,laid)
  },ready)
}
type Own=Pick<Fitter,'fit'>
type Laid=Omit<Floor,'foot'>&{foot:number}
/** Whether the street floor of a house is of stones. */
export const blocky=(b:{seed:number;kind?:unknown;facade?:unknown})=>!bareBrick(b)&&(b.kind==='classic'||b.kind==='jugend'||b.kind==='civic'||b.kind==='functional')
/** How far the blocks stay away from the side of a door or a window, which is the width of its surround. */
export const marginOf=(b:{kind?:unknown},o:Pick<Opening,'door'>)=>b.kind==='functional'?o.door?.14:.06:o.door?DOOR:ROUND
const pavementOf=({ground,wall,b}:Laid)=>(u:number)=>{
  const {x,z}=wall.at(u,b.base)
  return ground(x-wall.dz*.25,z+wall.dx*.25)
}
const spotOf=({wall}:Laid)=>(u:number,y:number):Spot=>{
  const {x,z}=wall.at(u,y)
  return [x,y,z,wall.dx,wall.dz]
}

/** The blocks lie on the joints that the wall paints: a storey has a whole number of courses, and a bay of windows a whole number of stones. */
function stones({fit}:Own,floor:Laid,things:readonly Opening[]){
  const {wall,walls,b,storey,course,foot,paint,shops,bare}=floor,seed=b.seed%251,rows=Math.max(5,Math.floor(storey/.44+.5)),tall=storey/rows
  const pieces=Math.max(2,Math.floor(wall.pitch/1.02+.5)),each=wall.pitch/pieces,funz=b.kind==='functional',pavement=pavementOf(floor),spot=spotOf(floor)
  const part=funz?'ashlar':b.kind==='jugend'&&lot(seed,5)<.55?'hewn':'block'
  // The wall gives its paint a little more colour than it has.
  const plain=new Color(paint),grey=plain.r*.2126+plain.g*.7152+plain.b*.0722,own=new Color(grey,grey,grey).lerp(plain,1.09),stone=funz?quarry(seed).lerp(own.clone().multiplyScalar(.7),.22):own.clone()
  // The street floor of many old houses has a darker coat, by the dice of the wall's shader.
  if(!funz&&dice(seed,37)<.5)stone.multiply(new Color(.7,.66,.62))
  const taken:Opening[]=[...shops],small:Opening[]=[...things]
  for(const o of wall.openings){
    if(o.cellar){taken.push({...o,left:o.left-.03,right:o.right+.03});continue}
    const by=marginOf(b,o)
    taken.push({...o,left:o.left-by,right:o.right+by,bottom:o.door?-Infinity:o.bottom-.14,top:o.top+(o.door&&!funz?.45:.06)})
    // The phone beside a door.
    if(o.door)small.push({...o,left:o.right+.26,right:o.right+.46,bottom:o.bottom+1.18,top:o.bottom+1.56})
    const half=(o.right-o.left)/2,cell=b.base+Math.floor((o.top-b.base)/storey)*storey,lintel=o.top-cell
    const high=Math.min(Math.ceil((lintel+FAN)/tall),rows)*tall-lintel
    if(half<ARCHED&&high>.3)taken.push({...o,left:o.left-high*.34,right:o.right+high*.34,bottom:o.top-.01,top:o.top+high})
  }
  const ends=(['left','right'] as const).map(side=>PROUD*mitre(walls,wall,side,course))
  for(let j=0;j*tall<course-b.base-.05;j++){
    const row=j%rows,shift=row%2/2,y=b.base+j*tall,top=Math.min(y+tall,course)
    // A narrow pier has narrow stones, but no sliver of one stays beside a box or the phone of a door.
    const whole=free(taken,wall.lo,wall.hi,y+.03,top-.03),runs=free([...taken,...small],wall.lo,wall.hi,y+.03,top-.03).filter(([l,r])=>r-l>.34||whole.some(([a,c])=>a===l&&c===r))
    for(const [left,right] of runs.flatMap(([l,r])=>bare(l,r,y+.03,top-.03,.12))){
      // A stone shorter than two hands goes with the next one.
      const cuts=[left]
      for(let k=Math.ceil((left-wall.lo)/each+shift);wall.lo+(k-shift)*each<right;k++){
        const u=wall.lo+(k-shift)*each
        if(u-cuts[cuts.length-1]>.24&&right-u>.24)cuts.push(u)
      }
      cuts.push(right)
      for(let i=1;i<cuts.length;i++){
        const [l,r]=[cuts[i-1],cuts[i]],low=Math.max(y,pavement((l+r)/2)+foot-.03),own=dice(seed+j*5+Math.round(l*3),i+j*11)
        if(top-low<.12||r-l<.12)continue
        const from=l<wall.lo+.02?l-ends[0]-JOINT:l,to=r>wall.hi-.02?r+ends[1]+JOINT:r
        fit(`${part}-${Math.floor(own*97)%BLOCKS}`,spot((from+to)/2,low),[to-from,top-low],{reach:SEEN,bay:[low-pavement((l+r)/2),0,0,0],trim:stone.clone().multiplyScalar(.84+.32*dice(j*3+i,seed+Math.round(l)))})
      }
    }
  }
}

/** The dirt lies along the wall as the pavement climbs, except on the step of a door and below glass that reaches the ground. */
function dirt({fit}:Own,floor:Laid){
  const {wall,b,foot,shops}=floor,pavement=pavementOf(floor),spot=spotOf(floor)
  const doors=[...shops,...wall.openings.filter(o=>o.bottom<pavement((o.left+o.right)/2)+(o.door?.6:.06))].map(o=>({...o,left:o.left-.12,right:o.right+.12,bottom:0,top:1}))
  for(const [left,right] of free(doors,wall.lo,wall.hi,0,1)){
    const n=Math.max(1,Math.round((right-left)/SOIL)),each=(right-left)/n
    for(let i=0;i<n;i++){
      const from=left+i*each,[low,high]=[pavement(from),pavement(from+each)]
      // None lies on a step or hangs over a dip.
      if(Math.abs(high-low)>.3*each||Math.abs(pavement(from+each/2)-(low+high)/2)>.04)continue
      fit('soil-'+Math.floor(dice(b.seed%251+i*3,Math.round(from)+7)*97)%SOILS,spot(from+each/2,(low+high)/2-.004),[each,1],{reach:LIES,out:foot>.05?.05:0,rise:(high-low)/each})
    }
  }
}

/** Puts the small things on the wall and tells where they are, so that no block grows through them. */
function furnish({fit}:Own,floor:Laid){
  const {wall,b,storey,course,foot,shops}=floor,seed=b.seed%251+Math.round(Math.abs(wall.lo*3+wall.dx*17))%89,pavement=pavementOf(floor),spot=spotOf(floor)
  const things:Opening[]=[],long=wall.hi-wall.lo
  /** Whether nothing but wall lies there. */
  const plain=(left:number,right:number,bottom:number,top:number)=>left>wall.lo+.5&&right<wall.hi-.5&&wall.covers(left,right,bottom,top)&&floor.bare(left,right,bottom,top,.05).length>0&&
    ![...wall.openings,...shops,...things].some(o=>o.left-.17<right&&o.right+.17>left&&o.bottom-.2<top&&o.top+.12>bottom)
  const put=(part:string,u:number,y:number,[wide,high]:readonly [number,number],coat=0x6b6a63,size:readonly [number,number]=[1,1])=>{
    if(!plain(u-wide/2,u+wide/2,Math.max(y,wall.bottom+.02),y+high))return false
    fit(part,spot(u,y),size,{reach:THING,out:PROUD,coat})
    things.push({left:u-wide/2-.02,right:u+wide/2+.02,bottom:y-.03,top:y+high+.03})
    return true
  }
  for(const o of wall.openings)if(o.cellar)fit('bars',spot((o.left+o.right)/2,o.bottom),[o.right-o.left,o.top-o.bottom],{reach:THING,out:.01})
  if(long<4)return things
  const from=(at:number)=>wall.lo+.8+at*(long-1.6)
  /** Tries some places from a chosen one on, as a mason would. */
  const somewhere=(what:number,place:(u:number)=>boolean)=>{for(let k=0;k<7;k++)if(place(from((lot(seed,what)+k*.137)%1)))return}
  const door=wall.openings.find(o=>o.door)
  if(door){
    const y=pavement((door.left+door.right)/2)
    if(lot(seed,11)<.7)for(const u of [door.right+.86,door.left-.92])if(put('plates',u,y+1.32,[.36,.53]))break
    if(lot(seed,12)<.45)for(const u of [door.left-.62,door.right+.62])if(put('scraper',u,pavement(u),[.3,.16]))break
  }
  const doors=[0x5c5e58,0x4a4338,0x7b776b,0x39403c]
  if(lot(seed,1)<.62)somewhere(21,u=>put('hatch',u,pavement(u)+foot+.12,[.62,.8],doors[seed%4]))
  if(lot(seed,2)<.4)somewhere(22,u=>put('cabinet',u,pavement(u)+Math.max(.28,foot+.06),[.54,.77]))
  if(lot(seed,3)<.66)somewhere(23,u=>put('duct',u,pavement(u)+.02,[.12,2.42]))
  if(long>8&&lot(seed,4)<.5)somewhere(24,u=>{
    const y=Math.max(pavement(u)+5.4,course+.7)
    return y<b.base+storey*3&&put('anchor',u,y,[.24,.22])
  })
  return things
}

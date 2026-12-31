import {Color} from 'three'
import {paintedWalls} from '../index.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {inside} from './layout.js'
import {LAMP,clearance,frame,type Instance} from './place.js'
import type {Fitter} from './units.js'

const slab=0x928d84,iron=0x24282a,stone=0xa39c90
// Render and concrete that stood outside for ninety years give back a third of the light, not two thirds.
const parapets=[0xaba598,0x9d988d,0xb0a58f,0x969997,0x7c8382]
/** Free height under a balcony over the ground, in metres. */
const HEADROOM=4.2

/** Balconies that hang outside the walls of old houses, at the glazed doors that the layout of the wall has for them.
 * A classic house has iron railings, one of the thirties a rendered parapet, and a jugend house either. Only for tiles close by. */
export function hangingBalconies(b:Building & {seed:number},shell:unknown,tile:Tile,fronts:unknown,solids:Instance[],flats?:Balcony[],fitter?:Fitter){
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  // The shader paints far balconies by the same rule.
  const irons=b.kind==='classic'||b.kind==='jugend'||(typeof b.year==='number'&&b.year<1930)
  const depth=.8+.07*(b.seed%4),wide=1.95+.15*(b.seed%5),front=parapets[Math.floor(b.seed/3)%parapets.length]
  for(const wall of painted.walls)if(wall.upright)for(const {left,right,bottom,top,balcony} of wall.openings)if(balcony){
    const w=Math.min(wall.pitch*.85,wide),middle=(left+right)/2,y=bottom-.02
    const {x,z}=wall.at(middle,bottom),{dx,dz}=wall
    if(!inside(b,x+dz*.3,z-dx*.3)||inside(b,x-dz*.5,z+dx*.5))continue
    if(top-bottom<1.88||wall.openings.some(o=>!o.balcony&&o.top>y-.12&&o.bottom<y+1&&o.right>middle-w/2&&o.left<middle+w/2)||
       middle-w/2<wall.lo+.4||middle+w/2>wall.hi-.4||!wall.covers(left-.05,right+.05,y-.3,top)||
       !(clearance(tile,b,x,z,dx,dz,w,depth,true)<y-.16-HEADROOM)){
      // No room for a balcony. A railing across the door keeps people in.
      const half=(right-left)/2+.06
      const box=frame(solids,x,z,dx,dz)
      for(const h of [.12,.55,1])box(0,y+h,.09,half*2,.04,.04,iron)
      continue
    }
    flats?.push({x,z,dx,dz,floor:y,w,depth,rail:irons?.98:.95,glazed:false})
    const box=frame(fitter?.fit('balcony-'+(!irons?'functional':b.kind==='jugend'?'jugend':'classic'),[x,y,z,dx,dz],[w,irons?.98:.95],{reach:40,deep:depth/.9,trim:irons?slab:front})??solids,x,z,dx,dz)
    box(0,y-.055,depth/2,w,.11,depth,slab)
    if(!irons){
      box(0,y+.355,depth-.04,w,.71,.055,front)
      for(const s of [-1,1])box(s*(w/2-.04),y+.355,depth/2-.04,.055,.71,depth-.08,front)
      for(const s of [-1,1]){
        box(s*(w/2-.04),y+.825,depth-.04,.035,.25,.035,iron)
        box(s*(w/2-.04),y+.95,depth/2,.035,.04,depth,iron)
      }
      box(0,y+.95,depth-.04,w,.04,.05,iron)
      continue
    }
    for(const s of [-1,1])box(s*(w/2-.22),y-.3,depth*.3,.16,.3,depth*.6,stone)
    for(const h of [.1,.72,.98]){
      box(0,y+h,depth-.05,w-.06,h>.9?.05:.03,.04,iron)
      for(const s of [-1,1])box(s*(w/2-.05),y+h,depth/2,.04,h>.9?.05:.03,depth-.1,iron)
    }
    const n=Math.round(w/.2)
    for(let k=0;k<=n;k++)box((k/n-.5)*(w-.1),y+.49,depth-.05,k%n?.022:.05,.98,k%n?.022:.05,iron)
    for(const s of [-1,1])for(let d=.2;d<depth-.2;d+=.2)box(s*(w/2-.05),y+.49,d,.022,.98,.022,iron)
  }
}

/** One mounting point per full-depth balcony. The same flat keeps its
 * screen and lights when a tile reloads. */
export type Balcony={x:number;z:number;dx:number;dz:number;floor:number;w:number;depth:number;rail:number;glazed:boolean;storey?:number;ceiling?:number;/** Whether cloth hangs on its rail in summer. Without this its seed decides. */cloth?:boolean;/** The slab of a balcony in a tower. The roof of the uppermost has a height of its own. */tower?:{head:number;roof?:number;wide:number}}

const lining=new Color(1.2,.64,.34),bulb=new Color(1.3,.52,.11)
const cloth=[0xb73427,0x195d75,0xcb721d,0x13796c,0x913d60,0x294a84]
const linen=0xffeed1,oak=0xab6742

/** What a tower has only in winter or in the dark: snow on parapets, glazing and roof, and here and there somebody's lamp or a string of bulbs. */
function tended(box:ReturnType<typeof frame>,{floor,w,depth,rail,glazed,ceiling=2.6}:Balcony,{head,roof,wide}:NonNullable<Balcony['tower']>,seed:number,winter:boolean,dark:boolean,festive:boolean){
  const front=depth-.02,lot=(seed>>>7)%100
  if(winter){
    // On glazing it holds only on the sill outside.
    if(glazed)box(0,floor+rail+.04,front+.085,w-.1,.05,.08,0xe9eef4)
    else box(0,floor+rail+.04,front,w-.04,.085,.13,0xe9eef4)
    if(roof!==undefined)box(0,roof+.05,depth/2+.02,wide,.1,depth+.08,0xe9eef4)
  }
  const string=lot<(winter&&festive?18:5),lamp=dark&&lot>=80&&lot<91
  if(lamp||string&&dark){
    // The lamp lights the wall above the door and the slab, and the parapet hides the rest.
    box(0,floor+(head+ceiling)/2,.1,w*.8,ceiling-head-.04,.02,lining)
    box(0,floor+ceiling-.03,depth*.4,w*.8,.02,depth*.6,lining)
  }
  if(lamp)box(w*.12,floor+head+.12,.16,.16,.16,.12,LAMP)
  if(string){
    for(let i=0;i<=8;i++)box((i/8-.5)*(w-.3),floor+rail+.2-.13*Math.sin(i*Math.PI/8*2)**2,front-.16,.05,.06,.05,dark?bulb:linen)
    for(let i=0;i<8;i++){
      const at=(n:number)=>rail+.23-.13*Math.sin(n*Math.PI/8*2)**2,long=(w-.3)/8
      box((i/8-.5)*(w-.3)+long/2,floor+(at(i)+at(i+1))/2,front-.16,long,.014,.014,iron,at(i+1)-at(i))
    }
  }
}

/** `festive` while strings of light are up. */
export function furnish(flats:readonly Balcony[],winter:boolean,dark=false,festive=true){
  const batch:Instance[]=[]
  for(const {x,z,dx,dz,floor,w,depth,rail,glazed,ceiling,cloth:hung,tower,storey=Math.round(floor/3)} of flats){
    const box=frame(batch,x,z,dx,dz)
    const column=Math.imul(Math.round(x*37)+Math.round(z*83),0x9e3779b1)>>>0
    const seed=Math.imul(column^Math.imul(storey,0x45d9f3b),0x85ebca6b)>>>0
    const front=depth-.04,top=floor+rail,span=Math.min(2.6,w-.24)
    if(tower){
      tended(box,{x,z,dx,dz,floor,w,depth,rail,glazed,ceiling},tower,seed,winter,dark,festive)
      if(winter||!hung)continue
    }
    if(winter)box(0,top+.064,front+.037,w-.06,.106,.166,0xf5f9ff)
    // Choose one flat from each pair of floors. Adjacent pairs may
    // meet, but a whole stack should not switch on together.
    const pair=Math.imul(column^Math.imul(storey>>1,0x45d9f3b),0x85ebca6b)
    if(!tower&&((pair>>>14)&1)!==(storey&1)||span<1.1)continue
    if(winter){
      // Recessed canvas on the rear wall and a lining tight against
      // the slab above. Open balconies may have no slab overhead.
      if(ceiling){
        box(0,floor+ceiling*.5,.135,w-.23,ceiling-.04,.028,lining)
        box(0,floor+ceiling-.012,depth*.5,w-.21,.035,depth-.14,lining)
        if(seed%3===0)continue
      }
      if(!festive)continue
      // A slack string of amber bulbs, tucked behind the rail.
      for(const sign of [-1,1])box(sign*span*.25,top+.79,front-.19,span*.5,.025,.028,iron,sign*.36)
      for(let i=-2;i<=2;i++)box(i*span/5,top+.568+Math.abs(i)*.144,front-.19,.078,.092,.078,bulb)
      continue
    }
    // A roller blind under the slab, or a windbreak on an open rail.
    const closed=(seed>>>13)%5===0,paint=cloth[(seed>>>8)%cloth.length]
    const edge=glazed?front-.24:front+.108
    const height=glazed?(ceiling??2.6)-rail:rail-.06
    const drop=closed?height:height*(.56+.42*((seed>>>10)%9)/8)
    const y=top+(glazed?height:0)-drop/2,width=w-.2
    if(closed)box(0,y,edge,width,drop,.042,0xd4c4a4)
    else for(let j=0;j<7;j++)box((j-3)*width/7,y,edge,width/7+.002,drop,.039,j%2?linen:paint)
    box(0,y-drop/2,edge,width,.054,.072,closed?oak:paint)
  }
  return batch
}

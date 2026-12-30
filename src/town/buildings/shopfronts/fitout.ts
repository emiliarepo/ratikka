import {Color,Vector3} from 'three'
import {TRADES} from './room.js'
import {eatery} from './model.js'
import {BOARD} from '../solid/fronts.js'
import {doorPaint,moulded,type Age,type Fitter,type Spot} from '../residential/units.js'

/** Metres from the camera within which a shop has a real front. */
export const REACH=42
/** The height of the glass and of the board with the name over the pavement, how deep the stage behind it is drawn, and where its floor starts. */
const HEAD=2.72,DEEP=.95,GLASS=.095
const wares:Readonly<Record<typeof TRADES[number],readonly string[]>>={
  cafe:['table','cakes','table'],clothes:['bust','plinths','bust'],food:['bottles','cakes'],books:['books','plinths'],flowers:['flowers'],salon:['bottles','plinths'],
  pub:['table','bottles'],pharmacy:['bottles'],glasses:['plinths','bottles'],
}
const cloths=[0x7d2f2a,0x2d4a63,0x3f5a41,0xc79a3c,0x3a3640,0xb8846a,0x6d2c48,0xcfc4ae].map(c=>new Color(c))
const metals=[0x14181a,0x2b2119,0x1b2a27,0x3b3d3e].map(c=>new Color(c))

export interface ShopFront {
  /** The foot of the shop, by metres along the wall from its middle. */
  spot:(along:number,up?:number)=>Spot
  width:number
  /** The panes between two mullions, as they are drawn far away. */
  count:number;trade:number;kind:string;seed:number;paint:number;timber:boolean;awning:boolean
  /** Its door, and at which end that is. */
  door?:{wide:number;side:number}
  /** The share of shops that are shut when this one shuts. */
  shuts:number
}
/** Where the shop is and how close the camera must come for it to have a real front. `back` is how far its painted room moves behind the stage then,
 * from the plane of its panes. */
export interface Place {middle:Vector3;reach:number;back?:number}

/** Puts a real front on a shop: frames, glass and a door in the opening, a stage with goods and lamps behind the glass. The room
 * that the panes paint moves to the back of the stage. */
export function fitOut({fit}:Fitter,{spot,width,count,trade,kind,seed,paint,timber,awning,door:entry,shuts}:ShopFront):Place&{back:number}{
  // A narrow shop has a shallow stage, or whoever comes along the street sees only its side wall.
  const deep=Math.min(1,Math.max(.6,width*.25)/DEEP),out=GLASS*(deep-1)
  const style=timber?'timber':'metal',coat=timber?new Color(paint):metals[seed%metals.length],canvas=new Color(paint)
  const [x,y,z]=spot(0),shop={reach:REACH,coat,trim:cloths[seed%cloths.length],bay:[seed%97,shuts,trade,0]} as const
  // The panes share what the door leaves.
  const door=entry?.wide??0,left=(entry?.side??1)<0,from=-width/2+(left?door:0),rest=width-door,n=Math.max(1,Math.min(count,Math.round(rest/1.3))),bay=rest/n
  for(let i=0;i<n;i++)fit('bay-'+style,spot(from+(i+.5)*bay),[bay,HEAD],{...shop,opening:'square'})
  fit('stage-'+style,spot(from+rest/2),[rest,HEAD],{...shop,deep,out})
  for(const end of [-1,1])fit('side-'+style,spot(end*(width/2-.02)),[1,HEAD],{...shop,deep,out})
  if(door){
    const at=spot((left?-1:1)*(width-door)/2)
    fit('entry-'+style,at,[door,HEAD],{...shop,opening:'square'})
    fit('lobby',at,[door,HEAD],{...shop,deep,out})
  }
  fit('fascia',spot(0,HEAD),[width,BOARD-HEAD],{...shop,coat:canvas})
  const floor=timber?.46:.29,near={...shop,reach:22},own=wares[TRADES[trade]??'clothes']
  // Something for each metre and a half of the stage, and a lamp above it.
  const places=Math.max(1,Math.round(rest/1.75)),each=rest/places
  for(let i=0;i<places;i++){
    const u=from+(i+.5)*each,ware=own[(seed+i)%own.length],goods=cloths[(seed*3+i*5)%cloths.length],small=Math.min(deep,each/1.9)
    fit(ware,spot(u,floor),[1,1],{...near,trim:goods,wide:Math.min(1,each/1.9),deep:small})
    if(ware==='bust'&&each>1.5)fit('bust',spot(u+.62,floor),[1,1],{...near,trim:cloths[(seed+i*3+2)%cloths.length],wide:.95,deep:.95})
    if(ware==='table')fit('pendant',spot(u+.1,HEAD),[1,1],near)
  }
  const spots=Math.max(2,Math.round(rest/.9))
  for(let i=0;i<spots;i++)fit('spot',spot(from+(i+.5)*rest/spots,HEAD-.035),[1,1],near)
  if(awning)fit('awning',spot(0,HEAD),[width,.6],{...shop,trim:canvas})
  else if(timber||eatery(kind))for(let i=0,k=Math.max(2,Math.round(width/1.6));i<k;i++)fit('swan',spot(-width/2+(i+.5)*width/k,HEAD+.5),[1,1],shop)
  return {middle:new Vector3(x,y+HEAD/2,z),reach:REACH,back:DEEP*deep-out+.08}
}
/** The street door of a house between its shops, with its frame and its lamp. */
export function houseDoor({fit}:Fitter,{age,seed}:{age:Age;seed:number},spot:ShopFront['spot']):Place{
  const old=age==='jugend'||age==='classic',size=[1.5,2.62] as const,[x,y,z]=spot(0),stone=moulded(0xb5afa5)
  fit('door-'+age,spot(0),size,{reach:REACH,coat:doorPaint(seed),trim:stone,bay:[0,0,seed%251,0],opening:'square'})
  if(old)fit('surround-'+age,spot(0),size,{reach:REACH,trim:stone,deep:1.3})
  fit('lamp-'+(old?age:'functional'),spot(old?1.27:1.05,2.38),[1,1],{reach:36})
  return {middle:new Vector3(x,y+size[1]/2,z),reach:REACH}
}

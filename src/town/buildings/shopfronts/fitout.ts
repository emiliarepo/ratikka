import {Color,Vector3} from 'three'
import {TRADES} from './room.js'
import {floorOf,furnishRoom} from './interior.js'
import type {Awning,Build,Look} from './looks.js'
import {eatery} from './model.js'
import {BOARD} from '../solid/fronts.js'
import {doorPaint,moulded,type Fit,type Fitter,type Spot} from '../residential/units.js'
import type {Season} from '../../../render/weather.js'
import {lampAt} from '../../../render/shop-hours.js'
import type {Age} from '../residential/sashes.js'

/** Metres from the camera within which a shop has a real front. */
export const REACH=42
/** The height of the glass and of the board with the name over the pavement, how deep the stage behind it is drawn, and where its floor starts. */
export const HEAD=2.72
const DEEP=.95,GLASS=.095
/** What a window shows of each time of year. */
const seasonal=(kind:string,seed:number):Readonly<Record<Season,readonly string[]>>=>{
  const eats=eatery(kind)||['bakery','florist','supermarket','convenience','greengrocer'].includes(kind)
  return {winter:[seed%3?'stars':'arch',eats?'arch':'sledge'].filter((p,i,all)=>all.indexOf(p)===i),spring:['tulips'],summer:[eats?'flowers':'beach'],autumn:[eats?'pumpkins':'satchel']}
}
const wares:Readonly<Record<typeof TRADES[number],readonly string[]>>={
  cafe:['table','cakes','table'],clothes:['bust','plinths','bust'],food:['bottles','cakes'],books:['books'],flowers:['flowers'],salon:['bottles','flowers'],
  pub:['table'],pharmacy:['bottles'],glasses:['eyesteps'],
}
const cloths=[0x7d2f2a,0x2d4a63,0x3f5a41,0xc79a3c,0x3a3640,0xb8846a,0x6d2c48,0xcfc4ae].map(c=>new Color(c))
const pavings=[0x6d6a64,0x8a4a36,0xb7ae9c,0x3b4246].map(c=>new Color(c))
const metals=[0x14181a,0x2b2119,0x1b2a27,0x3b3d3e].map(c=>new Color(c))

/** Trades that keep their window free: one looks over the floor of the shop at whoever eats or waits there, or at what is for sale. */
type Open='meal'|'quick'|'salon'|'food'
const openOf=(kind:string,trade:number):Open|undefined=>
  kind==='fast_food'||kind==='kiosk'?'quick':({pub:'meal',salon:'salon',food:'food'} as Readonly<Partial<Record<string,Open>>>)[TRADES[trade]]
export interface ShopFront {
  /** The foot of the shop, by metres along the wall from its middle. */
  spot:(along:number,up?:number)=>Spot
  width:number
  /** The panes between two mullions, as they are drawn far away. */
  count:number;trade:number;kind:string;seed:number;paint:number;timber:boolean;awning:Awning
  build:Pick<Build,'sign'|'porch'>
  /** Its door, and at which end that is. */
  door?:{wide:number;side:number}
  look:Pick<Look,'light'|'plan'>
  /** Whether a grille comes down behind its glass when it shuts. */
  grille?:boolean
  /** From 0 to 1, for the paint of its walls. */
  chance:number
  /** The stone of its house. */
  stone:Color
  /** Takes the space from so many to so many metres behind the wall, if that is free. */
  depth:(from:number,to:number)=>boolean
}
/** Room depths that a shop asks for, the deepest first. Where another shop round the corner is in the way it takes less. */
const DEPTHS=[4.4,3.8,3.2,2.6,2,1.5]
/** Where the shop is the shop is and how close the camera must come for it to have a real front. `back` is how far its painted room moves behind the stage then,
 * from the plane of its panes. */
export interface Place {middle:Vector3;reach:number;back?:number}
/** What the simple shape of a front needs to look like it from afar: the paint of the frames, where they stand from the middle of the shop,
 * and which of the parts between them is the door. */
export interface Cut {coat:Color;cuts:readonly number[];entry?:number;/** Whether the glass goes down to the floor. */low?:boolean}

/** Something `half` wide to each side of its middle, along the wall. */
export type Taken=readonly [middle:number,half:number]
/** The place nearest to `wanted` between `low` and `high` where paper on the glass hides nothing of `taken`, if there is one. */
export function freeSpot(wanted:number,low:number,high:number,half:number,taken:readonly Taken[]){
  const free=(at:number)=>at-half>=low-1e-6&&at+half<=high+1e-6&&taken.every(([middle,wide])=>Math.abs(at-middle)>=wide+half-1e-6)
  return [wanted,low+half,high-half,...taken.flatMap(([middle,wide])=>[middle-wide-half,middle+wide+half])].filter(free)
    .sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted))[0] as number|undefined
}

/** Puts a real front on a shop: frames, glass and a door in the opening, a stage with goods and lamps behind the glass. The room
 * that the panes paint moves to the back of the stage. */
export function fitOut({fit}:Fitter,{spot,width,count,trade,kind,seed,paint,timber,awning,build:{sign,porch},door:entry,look,grille,chance,depth,stone}:ShopFront):Place&Cut&{back?:number;porch:number;figures:readonly Taken[];/** With the place of its lamp. */plan:number}{
  // A narrow shop has a shallow stage, or whoever comes along the street sees only its side wall.
  const free=openOf(kind,trade),deep=free?1:Math.min(1,Math.max(.6,width*.25)/DEEP),out=GLASS*(deep-1)
  const shopEnd=DEEP*deep-out,to=DEPTHS.slice(seed%3).map(metres=>shopEnd+metres).find(end=>depth(.12,end))
  // Without a room behind it the window needs its stage.
  const open=to?free:undefined,ground=floorOf(trade,kind,seed),low=!!open&&!timber
  const style=timber?'timber':'metal',coat=timber?new Color(paint):metals[seed%metals.length],canvas=new Color(paint)
  // The panes share what the door leaves.
  const door=entry?.wide??0,left=(entry?.side??1)<0,from=-width/2+(left?door:0),rest=width-door,n=Math.max(1,Math.min(count,Math.round(rest/1.3))),bay=rest/n
  // Goods in a few groups with room between them, as a window dresser sets them: something tall, something low a little in front, and a price.
  // One group is of the season.
  const groups=Math.max(1,Math.round(rest/2.5)),span=rest/groups,festive=groups>1?seed%groups:-1,dice=(k:number)=>(seed*7+k*13)%11/10-.5
  const middleOf=(i:number)=>from+(i+.5)*span+dice(i)*Math.max(0,span-1.9)*.5
  // Where only one lamp stays on, it is the one over a group that is there all year.
  const spots=Math.max(2,Math.round(rest/.9)),shown=middleOf(groups>1?(festive+1)%groups:0),plan=lampAt(look.plan,from+(Math.min(spots-1,Math.max(0,Math.floor((shown-from)*spots/rest)))+.5)*rest/spots)
  const [x,y,z]=spot(0),shop={reach:REACH,coat,trim:cloths[seed%cloths.length],bay:[look.light,plan,0,0]} as const
  // All of them come and go with the shop.
  const put=(part:string,along:number,up:number,size:readonly [number,number],more:Fit={})=>fit(part,spot(along,up),size,{...shop,about:along,...more})
  // A door that is set back stands where the room begins.
  const recess=to&&porch&&door&&width>3.6?shopEnd-GLASS+.01:0
  const cuts=Array.from({length:n+1},(_,i)=>from+i*bay)
  for(let i=0;i<n;i++)put('bay-'+(low?'low':style),from+(i+.5)*bay,0,[bay,HEAD],{opening:'square'})
  put(open?'ground-'+(ground.tiled?'tiles':'boards'):'stage-'+style,from+rest/2,0,[rest,HEAD],open?{coat:ground.coat}:{deep,out})
  for(const end of [-1,1])put('side-'+style,end*(width/2-.02),0,[1,HEAD],{deep,out})
  if(grille)put('grille',from+rest/2,0,[rest,HEAD])
  if(door){
    const at=(left?-1:1)*(width-door)/2
    cuts.splice(left?0:n+1,0,(left?-1:1)*width/2)
    if(recess)put('porch',at,0,[door,HEAD],{opening:'square',deep:recess,coat:pavings[seed%pavings.length]})
    put('entry-'+style,at,0,[door,HEAD],recess?{out:-recess}:{opening:'square'})
    if(!recess)put('lobby',at,0,[door,HEAD],{deep,out,coat:ground.coat})
  }
  if(sign==='board')put('fascia',0,HEAD,[width,BOARD-HEAD],{coat:canvas})
  else{
    // The windows of the house stay behind a board. A band of its stone hides them where there is none.
    put('lintel',0,HEAD,[width,.62],{trim:stone,bay:[shop.bay[0]+128,plan,0,0]})
    if(sign!=='stone')put(sign,0,HEAD+.02,[width-.1,sign==='slim'?.41:.58],{coat:canvas,out:.1})
  }
  const floor=timber?.46:.29,own=kind==='shoes'?['shoesteps']:wares[TRADES[trade]??'clothes']
  const figures:Taken[]=[]
  /** As many of a part as fit side by side, each `wide` metres. */
  const line=(wide:number,place:(at:number,i:number,room:number)=>void,length=rest-.1)=>{
    const k=Math.max(1,Math.floor(length/wide+.15))
    for(let i=0;i<k;i++)place(from+rest/2-length/2+(i+.5)*length/k,i,length/k)
  }
  const dyed=(i:number):Fit=>({trim:cloths[(seed+i*3)%cloths.length]})
  switch(open){
    case 'meal':
      line(1.75,(at,i)=>put('dinner',at,0,[1,1],{...dyed(i),coat:new Color(timber?paint:0x4a3020)}))
      if(seed%3===0)line(1.2,(at,_,room)=>put('bistro',at,0,[room,1.3]),rest-.2)
      break
    case 'quick':
      line(1.2,(at,_,room)=>put('ledge',at,0,[room,1.2]),rest-.12)
      break
    case 'salon':
      line(2,(at,i,room)=>put((seed+i)%2?'care':'waiting',at,0,[1,1],{wide:Math.min(1,room/1.9)}))
      break
    case 'food':
      line(1.25,(at,i,room)=>put(i===(left?0:Math.max(0,Math.floor((rest-.1)/1.25+.15)-1))&&rest>2.6?'baskets':'crates',at,0,[1,1],{wide:Math.min(1,room/1.25)}))
  }
  if(open&&open!=='quick'&&seed%2)put('stars',from+rest*.6,HEAD,[1,1],{season:'winter',wide:.8})
  const dressed=trade===TRADES.indexOf('clothes')&&kind!=='shoes'
  if(!open)for(let i=0;i<groups;i++){
    const u=middleOf(i),dye=(seed*3+i*5)%cloths.length,goods=cloths[dye],size={wide:Math.min(1,span/1.9),deep:Math.min(deep,span/1.9)}
    if(i===festive){
      for(const [season,parts] of Object.entries(seasonal(kind,seed)))for(const part of parts)put(part,u,part==='stars'?HEAD:floor,[1,1],{trim:goods,season:season as Season,...size})
      continue
    }
    const ware=dressed?'bust':own[(seed+i)%own.length]
    put(ware,u,floor,[1,1],{trim:goods,...size})
    if(dressed){
      figures.push([u,.3])
      const other=(seed+i*3+2)%cloths.length
      const beside=u-Math.min(.8,span/2-.28)
      if(span>1.8){
        figures.push([beside,.3])
        put('bust',beside,floor,[1,1],{trim:cloths[other===dye?(other+1)%cloths.length:other],wide:.94,deep:deep*.8})
      }
      put('block',u+.56,floor,[1,1],{trim:cloths[(seed+i+4)%cloths.length],...size})
    }
    if(ware==='table')put('pendant',u+.1,HEAD,[1,1])
    else put('card',u+(dressed?.2:dice(i+3)*.5),floor,[1,1],{deep:1})
  }
  // Too small for a group of its own, the season still has a corner.
  if(!open&&festive<0&&seed%2)put('stars',from+rest*.7,HEAD,[1,1],{season:'winter',wide:.8})
  for(let i=0;i<spots;i++)put('spot',from+(i+.5)*rest/spots,HEAD-.035,[1,1])
  // Prices hang from the rail where they hide nothing.
  if(!open||open==='food')for(let i=0;i<groups;i++){
    const at=(seed+i)%3?freeSpot(middleOf(i)+(i%2?-.5:.5),from+.1,from+rest-.1,.17,figures):undefined
    if(at===undefined)continue
    put('tag',at,HEAD,[1,1])
    figures.push([at,.17])
  }
  // Without a deep board its cloth begins at the wall.
  if(awning)put('awning',0,HEAD,[width,.6],{trim:canvas,out:sign==='board'?0:-.16,bay:[shop.bay[0]+(awning===1?128:0),plan,0,0]})
  else if(sign==='board'&&(timber||eatery(kind)))for(let i=0,k=Math.max(2,Math.round(width/1.6));i<k;i++)put('swan',-width/2+(i+.5)*width/k,HEAD+.5,[1,1])
  if(to){
    const [,,,dx,dz]=spot(0),ways={out:[1,0],right:[0,1],left:[0,-1],in:[-1,0]} as const
    furnishRoom((part,u,behind,size,way='out',{hue=0,up=0,...more}={})=>{
      // Its own axes along the wall and out of it, after the turn.
      const [c,s]=ways[way],[px,py,pz]=spot(u,up),ax=dx*c+dz*s,az=dz*c-dx*s,X=u*c+behind*s,Z=u*s-behind*c
      fit(part,[px+dz*behind,py,pz-dx*behind,ax,az],size,{...shop,...more,about:X,away:Z,wall:[-dz,dx],bay:[look.light+32+(way==='out'||way==='in'?0:64)+128*hue,plan,0,0]})
    },{trade,kind,seed,chance,width,from:shopEnd,to,door:entry?.side??0})
  }
  return {middle:new Vector3(x,y+HEAD/2,z),reach:REACH,back:to?undefined:shopEnd+.08,coat,cuts,low,entry:door?left?0:n:undefined,porch:recess,figures,plan}
}
/** The street door of a house between its shops, with its frame and its lamp. */
export function houseDoor({fit}:Fitter,{age,seed}:{age:Age;seed:number},spot:ShopFront['spot']):Place{
  const old=age==='jugend'||age==='classic',size=[1.5,2.62] as const,[x,y,z]=spot(0),stone=moulded(0xb5afa5)
  fit('door-'+age,spot(0),size,{reach:REACH,coat:doorPaint(seed),trim:stone,bay:[0,0,seed%251,0],opening:'square'})
  if(old)fit('surround-'+age,spot(0),size,{reach:REACH,trim:stone,deep:1.3})
  fit('lamp-'+(old?age:'functional'),spot(old?1.27:1.05,2.38),[1,1],{reach:36})
  return {middle:new Vector3(x,y+size[1]/2,z),reach:REACH}
}

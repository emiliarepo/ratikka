import {Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {renderGroup,uniformArray} from 'three/tsl'
import {closedLight,closedShops} from './weather.js'

/** What burns in a shop that has shut: the whole window, one lamp over the display, a light at the back, or nothing. */
export type Glow='full'|'lamp'|'back'|'dark'
/** The share of the lamps over the window that burn, of those in the room, and what is left of the window as a whole, seen from afar. */
const SHARES:Readonly<Record<Glow|'open',readonly [window:number,room:number,seen:number]>>={open:[1,1,1],full:[.8,.07,.52],lamp:[.8,.03,.15],back:[.04,.36,.17],dark:[.008,.008,.008]}
/** Until the shop opens again. Hours after midnight count on from 24. */
const DAWN=48
/** What burns first, until when, and what burns then, and how long the name stays lit. 0 is until the shop shuts. Nobody leaves
 * a name burning over a black window, and one lamp behind the glass looks black from the street, so the name goes out before that. */
type Night=readonly [first:Glow,until:number,then:Glow,name:number]
/** The shops of a kind shut one after the other between `shuts[0]` and `shuts[1]`. */
interface Habit {opens:number;shuts:readonly [number,number];nights:readonly Night[]}
const HABITS={
  // A display works for its shop as long as people pass by, and in every fourth or fifth street until the morning.
  goods:{opens:10,shuts:[18,20],nights:[['full',23.3,'dark',23.3],['lamp',25.5,'dark',0],['full',24,'dark',24],['full',22.3,'lamp',22.3],['full',DAWN,'full',DAWN],['dark',DAWN,'dark',0],['full',22.7,'dark',22.7],['full',21.6,'lamp',21.6]]},
  // Clean, bright windows that nobody could empty in a minute.
  health:{opens:8.5,shuts:[18,20],nights:[['full',DAWN,'full',DAWN],['full',DAWN,'full',0],['lamp',DAWN,'lamp',0],['full',23.5,'lamp',23.5]]},
  // Whoever works alone turns the switch at the door.
  service:{opens:9.5,shuts:[17,19.6],nights:[['full',21.4,'lamp',21.4],['lamp',DAWN,'lamp',0],['dark',DAWN,'dark',0],['back',22.4,'dark',0],['full',22.1,'dark',22.1],['lamp',23.4,'dark',0],['back',23.2,'dark',23.2]]},
  workshop:{opens:8,shuts:[16.5,18],nights:[['dark',DAWN,'dark',0],['back',DAWN,'back',0],['lamp',24,'dark',0],['lamp',DAWN,'lamp',0],['dark',DAWN,'dark',0]]},
  // A café has nothing on show, so a lit window means a light in the room.
  cafe:{opens:7.7,shuts:[18.3,22],nights:[['lamp',26,'dark',0],['back',DAWN,'back',DAWN],['dark',DAWN,'dark',0],['back',22.8,'dark',22.8],['back',24,'dark',24]]},
  // They still clean for an hour after the last guest.
  restaurant:{opens:11,shuts:[21.7,24],nights:[['back',25,'dark',0],['back',25.5,'dark',25.5],['lamp',DAWN,'lamp',0],['dark',DAWN,'dark',0],['back',DAWN,'back',0],['back',24.6,'dark',24.6]]},
  quick:{opens:10.4,shuts:[21.5,26.5],nights:[['back',27.2,'dark',0],['back',27.5,'dark',27.5],['lamp',DAWN,'lamp',0],['dark',DAWN,'dark',0]]},
  pub:{opens:13,shuts:[24.8,28],nights:[['dark',DAWN,'dark',0],['back',28.6,'dark',0],['back',29,'dark',29],['lamp',DAWN,'lamp',0]]},
  // Its coolers never go out.
  food:{opens:7,shuts:[21,23.2],nights:[['back',DAWN,'back',DAWN],['full',23.8,'back',0],['back',DAWN,'back',0],['lamp',DAWN,'lamp',0]]},
  // Nobody has rented it, by day or by night. It comes last, so that it moves no other plan.
  empty:{opens:0,shuts:[-1,-1],nights:[['dark',DAWN,'dark',0],['dark',DAWN,'dark',0]]},
} as const satisfies Readonly<Record<string,Habit>>
type Way=keyof typeof HABITS
const KINDS:Readonly<Record<Way,readonly string[]>>={
  goods:[],
  health:['pharmacy','optician','bank','chemist','hearing_aids','medical_supply','dentist'],
  service:['hairdresser','beauty','massage','tattoo','florist','pet_grooming','funeral_directors','tailor','dry_cleaning','travel_agency','estate_agent','photo','nails'],
  workshop:['car_repair','car_parts','tyres','laundry','locksmith','hardware','wholesale','computer','shoe_repair','craft','bicycle','paint','trade','glaziery'],
  cafe:['cafe','bakery','ice_cream','pastry','confectionery','tea','coffee'],
  restaurant:['restaurant'],
  quick:['fast_food','kiosk'],
  pub:['pub','bar','casino','nightclub','biergarten'],
  food:['supermarket','convenience','greengrocer'],
  empty:['empty'],
}
const ways=new Map((Object.keys(HABITS) as Way[]).flatMap(way=>KINDS[way].map(kind=>[kind,way] as const)))
interface Plan {opens:number;shuts:number;night:Night}
/** Plans count from here. What is smaller is a share of the shops of a whole city, which shut as `closedShops` says. */
export const FIRST=2
/** Shops are narrower than this, in metres. What follows the point in the number of a plan says where along the front the one lamp hangs, from the middle on. */
export const LONE=64
/** The number of a plan for a shop whose one lamp hangs `along` metres from its middle. */
export const lampAt=(plan:number,along:number)=>plan+along/LONE+.5
/** The shaders have room for so many plans. */
export const PLANS=64
const plans:Plan[]=[],firsts=new Map<Way,number>()
for(const way of Object.keys(HABITS) as Way[]){
  const {opens,shuts:[from,to],nights}:Habit=HABITS[way],n=nights.length
  firsts.set(way,FIRST+plans.length)
  // Any two next to each other in the list shut at quite different times.
  nights.forEach((night,i)=>plans.push({opens:opens+i%3*.17,shuts:from+(to-from)*(i*(n===6?5:3)%n)/(n-1),night}))
}
/** The plan of a shop: one of those of its kind, by its number, and one that leaves other lamps on than the plan `beside` does. */
export function planOf(kind:string,number:number,beside?:number){
  const way=ways.get(kind)??'goods',first=firsts.get(way)??FIRST,count=HABITS[way].nights.length
  for(let i=0;i<count;i++){
    const plan=first+(number+i)%count
    if(beside===undefined||beside<FIRST||firstGlow(plan)!==firstGlow(beside))return plan
  }
  return first+number%count
}
/** What a plan leaves on when its shop shuts. */
export const firstGlow=(plan:number)=>plans[plan-FIRST].night[0]
/** Before noon the evening still counts on. */
const late=(hour:number,opens:number)=>{const h=(hour%24+24)%24;return h<opens?h+24:h}
/** The plan of a light that burns all night, as in the passage through a house: the share of the shops that is never all shut. */
export const NIGHTLONG=1
/** Whether somebody still sells there. */
export function trades(plan:number,hour:number){
  if(plan<FIRST)return plan+.004>closedShops(hour)
  const {opens,shuts}=plans[plan-FIRST]
  return late(hour,opens)<shuts
}
export function glowAt(plan:number,hour:number):Glow|'open'{
  if(trades(plan,hour))return 'open'
  const {opens,night:[first,until,then]}=plans[plan-FIRST]
  return late(hour,opens)<until?first:then
}
/** Whether the name over the shop is lit. */
export function named(plan:number,hour:number){
  if(trades(plan,hour))return true
  const {opens,night}=plans[plan-FIRST]
  return late(hour,opens)<night[3]
}
/** How bright the window of a shop is on the pavement in front of it, beside the hours when it is open. */
export const spills=(plan:number,hour:number)=>trades(plan,hour)?1:plan<FIRST?closedLight:SHARES[glowAt(plan,hour)][2]
/** Kinds that let a grille down behind the glass, as what they sell is small and dear. */
const GUARDED:ReadonlySet<string>=new Set(['jewelry','electronics','second_hand','kiosk','alcohol','antiques','computer','mobile_phone','photo','music','watches','pawnbroker','tobacco'])
const never:ReadonlySet<Way>=new Set<Way>(['cafe','restaurant','pub','health','service','empty'])
/** Whether this shop has a grille: most of those that sell such things, and hardly any other. */
export const guarded=(kind:string,number:number)=>GUARDED.has(kind)?number%7<5:!never.has(ways.get(kind)??'goods')&&number%13===3

export type Hours=ReturnType<typeof createHours>
/** What the plans mean at the hour that was last set, for the shaders: the share of the lamps over the window, of those in the room, and of
 * the window as a whole. The last is how much of its light the name keeps, and 2 more where only one lamp burns. */
export function createHours(){
  const rows=Array.from({length:PLANS},()=>new Vector4(1,1,1,1))
  const table=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  return {rows,at:(plan:Node<'float'>)=>table.element(plan.add(.01).toInt()),
    set(hour:number,night:number){
      plans.forEach((_,i)=>{
        const plan=i+FIRST,glow=glowAt(plan,hour)
        // By day letters are seen by the light of the street, so nobody notices when they go out.
        rows[plan].set(...SHARES[glow],(named(plan,hour)?1:1-.94*night)+(glow==='lamp'?2:0))
      })
    }}
}
/** Whether a shop is open, by its row of the table. */
export const isOpen=(row:Node<'vec4'>)=>row.x.greaterThan(.99)

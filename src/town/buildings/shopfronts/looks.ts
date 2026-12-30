import {eatery} from './model.js'
import {TRADES,tradeOf,type Trade} from './room.js'

/** The light of the lamps in a shop. The first is the common one, and the others go from candles and old brass to tubes. */
export const LIGHTS=[[1.86,1.47,.99],[2.15,1.24,.5],[1.66,1.55,1.32],[1.36,1.56,1.76],[1.98,1.36,1.3],[1.42,1.62,1.3]] as const
const [WARM,EMBER,NEUTRAL,COOL,ROSE,TUBES]=[0,1,2,3,4,5]
/** How cool each looks on the pavement in front, from 0 to 1. */
const COOLNESS=[.4,.05,.75,1,.3,.85]
/** What suits a trade. A chemist never sits in candle light, and a pub never under tubes. */
const suits:Readonly<Record<Trade,readonly number[]>>={
  cafe:[WARM,EMBER,NEUTRAL],clothes:[NEUTRAL,WARM,ROSE,COOL],food:[TUBES,COOL,NEUTRAL],books:[WARM,EMBER,NEUTRAL],flowers:[ROSE,NEUTRAL,TUBES],salon:[COOL,ROSE,NEUTRAL],
  pub:[EMBER,WARM],pharmacy:[COOL,TUBES],glasses:[NEUTRAL,COOL],
}
/** Boards are painted dark enough for pale letters. */
const paints:Readonly<Record<string,readonly number[]>>={
  eat:[0x23504b,0x71372e,0x2a2c2b,0x8a5a22,0x293f56,0x5c2436,0x49552f],
  sell:[0x293f56,0x723745,0x3a3d40,0x23504b,0x8c4128,0x4a3f63,0x2f5f74,0x6b5a3c],
  florist:[0x355342,0x5b6b3c,0x6d4257],pharmacy:[0x0b7048],
}
/** The letters of the board: how they are cut, and whether all of them are capitals. */
export const FACES=['bold 43px Arial, sans-serif','bold 44px Georgia, serif','italic 46px Georgia, serif','600 45px "Trebuchet MS", sans-serif','bold 47px "Arial Narrow", "Helvetica Neue", sans-serif'] as const
const faces:Readonly<Record<string,readonly number[]>>={eat:[1,2,3,0],sell:[0,3,1,4,2]}
/** What burns at night after a shop has shut, as shares of the lamps over the window and of those in the room: the window alone, one lamp at the back,
 * hardly anything, or a little of both. */
export const NIGHTS=[[.72,.045],[.07,.4],[.14,.09],[.42,.2]] as const

export interface Look {trade:number;light:number;cool:number;paint:number;face:number;capitals:boolean;night:number;blade:boolean}
interface Kept {readonly kind:string;readonly id:string;readonly store?:string}
/** From a list, what this shop would take, or the next that differs from what is beside it. */
function other<V>(list:readonly V[],start:number,...beside:readonly (V|undefined)[]){
  for(let i=0;i<list.length;i++){
    const value=list[(start+i)%list.length]
    if(!beside.includes(value))return value
  }
  return list[start%list.length]
}
const known=new WeakMap<readonly Kept[],readonly Look[]>()
/** How each shop of a wall looks. Two neighbours never have the same paint, light and letters unless their trade leaves no choice. */
export function looksOf(shops:readonly Kept[]):readonly Look[]{
  const made=known.get(shops)
  if(made)return made
  const looks:Look[]=[]
  for(const {kind,id,store} of shops){
    const n=Math.abs(Number(id.slice(1)))||0,before=looks.at(-1)
    // The windows of a large store belong together.
    if(store&&before){looks.push(before);continue}
    const eats=eatery(kind)||kind==='bakery',group=eats?'eat':'sell',trade=tradeOf(kind,n%5)
    const light=other(suits[TRADES[trade]],n,before?.light),face=other(faces[group],Math.floor(n/3),before?.face)
    looks.push({trade,light,cool:COOLNESS[light],paint:other(paints[kind]??paints[group],Math.floor(n/5),before?.paint),face,capitals:face!==2&&n%7<5,
      night:other([0,1,2,3],Math.floor(n/2),before?.night),blade:n%5<3})
  }
  known.set(shops,looks)
  return looks
}

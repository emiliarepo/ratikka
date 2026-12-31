import {eatery} from './model.js'
import type {Age} from '../residential/sashes.js'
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
  eat:[0x23504b,0x71372e,0x2a2c2b,0x7a5a38,0x293f56,0x5c2436,0x49552f],
  sell:[0x293f56,0x723745,0x3a3d40,0x23504b,0x8c4128,0x4a3f63,0x2f5f74,0x6b5a3c],
  florist:[0x355342,0x5b6b3c,0x6d4257],pharmacy:[0x0b7048],
}
/** The letters of the board: how they are cut, and whether all of them are capitals. */
export const FACES=['bold 43px Arial, sans-serif','bold 44px Georgia, serif','italic 46px Georgia, serif','600 45px "Trebuchet MS", sans-serif','bold 47px "Arial Narrow", "Helvetica Neue", sans-serif'] as const
const faces:Readonly<Record<string,readonly number[]>>={eat:[1,2,3,0],sell:[0,3,1,4,2]}
/** What burns at night after a shop has shut, as shares of the lamps over the window and of those in the room: the window alone, one lamp at the back,
 * hardly anything, or a little of both. */
export const NIGHTS=[[.72,.045],[.07,.4],[.14,.09],[.42,.2]] as const

export interface Look {trade:number;light:number;cool:number;paint:number;face:number;capitals:boolean;night:number;blade:boolean;awning:Awning}
/** None, one colour, or stripes. */
export type Awning=0|1|2
/** What carries the name: a deep board, a narrow one, a flat sheet of enamel, or nothing but letters on the stone. */
export type Sign='board'|'slim'|'sheet'|'stone'
/** The middle of each over the pavement, how high and how far out it is, and the height and place of its letters. */
export const SIGNS={board:{y:3.01,high:.59,out:.26,letters:.47,at:3.005},slim:{y:2.95,high:.33,out:.18,letters:.29,at:2.95},sheet:{y:3.03,high:.5,out:.145,letters:.36,at:3.03},stone:{y:0,high:0,out:.12,letters:.38,at:3.01}} as const
export interface Build {sign:Sign;
  /** Whether the door stands back from the street. */
  porch:boolean;timber:boolean;
  /** The colour of letters on stone. */
  ink:number}
/** What suits a house. Old ones keep carved stone and boards of wood, and later ones have steel. */
const signs:Readonly<Record<Age,readonly Sign[]>>={jugend:['stone','board','slim'],classic:['board','stone','slim'],functional:['sheet','slim','stone'],modern:['sheet','stone','slim'],timber:['board','slim']}
const awned:ReadonlySet<string>=new Set(['cafe','restaurant','craft','florist','second_hand','bakery','pub','books','clothes','shoes'])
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
      night:other([0,1,2,3],Math.floor(n/2),before?.night),blade:n%5<3,
      awning:awned.has(kind)&&!before?.awning&&Math.floor(n/7)%5<3?Math.floor(n/11)%3?1:2:0})
  }
  known.set(shops,looks)
  return looks
}
/** How the front of each shop is built, by the age of its house. No two neighbours have the same sign. */
export function buildsOf(shops:readonly Kept[],age:Age='classic'):readonly Build[]{
  const builds:Build[]=[]
  for(const {kind,id} of shops){
    const n=Math.abs(Number(id.slice(1)))||0,before=builds.at(-1),late=age==='modern'||age==='functional'
    const wood=eatery(kind)||kind==='books'||kind==='bakery'
    builds.push({sign:other(signs[age],Math.floor(n/13),before?.sign),porch:!before?.porch&&Math.floor(n/17)%5<2,timber:late?wood&&n%3===0:wood||n%5===0,ink:[0xffffff,0xc79a52,0xc8553d][Math.floor(n/19)%3]})
  }
  return builds
}

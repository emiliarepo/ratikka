import {finite,record} from '../../core/rc.js'

/** A single ticket lasts 80 minutes on the game clock. There is no money. */
export const VALID=80*60
/** Stops ridden before inspectors can appear again. */
const REST=24
const CHANCE=.055

export interface Wallet {
  /** Service time of purchase, or null with no ticket. */
  bought:number|null
  /** Rides finished so far. Nobody is checked on the first. */
  rides:number
  /** Stops left before another visit can happen. */
  rest:number
}
export const emptyWallet=():Wallet=>({bought:null,rides:0,rest:0})

export function readWallet(value:unknown):Wallet{
  const w=emptyWallet()
  if(!record(value))return w
  if(finite(value.bought))w.bought=value.bought
  if(finite(value.rides)&&value.rides>=0)w.rides=Math.floor(value.rides)
  if(finite(value.rest)&&value.rest>=0)w.rest=Math.min(REST,Math.floor(value.rest))
  return w
}

/** The clock can jump either way between journeys. A ticket never works before it was bought. */
export const holdsTicket=(w:Wallet,clock:number)=>w.bought!==null&&clock>=w.bought&&clock<w.bought+VALID

/** Decide at each stop whether inspectors come aboard. */
export function inspectorsBoard(w:Wallet,stopsLeft:number,random:()=>number){
  if(w.rest>0){w.rest--;return false}
  if(w.rides<1||stopsLeft<2||random()>=CHANCE)return false
  w.rest=REST
  return true
}

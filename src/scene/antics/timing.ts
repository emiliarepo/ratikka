/** What happens when, without anything to draw. */
import {clamp,smooth} from '../../core/route.js'

/** Degrees in the vehicle, `on` seconds after the stove was lit. Water on the stones adds a little for a while. */
export const heat=(on:number,sinceWater=Infinity)=>
  Math.round(80-60*Math.exp(-((on/4)**1.5))+(sinceWater<20?6*Math.exp(-sinceWater/5):0))
/** How much the windows have steamed up, from 0 to 1. */
export const steam=(degrees:number)=>smooth((degrees-32)/44)

/** Centimetres past the mark. Short of it is negative. */
export const missed=(ahead:number)=>Math.round(-ahead*100)||0
export interface Verdict {fi:string;en:string}
/** What the inspectors say about a stone that stopped `cm` past the mark. */
export function verdict(cm:number,steered:boolean):Verdict{
  const off=Math.abs(cm)
  if(!steered)return off<=5?{fi:'Napissa. Epäilyttävän tasaista.',en:'On the button. Suspiciously even.'}:
    {fi:'Automaatti heitti. Pöytäkirjaan se silti menee.',en:'The timetable threw that one. It still goes on record.'}
  if(off<=5)return {fi:'Napissa. Pidätämme aplodit.',en:'On the button. We are withholding applause.'}
  if(off<=30)return {fi:'Pesässä. Kelpaa lippuna.',en:'In the house. We accept it as a ticket.'}
  if(off<=100)return cm>0?{fi:'Hieman pitkä. Kuten vuoromme.',en:'A little long. So was our shift.'}:
    {fi:'Hieman lyhyt. Harjassa ei ollut vikaa.',en:'A little short. There was nothing wrong with the broom.'}
  if(off<=250)return {fi:'Pesän reunalla. Mittaamme tämän uudelleen.',en:'Biting the edge. We will be measuring that again.'}
  return cm>0?{fi:'Läpi meni. Kivi on seuraavan pysäkin ongelma.',en:'Straight through. The next stop can have that stone.'}:
    {fi:'Hog-viivalla. Kivi poistetaan pelistä.',en:'Hogged. The stone will be removed from play.'}
}
/** The board an inspector holds up, in metres with a Finnish decimal comma. */
export const board=(cm:number)=>(cm>0?'+':cm<0?'−':'')+(Math.abs(cm)/100).toFixed(2).replace('.',',')+' m'

export type Mood='stand'|'lean'|'steal'
/** Phases of a theft in seconds from its start: the reach, the way back, the swallow and the end. */
export const THEFT={reach:1.1,back:1.9,swallow:3.4,end:4.4} as const
const LEAN=8.5
/** Decides what the gull does. `reach` is whether an ice cream can be had right now. */
export class Gull {
  mood:Mood='stand'
  /** Seconds in this mood. */
  since=0
  /** Which side of the windscreen it looks in at. */
  side=1
  private wait:number
  constructor(private readonly random:()=>number=Math.random){this.wait=7+4*random()}
  private turn(mood:Mood){this.mood=mood;this.since=0}
  /** Returns what has just begun or been done, once. */
  step(dt:number,{room,reach}:{room:boolean;reach:boolean}):'lean'|'tap'|'steal'|'got'|'swallowed'|undefined{
    const was=this.since
    this.since+=dt
    const passed=(t:number)=>was<t&&this.since>=t
    if(this.mood==='steal'){
      if(this.since>=THEFT.end){this.turn('stand');this.wait=16+10*this.random()}
      return passed(THEFT.reach)?'got':passed(THEFT.swallow)?'swallowed':undefined
    }
    if(this.mood==='lean'){
      // There is no room to hang over the edge in a tunnel, and an ice cream comes first.
      if(this.since>=LEAN||(!room||reach)&&this.since<LEAN-1)this.since=Math.max(this.since,LEAN-1)
      if(this.since>=LEAN){this.turn('stand');this.wait=reach?0:22+18*this.random()}
      else return passed(3)||passed(6)?'tap':undefined
      return
    }
    if(reach&&this.since>1.1){this.turn('steal');return 'steal'}
    if(room&&!reach&&this.since>=this.wait){
      this.side=this.random()<.5?-1:1
      this.turn('lean')
      return 'lean'
    }
  }
  /** How far it hangs over the edge, from 0 to 1. */
  get lean(){return this.mood==='lean'?smooth(this.since/1.2)*smooth((LEAN-this.since)/1):0}
  /** How far the neck has gone towards the ice cream. */
  get stretch(){
    if(this.mood!=='steal')return 0
    return clamp(smooth(this.since/THEFT.reach)*(1-smooth((this.since-THEFT.reach-.15)/(THEFT.back-THEFT.reach-.15))),0,1)
  }
  /** The place of the swallowed cone in the neck, from 0 at the head to 1, or -1. */
  get gulp(){
    const t=(this.since-THEFT.back-.5)/(THEFT.swallow-THEFT.back-.5)
    return this.mood==='steal'&&t>0&&t<1?t:-1
  }
}

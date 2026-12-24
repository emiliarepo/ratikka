import type {Stage,StageSettings} from '../scene/stage.js'
import type {MetroClient} from '../scene/metro-client.js'

/** What a part may use of the game. It never saves, and never changes the player's settings. */
export interface Host {
  readonly stage:Stage
  readonly settings:Readonly<StageSettings>
  /** The Metro, once it has loaded. */
  readonly subway?:Pick<MetroClient,'cityJourney'|'film'|'service'>
}

/** What the player can do with the vehicle in the picture. */
export type Take='drive'|'ride'
export interface Offer {take:Take;label:string}

/** One kind of screensaver. The frame in `index.ts` runs it and shows its captions. */
export interface Part {
  /** The first picture can be drawn. Until then the loading cover stays up. */
  readonly ready:Promise<void>
  /** Move on by this many seconds and draw. */
  frame(seconds:number):void
  /** A quiet line for the moment, or nothing. */
  caption():string|undefined
  /** Ways to go on as a player from this moment. Without any, the first touch ends the mode. */
  offers?():readonly Offer[]
  /** Give everything back. Work that still changes the city must end first. */
  dispose():void|Promise<void>
}
export type MakePart=(host:Host)=>Part

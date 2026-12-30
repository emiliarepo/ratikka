import type {Hit} from './dsp.js'
import {BLOCK} from './dsp.js'
import {Engine} from './engine.js'

/** What the browser has in the thread that makes sound. */
declare class AudioWorkletProcessor{readonly port:MessagePort}
declare const sampleRate:number
declare function registerProcessor(name:string,make:new(options:AudioWorkletNodeOptions)=>AudioWorkletProcessor):void

/** Runs the engine in the browser. A step of the game comes as one row of numbers, and single sounds as a list. */
class Street extends AudioWorkletProcessor{
  private readonly engine:Engine
  private load=0
  constructor({numberOfOutputs}:AudioWorkletNodeOptions){
    super()
    const engine=this.engine=new Engine(sampleRate,numberOfOutputs===1)
    this.port.onmessage=({data}:MessageEvent<Float32Array|readonly Hit[]>)=>data instanceof Float32Array?engine.take(data):engine.hit(data)
  }
  process(_:unknown,[[left,right],...places]:Float32Array[][]){
    const {engine}=this,began=Date.now()
    engine.render()
    // The clock only knows whole milliseconds, but over many blocks they add up to the truth. Half of the time is the most that it may take.
    this.load+=((Date.now()-began)*sampleRate/BLOCK/1000-this.load)*.01
    engine.spare=Math.max(0,Math.min(1,(.5-this.load)/.2))
    left.set(engine.left)
    right.set(engine.right)
    for(const [i,[out]] of places.entries())out.set(i<engine.straight.length?engine.straight[i]:engine.sky[i-engine.straight.length])
    return true
  }
}
registerProcessor('street',Street)

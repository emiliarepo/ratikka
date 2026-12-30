import {createVoices,seeded,unit} from './voices.js'

/** A vehicle that sets out: a number of its line, where it is from left to right, and how near from 0 to 1. */
export interface Departure {line:number;pan:number;near:number}
export interface NightFrame {
  /** How far the camera has left the street behind, and how close time is to its highest speed, from 0 to 1. */
  height:number
  pace:number
  hour:number
  /** The light of the sky and the vehicles on their way, each from 0 to 1. */
  light:number
  busy:number
  departures:readonly Departure[]
  /** The first tram of the morning sets out in this very picture. */
  first:boolean
  /** How busy the sky is with rockets, from 0 to 1. Most nights have none. */
  rockets?:number
  volume:number
}

/** Steps of a scale without half tones, so that whatever sounds together fits. */
const SCALE=[0,2,4,7,9],ROOT=146.83
const note=(step:number)=>ROOT*2**(Math.floor(step/5)+SCALE[(step%5+5)%5]/12)
/** The tones of a bell above the one that is heard, with their strength and how long they ring. */
const BELL=[[.5,.6,1],[1,1,.72],[1.19,.42,.6],[1.5,.3,.45],[2,.5,.34],[2.74,.2,.2],[3.01,.12,.15]] as const
/** The bell of a tram, struck twice when the first one of the morning leaves. */
const GONG=[[1,1,1],[2.76,.36,.5],[5.4,.14,.25]] as const
/** The whole of it, so that it stands a little above the sound of a quiet street. */
const LOUD=.6
/** So many departures are heard in a second. At rush hour they shimmer, and the first trams of the morning come alone. */
const MOST=15
/** Bangs in a second when the whole city fires, and seconds for which its thunder rolls on. Midnight itself is over in a moment up here. */
const BANGS=34,ROLLS=1.3

/** A night from above, heard: wind, a chord that follows the sun, a hum that grows with the number of vehicles,
 * a note for each vehicle that sets out, a far bell on every hour, and the bell of the first tram. */
export function createNightSound(c:AudioContext,out:AudioNode=c.destination){
  const random=seeded(1917),{glide,bus,layer,hit,dispose}=createVoices(c,random,{seconds:4.1,slide:.3,rest:200,attack:.006,bend:1})
  const master=c.createGain(),guard=c.createDynamicsCompressor()
  master.gain.value=0
  guard.threshold.value=-14
  guard.ratio.value=6
  master.connect(guard).connect(out)
  // Everything up here comes from far away, so it lingers.
  const echo=c.createDelay(1),again=c.createGain(),soft=c.createBiquadFilter(),wet=c.createGain()
  echo.delayTime.value=.37
  again.gain.value=.46
  soft.frequency.value=2100
  wet.gain.value=.5
  wet.connect(echo).connect(soft).connect(again).connect(echo)
  soft.connect(master)
  const place=(pan:number,cutoff:number)=>{
    const b=bus(master,pan,cutoff)
    b.output.connect(wet)
    return b.input
  }
  const windL=layer(bus(master,-.55,2400).input,.6),windR=layer(bus(master,.55,2400).input,.6),hiss=layer(bus(master,0,5200).input,.4)
  const pad=place(0,900),chord=[[0,1],[3,1],[5,.8],[7,.55],[8,.5]].map(([step,level],i)=>({
    a:layer(pad,0,-.4+.2*i),b:layer(pad,0,.4-.2*i),hz:note(step-5),level,warm:i>2}))
  const hum=bus(master,0,300),drones=[[1,-.3],[1.004,.3],[1.5,-.1],[2.003,.15]].map(([k,pan])=>{const v=layer(hum.input,0,pan);return (level:number)=>v(ROOT/2*k,level)})
  const plucks=[-.7,-.35,0,.35,.7].map(pan=>place(pan,5200)),bells=place(.12,3600)
  /** The thunder of the city and the horns of its ships, made in the first night that has them. */
  function blaze(){
    const deep=bus(master,0,520),ships=place(-.2,700)
    return {thunder:[-.6,.6].map(pan=>layer(deep.input,.5,pan)),crackle:layer(bus(master,.1,7000).input,.7),
      horns:[[-13,1],[-11,.7],[-8,.6]].map(([step,level])=>{const play=layer(ships,0,level-.8);return (on:number)=>play(note(step),.06*level*on)})}
  }
  let fire:ReturnType<typeof blaze>|undefined,rolls=0,owed=0
  let hour:number|undefined,room=0,last=c.currentTime,rang=-1
  return {
    frame({height,pace,hour:now,light,busy,departures,first,volume,rockets=0}:NightFrame){
      const t=c.currentTime,air=unit(height)
      glide(master.gain,LOUD*unit(volume),.05)
      const gust=.62+.24*Math.sin(t*.47)+.14*Math.sin(t*1.13+1)
      windL(260+190*gust+240*pace,air*(.05+.1*gust+.05*pace))
      windR(420-120*gust+300*pace,air*(.05+.09*(1.2-gust)+.05*pace))
      hiss(2600+900*pace,air*pace*.022)
      // By day the chord opens upwards. In the night only its ground is left.
      const swell=air*(.35+.65*pace)
      glide(pad.gain,1-.65*unit(rolls),.12)
      for(const {a,b,hz,level,warm} of chord){
        const own=level*swell*(warm?.012+.04*light:.036-.012*light)
        a(hz*.9985,own)
        b(hz*1.0015*(warm&&light>.5?2:1),own*.8)
      }
      glide(hum.input.gain,1-.6*unit(rolls),.12)
      glide(hum.cutoff,170+1500*busy**1.6,.25)
      drones.forEach((play,i)=>play(air*pace*busy*[.032,.032,.02,.014][i]))
      rolls=Math.max(rockets,rolls*Math.exp(-Math.max(0,t-last)/ROLLS))
      if(rockets>0)fire??=blaze()
      if(fire){
        const loud=air*rolls**.7
        fire.thunder.forEach((play,i)=>play(150+60*Math.sin(t*(3.1+i)),loud*1.3))
        fire.crackle(3400,loud*.07)
        for(const horn of fire.horns)horn(air*unit(rolls*1.6-.5))
        for(owed=Math.min(6,owed+BANGS*rolls**.8*Math.max(0,t-last));owed>=1;owed--){
          // From up here one hears them all, the near ones hard and the far ones dull.
          const near=random()**2,hz=170+620*near,at=plucks[Math.floor(random()*plucks.length)],after=random()*.09,level=air*(.55+1.1*near)
          hit(at,hz,level,.16+.3*(1-near),after,.6,hz*.45)
          if(near>.45)hit(at,2600+1800*random(),level*.5,.09,after,.8)
        }
      }
      room=Math.min(4,room+(t-last)*MOST)
      last=t
      const few=1/Math.sqrt(1+departures.length)
      for(const {line,pan,near} of departures){
        if(room<1)break
        room--
        const hz=note(4+line%11),level=air*(.018+.03*near)*(.55+.45*few)*(1.25-.5*busy),delay=random()*.05
        const at=plucks[Math.round((unit(pan*.5+.5))*4)]
        hit(at,hz*2,level,1.5,delay)
        hit(at,hz*4.01,level*.3,.5,delay)
      }
      if(first)for(const after of [0,.17])for(const [k,part,ring] of GONG)hit(plucks[2],note(16)*k,air*.085*part,2.6*ring,after)
      const struck=Math.floor(now)
      const main=struck%6===0
      // The hours of the evening fly by too fast for a bell each.
      if(hour!==undefined&&struck!==hour&&pace>.02&&(main||t-rang>.5)){
        rang=t
        const level=air*(main?.075:.022),hz=note(main?-3:0)
        for(const [k,part,ring] of BELL)hit(bells,hz*k,level*part,(main?5.5:3.2)*ring)
      }
      hour=struck
    },
    /** The same sound for a film. */
    stream(){
      const film=c.createMediaStreamDestination()
      guard.connect(film)
      return film.stream
    },
    /** Fade out, and be gone a moment later. */
    leave(seconds=.4){
      glide(master.gain,0,seconds/4)
      setTimeout(()=>{dispose();master.disconnect();guard.disconnect()},1000*seconds)
    },
  }
}
export type NightSound=ReturnType<typeof createNightSound>

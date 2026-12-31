import {createVoices,seeded,unit} from './voices.js'

export interface YearSound {
  /** Each from 0 to 1: how hard it rains, how much snow lies and swallows what is heard, how much wind there is, and how many birds sing. */
  rain:number
  snow:number
  wind:number
  birds:number
  /** Trams that pass, by how near they are, how fast from 0 to 1, and where from left to right. */
  trams:readonly {near:number;fast:number;pan:number}[]
  volume:number
}
/** The whole of it, about as loud as a quiet street, and songs in a second when all birds sing. */
const LOUD=.8,SONGS=3.4
/** Songs: the tones of each, as shares of its lowest one, and seconds from one to the next. */
const TUNES=[[[1,1.26,1.12],.13],[[1.5,1,1.5,1],.09],[[1,1.07,1.15,1.24,1.1],.07],[[1.33,1],.21]] as const

/** A year at a stop, heard from its bench: wind, rain on the roof, the hush of snow, birds in May, and trams that rush by. */
export function createYearSound(c:AudioContext,out:AudioNode=c.destination){
  const random=seeded(2106),{glide,bus,layer,hit,dispose}=createVoices(c,random,{seconds:3.7,slide:.25,rest:220,attack:.012,bend:.9})
  const master=c.createGain(),guard=c.createDynamicsCompressor()
  master.gain.value=0
  guard.threshold.value=-14
  guard.ratio.value=5
  master.connect(guard).connect(out)
  const air=bus(master,0,3200),wind=[-.6,.6].map(pan=>layer(air.input,.5,pan)),fall=bus(master,0,9000),roof=[-.4,.4].map(pan=>layer(fall.input,.45,pan)),patter=layer(fall.input,1.4)
  const near=bus(master,0,1400),rumble=layer(near.input,.7),rails=layer(near.input,3),crowns=[-.75,-.3,.2,.7].map(pan=>bus(master,pan,8200).input)
  let owed=0,last=c.currentTime
  return {
    frame({rain,snow,wind:blows,birds,trams,volume}:YearSound){
      const t=c.currentTime,hush=1-.72*unit(snow),step=Math.min(.2,Math.max(0,t-last))
      last=t
      glide(master.gain,LOUD*unit(volume),.05)
      const gust=.6+.25*Math.sin(t*.53)+.15*Math.sin(t*1.31+1)
      wind.forEach((play,i)=>play(240+(i?120:190)*gust,(.035+.1*unit(blows)*gust)*hush))
      // The square lets a shower swell and fade, as an ear hears steps of loudness and not of pressure.
      const wet=unit(rain)**2
      roof.forEach((play,i)=>play(2300+500*i,.08*wet))
      patter(5200,.025*wet)
      // The nearest one is heard. Snow dulls it, and its wheels sing where the rails are bare.
      const one=trams.reduce<YearSound['trams'][number]|undefined>((a,b)=>!a||b.near>a.near?b:a,undefined),loud=one?unit(one.near)**2*unit(one.fast):0
      glide(near.pan,one?one.pan:0,.08)
      glide(near.cutoff,900+1900*loud*hush,.1)
      rumble(95+70*(one?.fast??0),.5*loud*(.6+.4*hush))
      rails(640+420*(one?.fast??0),.13*loud*hush)
      for(owed=Math.min(3,owed+SONGS*unit(birds)*step);owed>=1;owed--){
        const [tones,apart]=TUNES[Math.floor(random()*TUNES.length)],low=2300+1900*random(),level=(.012+.03*random())*unit(birds),from=crowns[Math.floor(random()*crowns.length)],after=random()*.2
        tones.forEach((k,i)=>hit(from,low*k,level,apart*1.3,after+i*apart,0,low*k*(.9+.22*random())))
      }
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
    }
  }
}

import type {Hit} from './engine/dsp.js'

export type Antic='whistle'|'ticket'|'launch'|'splash'|'thump'|'sweep'|'sand'|'radio'|'engine'|'warning'|'loyly'|'gull'|'tap'|'gulp'|'key'

const tone=(hz:number,level:number,seconds:number,delay=0,end=hz,attack=.004):Hit=>({hz,level,seconds,delay,end,attack})
/** A band of noise. */
const rush=(hz:number,level:number,seconds:number,delay:number,q:number,end=hz,attack=.004):Hit=>({hz,level:level*.5,seconds,delay,q,end,attack})

/** An arc on a frosted wire, so many metres away: dry snaps over a rough hum. Air takes the high notes first, and sound needs its time. */
export function crackle(metres:number,seconds:number,random:()=>number):Hit[]{
  const loud=.68/(1+metres/45),bright=1/(1+metres/160),after=metres/331
  return [rush(320*bright+90,.34*loud,seconds+.05,after,1.1,210,.002),...Array.from({length:Math.ceil(Math.min(26,seconds*75)*bright)},()=>
    rush((2300+random()*5200)*bright,(.35+random()*.75)*loud,.008+random()*.02,after+random()*seconds,1.3,1800*bright,.0006))]
}

/** Single effects outside the running soundscape. `seconds` stretches the whistle over a flight. */
export function antic(kind:Antic,seconds:number,random:()=>number):Hit[]{
  if(kind==='whistle')return [tone(2350,.034,.33,0,2140,.018),tone(2440,.023,.27,.03,2300,.02)]
  if(kind==='ticket')return [988,1319].map((hz,i)=>tone(hz,.07,.2,i*.1))
  if(kind==='warning')return [784,659,523].map((hz,i)=>tone(hz,.1,.7,i*.28,hz,.015))
  if(kind==='launch')return [tone(95,.3,.5,0,340),tone(190,.12,.6,0,720),tone(1450,.045,seconds,.15,420,.3),rush(900,.2,.8,0,.7,300,.05)]
  if(kind==='splash')return [rush(1300,.9,1.1,0,.5,320,.01),rush(2600,.4,.7,.08,.6,900,.03),
    ...[0,1,2,3,4].map(i=>tone(500+random()*500,.05,.12,.4+i*.13,1100))]
  if(kind==='thump')return [tone(90,.3,.3,0,42),rush(1100,.5,.4,0,.5,420)]
  if(kind==='sand')return [rush(4200,.5,seconds,0,.6,3300,.06),rush(1900,.16,seconds*.8,.05,.8,1500,.1)]
  if(kind==='radio')return [...[1180,1180,880].map((hz,i)=>tone(hz,.05,.12,i*.15)),rush(1500,.22,1.1,.5,1.6,1900,.05)]
  if(kind==='engine')return [...[0,1,2,3,4].map(i=>tone(105,.22,.13,i*.14,82)),tone(58,.3,2.6,.75,128,.12),rush(420,.2,2.2,.75,.7,640,.2)]
  // Water on hot stones: a crack, a wide hiss that falls as it boils away, and spitting drops.
  if(kind==='loyly')return [rush(5200,.55,.3,0,.4,7200),rush(6400,.5,seconds,.03,.35,3400,.05),rush(2500,.26,seconds*.8,.05,.5,1200,.07),
    ...Array.from({length:14},()=>rush(3000+random()*3800,.1+random()*.14,.05,.1+random()*seconds*.8,2.4))]
  // The long call: one long note, then a shorter laugh that slows down.
  if(kind==='gull')return [[0,.62,1130],[.68,.3,1390],[1.02,.27,1370],[1.33,.27,1330],[1.66,.3,1260],[2.02,.34,1160]].flatMap(([at,long,top])=>
    [tone(top*.8,.12,long,at,top,.05),tone(top*1.6,.05,long*.9,at,top*2,.05),rush(top*2.4,.16,long*.7,at,3.2,top*2.9,.04)])
  if(kind==='tap')return [0,.21,.34].flatMap(at=>[tone(1900,.13,.05,at,1500),rush(3700,.3,.035,at,1.4)])
  // A key of the desk goes down and comes up again.
  if(kind==='key')return [0,.11+random()*.03].flatMap((at,i)=>[rush(1900-i*350,.05,.022,at,2,1500,.0012),tone(520+random()*60,.016,.03,at,380,.002)])
  if(kind==='gulp')return [tone(240,.24,.2,0,105,.02),tone(160,.2,.24,.24,330,.03)]
  return [...Array.from({length:Math.ceil(seconds*5)},(_,i)=>rush(2300+random()*500,.3,.17,i*.2,.8,1500,.05)),rush(210,.12,seconds,0,2.5,90,.1)]
}

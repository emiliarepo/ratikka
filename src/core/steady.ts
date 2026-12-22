// Keeps a ride moving on a phone that cannot draw the chosen picture in time.
// It leaves out one costly part at a time, checks that this paid off, and puts
// the part back once the phone has caught its breath. The player's settings
// and the scenery level stay as they are.
export const cuts=['light','reflections','pixels','shadows'] as const
export type Cut=typeof cuts[number]
export type Cuts=ReadonlySet<Cut>
const names:Readonly<Record<Cut,string>>={
  light:'full light effects',reflections:'reflections',pixels:'full resolution',shadows:'sun shadows',
}

/** What the last session settled on, for the settings it was found with. */
export interface Settled {
  chosen:string
  out:Cut[]
  wait:number
  /** Hardly playable with everything useful left out. */
  poor:boolean
}
export function settled(value:unknown):value is Settled{
  if(typeof value!=='object'||value===null)return false
  const s=value as Partial<Settled>
  return typeof s.chosen==='string'&&typeof s.poor==='boolean'&&typeof s.wait==='number'&&s.wait>=FIRST&&s.wait<=LONGEST&&
    Array.isArray(s.out)&&s.out.every(c=>cuts.includes(c))
}

/** A steady 30 is how phones save power, so only slower than this is slow. */
const SLOW=1000/27,CRAWL=1000/15,POOR=1000/20
const WINDOW=1000,REST=5000,SETTLE=1000,TRIAL=2000
const FIRST=20000,LONGEST=300000,GAIN=1.1
// Longer than this is a page that was put aside, not a frame.
const ASIDE=3000

const middle=(values:readonly number[])=>[...values].sort((a,b)=>a-b)[(values.length-1)>>1]
/** Mean of the middle half. Finer than the median where the screen only
 * allows whole refreshes, and still blind to a single hitch. */
function typical(values:readonly number[]){
  const sorted=[...values].sort((a,b)=>a-b),edge=sorted.length>>2
  const half=sorted.slice(edge,sorted.length-edge)
  return half.reduce((sum,v)=>sum+v,0)/half.length
}
const fps=(gap:number)=>Math.round(1000/gap)

type Trial={cut:Cut;before:number;settle:number}

/** `useful` says which parts cost anything where the player is now. */
export function createSteady(useful:()=>Cuts,report:(line:string)=>void,save:(settled:Settled)=>void=()=>{}){
  const out=new Set<Cut>(),useless=new Set<Cut>()
  let chosen='',rest=REST,wait=FIRST,good=0,slow=0,hopeless=0,since=Infinity
  let restored:Cut|undefined,trial:Trial|undefined
  let gaps:number[]=[],work:number[]=[],elapsed=0,beyond=false,poor=false

  const clear=()=>{gaps=[];work=[];elapsed=0}
  const keep=()=>save({chosen,out:[...out],wait,poor})
  function forget(){
    out.clear();useless.clear()
    wait=FIRST;good=slow=hopeless=0;since=Infinity
    restored=trial=undefined
    beyond=poor=false
    clear()
  }
  function next(gap:number,page:number){
    // Fewer pixels do nothing for a page that is itself too slow.
    const order:readonly Cut[]=page>gap*.6?['reflections','shadows']:cuts
    const costly=useful()
    return order.find(c=>costly.has(c)&&!out.has(c)&&!useless.has(c))
  }
  function relieve(gap:number,page:number){
    const line=`${fps(gap)} fps, page ${page.toFixed(0)} ms a frame`
    slow=good=0
    if(restored&&since<60000){
      const cut=restored
      wait=Math.min(LONGEST,wait*2)
      out.add(cut)
      restored=undefined
      report(`${line}: ${names[cut]} off again, next try after ${wait/1000} s`)
      keep()
      return
    }
    restored=undefined
    const cut=next(gap,page)
    if(!cut){
      if(!beyond)report(`${line}: nothing left to leave out`)
      beyond=true
      if(gap>POOR&&!poor){poor=true;keep()}
      return
    }
    out.add(cut)
    trial={cut,before:gap,settle:SETTLE}
    report(`${line}: ${names[cut]} off`)
  }
  function judge(){
    const {cut,before}=trial!,now=typical(gaps),gain=before/now
    trial=undefined
    clear()
    if(gain>=GAIN){
      report(`${names[cut]} off: ${fps(before)} to ${fps(now)} fps, kept`)
      return keep()
    }
    out.delete(cut)
    useless.add(cut)
    report(`${names[cut]} off: ${fps(before)} to ${fps(now)} fps, no help, back on`)
  }
  function recover(){
    const cut=[...out].pop()
    if(!cut)return
    out.delete(cut)
    restored=cut
    since=good=0
    beyond=poor=false
    report(`steady for ${wait/1000} s: ${names[cut]} back on`)
    keep()
  }
  return {
    /** Parts to leave out of the picture now. */
    out:out as Cuts,
    /** Nothing useful is left to leave out. */
    spent:()=>!trial&&![...useful()].some(c=>!out.has(c)&&!useless.has(c)),
    /** The player picked these settings. Only the same ones keep what was learnt. */
    choose(settings:string,last?:unknown){
      if(settings===chosen)return
      forget()
      chosen=settings
      if(settled(last)&&last.chosen===settings){
        for(const cut of last.out)out.add(cut)
        wait=last.wait
        if(out.size)report(`starting without ${[...out].map(c=>names[c]).join(', ')}, as last time`)
      }
    },
    /** A pause, a loading screen or a hidden page. What follows says little for a while. */
    pause(){
      rest=REST
      slow=0
      if(trial)trial.settle=SETTLE
      clear()
    },
    /** Milliseconds since the previous frame, and spent on the page in this one. */
    frame(gap:number,page:number){
      if(!(gap>0))return
      if(gap>ASIDE)return this.pause()
      if(rest>0){rest-=gap;return}
      since+=gap
      if(useless.size&&(hopeless+=gap)>LONGEST){
        useless.clear()
        hopeless=0
        beyond=false
      }
      if(trial&&trial.settle>0){trial.settle-=gap;return}
      gaps.push(gap);work.push(page);elapsed+=gap
      // Two long frames are a hitch. A row of them is a slow phone.
      if(elapsed<(trial?TRIAL:WINDOW)||gaps.length<4)return
      if(trial)return judge()
      const usual=middle(gaps),busy=middle(work),mean=typical(gaps),passed=elapsed
      clear()
      if(usual<=SLOW){
        slow=0
        good+=passed
        // It held long enough. A later slow spell is a new one.
        if(restored&&since>=60000){restored=undefined;wait=FIRST;keep()}
        if(good>=wait)recover()
        return
      }
      good=0
      slow++
      if(slow>1||usual>CRAWL)relieve(mean,busy)
    },
  }
}

// A short record of how far this session got, kept on the device. A phone that
// kills the page says nothing, so the next visit can show the last step here.
// Closed sessions have their own slot, which is written once for each page.
const slot='ratikka.v1.trace',shelf='ratikka.v1.trace.past',KEEP=3
type Store=Pick<Storage,'getItem'|'setItem'>
export type Facts=Readonly<Record<string,string|number|boolean>>
export interface Report {
  opened:string
  ended:'open'|'closed'|'background'|'graphics lost'|'error'
  steps:string[]        // seconds since the page opened, then what had begun
  latest?:string        // the last second of play, overwritten as it goes
  facts:Record<string,string|number|boolean>
}

function report(value:unknown):value is Report{
  if(typeof value!=='object'||value===null)return false
  const r=value as Partial<Report>
  return typeof r.opened==='string'&&typeof r.ended==='string'&&Array.isArray(r.steps)&&
    r.steps.every(s=>typeof s==='string')&&(r.latest===undefined||typeof r.latest==='string')&&typeof r.facts==='object'&&r.facts!==null
}

export function createTrace(store:Store|undefined,now=()=>performance.now(),date=()=>new Date()){
  const attempt=<R>(use:()=>R)=>{try{return use()}catch{return undefined}}
  const read=(name:string):unknown=>attempt(()=>JSON.parse(store?.getItem(name)??'null'))
  const saved=read(slot),shelved=read(shelf)
  const past=[saved,...Array.isArray(shelved)?shelved as unknown[]:[]].filter(report).slice(0,KEEP)
  attempt(()=>store?.setItem(shelf,JSON.stringify(past)))
  const current:Report={opened:date().toISOString(),ended:'open',steps:[],facts:{}}
  const stamp=()=>(now()/1000).toFixed(1)+' '
  const write=()=>attempt(()=>store?.setItem(slot,JSON.stringify(current)))
  return {
    /** The sessions before this one that the device still has, newest first. */
    past,
    current,
    /** Call before the work it names, so an abrupt end points at that work. */
    step(name:string,facts:Facts={}){
      current.steps.push(stamp()+name)
      // The start of the page and the most recent steps tell the story.
      if(current.steps.length>40)current.steps.splice(12,1)
      for(const [key,value] of Object.entries(facts)){
        const old=current.facts[key]
        current.facts[key]=key.startsWith('peak ')&&typeof old==='number'&&typeof value==='number'?Math.max(old,value):value
      }
      write()
    },
    /** Add to the last step, so a quick run of changes takes one line. */
    extend(text:string){
      if(!current.steps.length)return
      current.steps[current.steps.length-1]+=text
      write()
    },
    /** Where the game is now. Only the newest line is kept. */
    latest(line:string,facts:Facts={}){
      Object.assign(current.facts,facts)
      current.latest=stamp()+line
      write()
    },
    end(how:Report['ended']){
      // A failure answers itself with a reload, which is no normal goodbye. Lost graphics can first show as an error.
      if(current.ended===how||current.ended==='graphics lost'||current.ended==='error'&&how!=='graphics lost')return
      // A page that closes is hidden after its goodbye.
      if(current.ended==='closed'&&how==='background')return
      current.ended=how
      write()
    },
  }
}

const endings:Readonly<Record<Report['ended'],string>>={
  open:'stopped without warning',closed:'closed normally',background:'left in the background',
  'graphics lost':'lost its graphics','error':'stopped with an error',
}
export function describe(r:Report){
  return ['RATIKKA session '+r.opened,'Ended: '+(endings[r.ended]??r.ended),
    ...Object.entries(r.facts).map(([k,v])=>k+': '+v),...r.steps,
    ...r.latest?['Last seen: '+r.latest]:[]].join('\n')
}

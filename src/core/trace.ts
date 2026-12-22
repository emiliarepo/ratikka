// A short record of how far this session got, kept on the device. A phone that
// kills the page says nothing, so the next visit can show the last step here.
const slot='ratikka.v1.trace'
type Store=Pick<Storage,'getItem'|'setItem'>
export type Facts=Readonly<Record<string,string|number|boolean>>
export interface Report {
  opened:string
  ended:'open'|'closed'|'background'|'graphics lost'|'error'
  steps:string[]        // seconds since the page opened, then what had begun
  facts:Record<string,string|number|boolean>
}

function report(value:unknown):value is Report{
  if(typeof value!=='object'||value===null)return false
  const r=value as Partial<Report>
  return typeof r.opened==='string'&&typeof r.ended==='string'&&Array.isArray(r.steps)&&
    r.steps.every(s=>typeof s==='string')&&typeof r.facts==='object'&&r.facts!==null
}

export function createTrace(store:Store|undefined,now=()=>performance.now(),date=()=>new Date()){
  const attempt=<R>(use:()=>R)=>{try{return use()}catch{return undefined}}
  const saved:unknown=attempt(()=>JSON.parse(store?.getItem(slot)??'null'))
  const current:Report={opened:date().toISOString(),ended:'open',steps:[],facts:{}}
  const write=()=>attempt(()=>store?.setItem(slot,JSON.stringify(current)))
  return {
    /** The session before this one, if this device has seen one. */
    previous:report(saved)?saved:undefined,
    current,
    /** Call before the work it names, so an abrupt end points at that work. */
    step(name:string,facts:Facts={}){
      current.steps.push((now()/1000).toFixed(1)+' '+name)
      // The start of the page and the most recent steps tell the story.
      if(current.steps.length>40)current.steps.splice(12,1)
      for(const [key,value] of Object.entries(facts)){
        const old=current.facts[key]
        current.facts[key]=key.startsWith('peak ')&&typeof old==='number'&&typeof value==='number'?Math.max(old,value):value
      }
      write()
    },
    end(how:Report['ended']){
      // A failure answers itself with a reload, which is no normal goodbye.
      if(current.ended===how||current.ended==='error'||current.ended==='graphics lost')return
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
    ...Object.entries(r.facts).map(([k,v])=>k+': '+v),...r.steps].join('\n')
}

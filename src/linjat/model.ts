// Keys identify services, not array positions or assumptions about a terminus.
export interface Direction {
  key: string
  line: string
  destination: string
  ride: boolean
  alias?: string
  stops: readonly {code:string, name:string, name_sv?:string}[]
}

export function playableLines(directions:readonly Direction[]):string[]{
  return [...new Set(directions.filter(d=>d.ride).map(d=>d.line))]
}

export function reverse<T extends Direction>(directions:readonly T[],current:T):T|undefined {
  return directions.find(d=>d.line===current.line&&d.key!==current.key&&d.ride===current.ride)
}

export function atPlatform<T extends Direction>(directions:readonly T[],code:string|null):T[]{
  return code?directions.filter(d=>d.stops.some(s=>s.code===code)):[]
}

const fold=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()

// Exact line and stop numbers, substring search for names in either language.
export function matches(d:Direction,query:string):boolean{
  const terms=fold(query).replace(/^#/,'').split(/\s+/).filter(Boolean)
  const names=fold([d.destination,d.alias,...d.stops.flatMap(s=>[s.code,s.name,s.name_sv])].join(' '))
  return terms.every(t=>/^\d+[a-z]?$/.test(t)
    ?t===fold(d.line)||d.stops.some(s=>s.code.slice(1)===t)
    :names.includes(t)||fold(d.line).startsWith(t))
}

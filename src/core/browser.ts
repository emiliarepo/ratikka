/** The browser and its version for the session log. An iPhone no longer tells
 * its own version there, but Safari’s follows it. */
export function browserOf(agent:string){
  const found=/\b(Edg|EdgiOS|CriOS|FxiOS|Firefox|Chrome|Version)\/(\d+(?:\.\d+)*)/g,seen=new Map([...agent.matchAll(found)].map(m=>[m[1],m[2]]))
  const names={EdgiOS:'Edge',CriOS:'Chrome',FxiOS:'Firefox',Edg:'Edge',Firefox:'Firefox',Chrome:'Chrome',Version:'Safari'}
  const name=(Object.keys(names) as (keyof typeof names)[]).find(k=>seen.has(k))
  const machine=/iPhone|iPad|Android|Macintosh|Windows|Linux/.exec(agent)?.[0].replace('Macintosh','Mac')
  const system=/\bOS (\d+(?:_\d+)*) like Mac/.exec(agent)?.[1].replaceAll('_','.')
  return `${name?names[name]+' '+seen.get(name):'another browser'} on ${machine??'another machine'}${system?', which says iOS '+system:''}`
}

/** How this page was opened. A reload on an iPhone passes through another page, which web/index.html writes down. */
export function opening():{type:string;hop?:number}{
  const entry=performance.getEntriesByType('navigation')[0]
  const type=typeof PerformanceNavigationTiming!=='undefined'&&entry instanceof PerformanceNavigationTiming?entry.type:'navigate'
  try{
    const [way,ms]=(sessionStorage.getItem('ratikka.hop')??'').split(' ')
    if(way==='back')return {type:'reload',hop:Number(ms)}
  }catch{/* No storage, and so no detour either. */}
  return {type}
}

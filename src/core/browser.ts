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

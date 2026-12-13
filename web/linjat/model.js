// Treat service keys as opaque. A single direction can be available on its own.
export function playableLines(directions){
  return [...new Set(directions.filter(d=>d.ride).map(d=>d.line))]
}
export function reverse(directions,current){
  return directions.find(d=>d.line===current.line&&d.key!==current.key&&d.ride===current.ride)
}
export function atPlatform(directions,code){
  return code?directions.filter(d=>d.stops.some(s=>s.code===code)):[]
}

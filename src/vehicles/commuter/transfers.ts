// HSL station diagrams and stop IDs are paired in docs/ring-stations.md.
// Each interchange lists its rail stop, then the two adjacent tram stops.
const hubs=[
  ['H0073','H0727','H0726'],
  ['H0079','H0745','H0744']
]

export function interchange(code:string){
  return hubs.find(stops=>stops.includes(code))
}

export function tramConnection(code?:string){
  return !!code&&interchange(code)?.[0]===code
}

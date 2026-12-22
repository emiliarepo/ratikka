// Compile the actual cross sections and their fitted running grades. These
// imports have no DOM, WebGL or Three.js dependency.
import {readFileSync} from 'node:fs'
import {fitBridges} from '../web/town/bridges/fit.js'
import {stations,profile} from '../web/town/bridges/profile.js'
import type {DeckProfile} from '../web/town/bridges/profile.js'

type Span = DeckProfile & {name?: string; s0: number; s1: number; r0: number; r1: number}
type SectionRequest = {bridges: Span[]; routes: Parameters<typeof fitBridges<Span>>[1]}
type Bands = NonNullable<DeckProfile['surface']>['bands']
const {bridges,routes}: SectionRequest=JSON.parse(readFileSync(0,'utf8'))
const exact=(n: number)=>Math.round(n*1e6)/1e6
const surfaces=fitBridges(bridges,routes).map(b=>{
  let bands: Bands|undefined
  const rows=stations(b).map(s=>{
    const {strips}=profile(b,s)
    if(!bands)bands=strips.map(({kind,color,map})=>[kind,color,map])
    if(strips.length!==bands.length)throw Error('Variable section count on '+b.name)
    return [s,...strips.flatMap(p=>[p.a,p.b,p.low,p.high].map(exact))]
  })
  return {surface:{bands,rows},heights:b.heights.map(a=>a.map(exact))}
})
process.stdout.write(JSON.stringify(surfaces))

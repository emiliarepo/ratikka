// Compile the actual cross sections and their fitted running grades. These
// imports have no DOM, WebGL or Three.js dependency.
import {readFileSync} from 'node:fs'
import {fitBridges} from '../web/bridges/fit.js'
import {stations,profile} from '../web/bridges/profile.js'
const {bridges,routes}=JSON.parse(readFileSync(0,'utf8'))
const exact=n=>Math.round(n*1e6)/1e6
const surfaces=fitBridges(bridges,routes).map(b=>{
  let bands
  const rows=stations(b).map(s=>{
    const {strips}=profile(b,s)
    if(!bands)bands=strips.map(({kind,color,map})=>[kind,color,map])
    if(strips.length!==bands.length)throw Error('Variable section count on '+b.name)
    return [s,...strips.flatMap(p=>[p.a,p.b,p.low,p.high].map(exact))]
  })
  return {surface:{bands,rows},heights:b.heights.map(a=>a.map(exact))}
})
process.stdout.write(JSON.stringify(surfaces))

import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createRata} from '../web/stations/rail/index.js'
import {fakeCanvas} from '../qa/world/ground.mjs'

fakeCanvas()

const paths:unknown=JSON.parse(gunzipSync(readFileSync(process.argv[2])).toString())
const rail=createRata(paths,true)
if(!rail)throw Error('Missing regional railway')
const stairs=rail.platforms.flatMap(i=>i.wells??[]).filter(w=>w.steps>0)
process.stdout.write(JSON.stringify({cuts:rail.stationOpenings(),stairs}))

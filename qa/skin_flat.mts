// node qa/skin_flat.mjs web/city TILE HOUSE OUT [TEXEL]: the skin of a street front as flat pictures, without a graphics card.
// TEXEL is in metres. A coarse one is for a quick look.
// It writes raw pictures and a list of them. `qa/skin_sheet.py OUT` makes a sheet.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {readFileSync} from 'node:fs'
import {startGraphics} from '../web/render/levels.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {complete} from '../web/core/works.js'

startGraphics(5)
const [dir,key,house,out,coarse]=process.argv.slice(2)
const {frontsOf}=await import('../web/town/buildings/skin/house.js'),{skinOf}=await import('../web/town/buildings/skin/coat.js'),{weathering}=await import('../web/town/buildings/skin/front.js')
const fronts:unknown=JSON.parse(readFileSync(join(dir,'fronts.json'),'utf8')),tile=hydrate(readRC(dir,'tiles/'+key))
const own=tile.buildings.find(b=>b.id===house)
if(!own)throw Error('No such house')
const start=performance.now(),front=frontsOf(tile,own,fronts,tile.buildings,[])[0]
if(!front)throw Error('It has no plastered front')
if(coarse)front.front.texel=Number(coarse)
const found=performance.now()
complete(weathering(front.front,front.around))
const told=performance.now(),skin=complete(skinOf(front.front)),end=performance.now(),{across,down,pixels}=skin
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'skin.raw'),pixels)
const {wide,tall,texel,openings,ledges,base,worn,bays,course,pavement}=front.front
writeFileSync(join(out,'skin.json'),JSON.stringify({across,down,wide,tall,texel,openings,ledges,base,worn,bays,course,pavement:[...pavement]}))
console.log(`${wide.toFixed(1)} by ${tall.toFixed(1)} m, ${across} by ${down} texels of ${(texel*1000).toFixed(1)} mm, ${openings.length} openings, ${ledges.length} ledges, worn ${worn.toFixed(2)}`)
console.log(`front ${(found-start).toFixed(0)} ms, rays ${(told-found).toFixed(0)} ms, skin ${(end-told).toFixed(0)} ms`)

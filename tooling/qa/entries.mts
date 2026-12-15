import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate} from '../web/core/spatial.js'
import {inspectEntries} from '../web/view/buildings.js'

const pack=process.argv[2]??'web/city'
const fronts:unknown=JSON.parse(readFileSync(pack+'/fronts.json','utf8'))
const {cells}:{cells:string[]}=JSON.parse(readFileSync(pack+'/city.json','utf8'))
const counts:Record<string,number>={}
for(const key of cells){
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(pack+'/tiles/'+key+'.rc')).toString()))
  if(tile.key!==key)throw Error('Tile mismatch '+key)
  inspectEntries(tile,fronts,(id,e)=>{
    const status=!Number.isFinite(e.low)?'boundary':e.after>e.before?'raised':
      e.high<e.before-.25?'above':e.low>e.before+1.2?'deep':
      e.high-e.low>.25?'relief':e.low>e.before?'buried':'other'
    counts[status]=(counts[status]??0)+1
    if(process.env.ENTRY_DETAIL)console.log(JSON.stringify({key,id,status,...e}))
  })
}
console.error({tiles:cells.length,counts})

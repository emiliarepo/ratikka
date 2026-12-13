import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Ground,hydrate} from '../../web/core/spatial.js'
import {fitBridges,section} from '../../web/bridges/index.js'
import {routesFrom} from '../../web/core/route.js'

export const unpack=file=>JSON.parse(gunzipSync(readFileSync(file)))
export function load(city){
  const hash=createHash('sha256')
  function read(file){
    const data=readFileSync(city+'/'+file)
    hash.update(file).update(data)
    return JSON.parse(file.endsWith('.rc')?gunzipSync(data):data)
  }
  const meta=read('city.json'),paths=read('paths.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const ground=new Ground(meta,paths,section)
  for(const key of meta.cells){
    const tile=hydrate(read('tiles/'+key+'.rc'))
    ground.tiles.set(key,tile)
  }
  return {paths,ground,routes:routesFrom(paths),hash:hash.digest('hex')}
}

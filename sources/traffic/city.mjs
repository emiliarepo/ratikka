import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

export const web=resolve(process.argv[2]||'web')
export const out='.local/traffic/'
const moduleAt=name=>import(pathToFileURL(resolve(web,name)))
export const {Route}=await moduleAt('core/route.js')
const {Ground,hydrate}=await moduleAt('core/spatial.js')
const {section}=await moduleAt('bridges/profile.js')
const hash=createHash('sha256')
function read(name) {
  const blob=readFileSync(resolve(web,'city',name))
  hash.update(blob)
  return JSON.parse(name.endsWith('.rc')?gunzipSync(blob):blob)
}
export const meta=read('city.json'),paths=read('paths.rc')
export const ground=new Ground(meta,paths,section)
for(const key of meta.cells){
  const t=read('tiles/'+key+'.rc')
  // Only surface channels are used. Avoid retaining the scene for every tile.
  t.buildings=[]
  delete t.edges
  const {h,blocked,ground:ids,x,z,dim,factor}=hydrate(t)
  ground.tiles.set(key,{h,blocked,ground:ids,x,z,dim,factor,key})
}
export const cityHash=hash.digest('hex')

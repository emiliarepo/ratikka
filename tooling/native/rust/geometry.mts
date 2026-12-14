// Export triangles only. No canvas pixels, lighting, environment or camera.
import {register} from 'node:module'
import {pathToFileURL} from 'node:url'
import {readFileSync, writeFileSync, openSync, writeSync, closeSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Color as ThreeColor, Group as ThreeGroup, Material, Mesh, Object3D, Texture} from 'three'
import type {Paths, Routes} from '../../../.cache/qa/web/core/route.js'
import type {Point} from '../../../.cache/qa/web/core/route.js'
import type {RenderBridge} from '../../../.cache/qa/web/bridges/profile.js'
import type {BridgeBatch} from '../../../.cache/qa/web/bridges/mesh.js'

type PackedTile = {props: unknown[]; factor: number; rails: unknown[]; i: number; k: number;
  h: string; ground: string; blocked: string}
type GeometryTile = Omit<PackedTile,'h'|'ground'|'blocked'> & {key: string; x: number; z: number;
  dim: number; h: Int16Array; ground: Buffer; blocked: Buffer}
type GeometryPaths = Omit<Paths,'bridges'> & {bridges: (RenderBridge & {pylon?: number})[]}
type BridgeMesh = Omit<typeof import('../../../.cache/qa/web/bridges/mesh.js'),'batch'> & {
  // An empty palette exports untextured bridge triangles.
  batch(name: string, group: ThreeGroup, materials: Record<string, Material>, origin: Point): BridgeBatch
}
type Landmark = {replacedIds: readonly string[]} & Record<`create${string}`, () => {group: Object3D}>
type TriangleMaterial = Material & {map?: Texture|null; color: ThreeColor}
type TrackModule = {createTrack(routes: Routes, paths: GeometryPaths): {railLayer: Object3D; wireLayer: Object3D; stops: Object3D}}
type StreetModule = {streetScene(tile: GeometryTile, quality: number): Object3D}

const web=pathToFileURL((process.argv[2]||'web')+'/')
register('./three.mjs',{parentURL:import.meta.url,
  data:{three:new URL('vendor/build/three.module.js',web).href}})
// WEB is selected by the caller and its modules come from the browser build.
const game = <Module,>(file: string): Promise<Module> => import(new URL(file+'.js',web).href)
const out='.local/rust/'
const paths: GeometryPaths=JSON.parse(gunzipSync(readFileSync(out+'city/paths.rc')).toString())
const {routesFrom}=await game<typeof import('../../../.cache/qa/web/core/route.js')>('core/route')
const {batch,frame}=await game<BridgeMesh>('bridges/mesh')
const {deck}=await game<typeof import('../../../.cache/qa/web/bridges/deck.js')>('bridges/deck')
const {supports}=await game<typeof import('../../../.cache/qa/web/bridges/supports.js')>('bridges/supports')
const {tower}=await game<typeof import('../../../.cache/qa/web/bridges/tower.js')>('bridges/tower')
const {Group,Vector3,Color}=await game<typeof import('three')>('vendor/build/three.module')
const bridges=new Group()
for(const b of paths.bridges){
  if(!b.surface)throw Error('Use a bake with compiled bridge profiles')
  const m=batch(b.name,bridges,{},frame(b,b.pylon||0)(0))
  deck(b,m)
  supports(b,m)
  if(b.kind==='cable')tower(b,m)
  m.finish()
}
// Stop/landmark constructors also issue canvas drawing commands for signs.
// Skip those commands and omit textured signage from the triangle export.
const ctx=new Proxy({}, {get:(_,key)=>key==='measureText'?()=>({width:0}):()=>ctx})
Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>ctx})}})
const {createTrack}=await game<TrackModule>('view/track')
const {railLayer,wireLayer,stops}=createTrack(routesFrom(paths),paths)
const groups=[bridges,railLayer,wireLayer,stops], ids: string[]=[]
for(const name of ['tori','ateneum','ympyra','skyline']){
  const lib=await game<Landmark>('landmarks/'+name+'/index')
  groups.push(lib[`create${name[0].toUpperCase()+name.slice(1)}`]().group)
  ids.push(...lib.replacedIds)
}
const {streetScene}=await game<StreetModule>('view/street')

const meta: {cells: string[]}=JSON.parse(readFileSync(out+'city/city.json','utf8'))
function* streetFurniture(){
  for(const key of meta.cells){
    const tile: PackedTile=JSON.parse(gunzipSync(readFileSync(out+'city/tiles/'+key+'.rc')).toString())
    if(!tile.props.length||tile.factor!==3)continue
    tile.rails=[] // The native renderer builds junction rails.
    const heights=Buffer.from(tile.h,'base64')
    const hydrated = Object.assign(tile,{key,x:tile.i*192,z:tile.k*192,dim:192*tile.factor+2,
      h:new Int16Array(heights.buffer,heights.byteOffset,heights.length/2),
      ground:Buffer.from(tile.ground,'base64'),blocked:Buffer.from(tile.blocked,'base64')})
    yield streetScene(hydrated,0)
  }
}
const fd=openSync(out+'geometry.bin','w'), p=new Vector3(), c=new Color()
let count=0
for(const roots of [groups,streetFurniture()])for(const root of roots){
  root.updateMatrixWorld(true)
  root.traverse(object=>{
    const m=object as Mesh<import('three').BufferGeometry, TriangleMaterial>
    if(!m.isMesh||m.material.transparent||m.name.endsWith(' / fins'))return
    const g=m.geometry,{position,color}=g.attributes
    if(m.material.map)return
    const n=g.index?.count??position.count
    const buf=Buffer.alloc(n*16)
    for(let i=0;i<n;i++){
      const j=g.index?g.index.getX(i):i
      p.fromBufferAttribute(position,j).applyMatrix4(m.matrixWorld)
      if(color)c.fromBufferAttribute(color,j)
      else c.copy(m.material.color)
      buf.writeFloatLE(p.x,i*16)
      buf.writeFloatLE(p.y,i*16+4)
      buf.writeFloatLE(p.z,i*16+8)
      buf.writeUInt32LE(c.getHex(),i*16+12)
    }
    writeSync(fd,buf)
    count+=n/3
  })
}
closeSync(fd)
writeFileSync(out+'replaced.json',JSON.stringify(ids))
console.log(count,'triangles')

import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Mesh,type BufferGeometry,type Material,type Object3D} from 'three'
import {hydrate,type Tile} from '../../web/town/ground/spatial.js'

// qa.ci_city links web/city to the folder beside release.json.
export const root=process.env.RATIKKA_STAGE??(existsSync('web/city/city.json')?dirname(realpathSync('web/city')):'')
const inventory=root&&existsSync(join(root,'release.json'))?readFileSync(join(root,'release.json')):undefined
export const release=inventory&&createHash('sha256').update(inventory).digest('hex')
const pinned=readFileSync('deploy/city.sha256','utf8').trim()
export const skip=release===pinned?false:'needs the city pinned in deploy/city.sha256'

export const bytes=(name:string)=>readFileSync(join(root,name==='release.json'?'':'city',name))
export const buffer=async(name:string)=>Uint8Array.from(bytes(name)).buffer
export const read=(name:string):unknown=>JSON.parse((name.endsWith('.rc')?gunzipSync(bytes(name)):bytes(name)).toString())
export const readTile=(key:string)=>hydrate(read('tiles/'+key+'.rc'))

/** Tiles of a journey, read when somebody first stands on them. */
export class TilesOnDemand extends Map<string,Tile>{
  private readonly keys_:ReadonlySet<string>
  constructor(keys:Iterable<string>){super();this.keys_=new Set(keys)}
  override has(key:string){return this.keys_.has(key)}
  override get(key:string){
    if(!super.has(key)&&this.keys_.has(key))this.set(key,readTile(key))
    return super.get(key)
  }
}

const short=(hash:ReturnType<typeof createHash>)=>hash.digest('hex').slice(0,16)

function meshHash(o:Mesh){
  const hash=createHash('sha256'),g:BufferGeometry=o.geometry
  const add=(name:string,a:{array:ArrayLike<number>&ArrayBufferView}|null|undefined)=>{
    if(a)hash.update(name).update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))
  }
  hash.update(new Float32Array(o.matrixWorld.elements))
  for(const name of Object.keys(g.attributes).sort())add(name,g.getAttribute(name) as Parameters<typeof add>[1])
  add('index',g.index)
  if(o instanceof InstancedMesh){add('instances',o.instanceMatrix);add('tints',o.instanceColor)}
  for(const m of [o.material].flat() as (Material&{color?:{getHex():number}})[])
    hash.update(JSON.stringify([m.type,m.color?.getHex()??null,m.transparent,m.opacity,m.side,m.vertexColors]))
  return short(hash)
}

/** Every mesh below an object, whatever its order or grouping: `meshes vertices hash`. */
export function shape(root:Object3D){
  root.updateMatrixWorld(true)
  const rows:string[]=[]
  let vertices=0
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    rows.push(meshHash(o))
    vertices+=o.geometry.getAttribute('position')?.count??0
  })
  return rows.length+' '+vertices+' '+short(createHash('sha256').update(rows.sort().join()))
}

export const digest=(rows:readonly string[])=>short(createHash('sha256').update(rows.join('\n')))

/** Compare with the recorded results, or record them with RECORD_BASELINES=1. */
export function compare(name:string,now:Record<string,string>,detail:(key:string)=>string=()=>''){
  const file='tests/baselines/'+name+'.json'
  if(process.env.RECORD_BASELINES){
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,JSON.stringify({city:release,results:now},null,1)+'\n')
    return
  }
  const {city,results}=JSON.parse(readFileSync(file,'utf8')) as {city:string;results:Record<string,string>}
  assert.equal(city,release,'The pinned city changed. Record the baselines again, see docs/city-checks.md')
  const keys=[...new Set([...Object.keys(results),...Object.keys(now)])]
  const changed=keys.filter(k=>results[k]!==now[k])
  assert.ok(!changed.length,changed.length+' of '+keys.length+' changed:\n'+
    changed.slice(0,40).map(k=>k+': '+(results[k]??'missing')+' -> '+(now[k]??'missing')+detail(k)).join('\n')+
    '\nIf this is wanted, record again with RECORD_BASELINES=1 and commit tests/baselines/, see docs/city-checks.md')
}

/** One row for each second of a ride, stored as one hash for each minute. */
export class Trace {
  readonly results:Record<string,string>={}
  private readonly rows=new Map<string,string[]>()
  add(ride:string,rows:readonly string[]){
    for(let at=0;at<rows.length;at+=60){
      const key=ride+', minute '+(at/60+1),minute=rows.slice(at,at+60)
      this.rows.set(key,minute)
      this.results[key]=digest(minute)
    }
  }
  /** TRACE_BASELINES=folder writes the rows themselves, to compare two builds with diff. */
  compare(name:string){
    const folder=process.env.TRACE_BASELINES
    if(folder){
      mkdirSync(folder,{recursive:true})
      writeFileSync(join(folder,name+'.txt'),[...this.rows].map(([key,rows])=>key+'\n'+rows.join('\n')+'\n').join('\n'))
    }
    compare(name,this.results,key=>'\n    now '+(this.rows.get(key)?.[0]??'nothing'))
  }
}

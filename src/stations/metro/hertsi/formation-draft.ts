/** Detached, evidence-bound Herttoniemi formation. This module has no Stage,
 * URL, renderer-role, release, collision or checkpoint authority. */
import {BufferAttribute,BufferGeometry,DoubleSide,FrontSide,Group,Mesh} from 'three'
import {CoveredMaterial} from '../../../render/gpu/lit.js'
import {hydrate,type Tile} from '../../../town/ground/spatial.js'
import {releaseHash} from '../admission/release.js'
import {herttaMeshes} from './formation-data/csg.js'
import {backedDryTail} from './formation-data/dry.js'
import {inwardConnector} from './formation-data/connector.js'
import {isolatedSoffitSlitClosure} from './formation-data/slit.js'

const sites={
  '23_-15':['b740114'],
  '24_-15':['b743328','b743764'],
} as const
type Site=keyof typeof sites
type Role='release.json'|'city.json'|'metro.rc'|'tiles/23_-15.rc'|'tiles/24_-15.rc'
export const hertsiFormationDraftContract=Object.freeze({
  kind:'detached-render-only' as const,
  sourceArchive:'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7',
  manifest:'8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f',
  metro:'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa',
  tiles:Object.freeze({
    'tiles/23_-15.rc':'d6bd41736effb445c488a32fa8c664338e44fc8e285fb0c441f601675e5ba86c',
    'tiles/24_-15.rc':'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f',
  }),
})

const partPins:Record<string,readonly [number,string]>={
  'b740114/floor':[110,'c1a76996b7fdf824ca139bb8d0b25c7a8c6e8f622079dfab48144955b54af194'],
  'b740114/soffit':[110,'5c0f3382c56d4473f82c2da5ef6ba3c6754a38e8a05c41e4f8bb8af0db1ce47a'],
  'b740114/side':[216,'57ece8c53b7be38e480938ffb9653441c415a2ad7dcc65192c57992b999b0f6b'],
  'b743328/floor':[92,'bec39986375f5e32c7c249a462abd8225923ee322a0d0837c2f47945eca80702'],
  'b743328/soffit':[92,'c910e96255b0caa1f923f571f09fcd783fc0458034087a0a638e372ebe1c3eb9'],
  'b743328/side':[92,'6f9fcb1e4de0de033b1f031f5387988ca59d05e0f6bc67d76ca47b126915bc37'],
  'b743764/floor':[54,'193e0ed466ca9c36dce37f88b0c56e6bef15c8301de4499c47c4c80bca59e2c4'],
  'b743764/soffit':[54,'1740cfc197fa7f0bdf5432238bd5e388ffa077f89b9f91d56b69f5cebfca736a'],
  'b743764/side':[104,'51515abbcc477bf5a3a5c97027ec095bb322279637d09f0feabe16ab36f26728'],
  'dry/floor':[4104,'2b7f6914e0cbb843e7d9f48a8fb65f4d6d12b9d89a5cc439fd2e6fbac6d3eed7'],
  'dry/soffit':[4022,'87d7e256571ee40e61c8224a76cc283ea863d2cd09b27e002c29d90ed760560c'],
  'dry/left':[342,'3ecb42176ec9cbf66112c3b46da31e5c9262aa57b619da95e9587c4c90311f82'],
  'dry/right':[334,'be2576a2fe49f5f80a63eac0785a73adabf323942a891358f6e87cfd045566e6'],
  'connector/floor':[154,'3bb4fc11ca69ad274f8741eb001695b237542a830eff6fc9541731c0b72e8d4c'],
  'connector/soffit':[154,'ac05c9a19416c8026572a84b30e45719b6f85e353e82532093b981b81693a132'],
  'connector/left':[154,'26f6e0a6828e11f470c99ac21111085cce08bac2b05a07fc8d1160803ede90ee'],
  'connector/right':[154,'751f8fd1ef277a0e2bf071452e09c7e6bfd742c782d5b5109943f76fdbf39894'],
  'slit/soffit':[8,'e1cb522b740632860541ebfbcd0ddf2ebe7d96689d94a649609ffe44d6e6d458'],
}
const C=hertsiFormationDraftContract
const knownSites=Object.keys(sites) as Site[]
const measure=(view:ArrayBufferView|undefined)=>view?releaseHash(new Uint8Array(view.buffer,view.byteOffset,view.byteLength).slice()):null
function demand(test:unknown,why:string):asserts test {
  if(!test)throw Error('Herttoniemi formation: '+why)
}
async function hydrateExact(bytes:ArrayBuffer){
  const zip=new Uint8Array(bytes)[0]===31
  const json=zip?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json():
    JSON.parse(new TextDecoder().decode(bytes))
  return hydrate(json)
}

type Shape={name:string;values:number[];color:number;doubleSided:boolean}
function artPlan(){
  const scopes=new Map<string,Shape[]>()
  const add=(owner:string,shape:Shape)=>{
    const rows=scopes.get(owner)??[]
    rows.push(shape);scopes.set(owner,rows)
  }
  const retained=['floor','soffit','side'] as const
  for(const tile of herttaMeshes.tiles)for(const owner of tile.owners)for(const [i,name] of retained.entries()){
    const values=owner.lining.filter(row=>row[0]===name).flatMap(row=>row[1] as number[])
    add(owner.id,{name,values,color:[0x777270,0x777774,0x8c8177][i],doubleSided:true})
  }
  const colors={floor:0x71685c,soffit:0x85817b,left:0x817973,right:0x817973} as const
  for(const [region,data] of [['dry',backedDryTail],['connector',inwardConnector],['slit',isolatedSoffitSlitClosure]] as const)
    for(const name of Object.keys(colors) as (keyof typeof colors)[]){
      if(!data.mesh[name].length)continue
      add(region,{name,values:data.mesh[name].flat(2),color:colors[name],doubleSided:false})
    }
  return scopes
}

/** Verifies the stable audited archive rather than consuming a witness-only
 * city companion. All art stays detached. Does not mount or grant anything. */
export async function prepareHertsiFormationDraft(read:(role:Role)=>Promise<ArrayBuffer>){
  const indexBytes=await read('release.json')
  demand(await releaseHash(indexBytes)===C.sourceArchive,'wrong immutable release.json')
  return prepareHertsiFormationFit(JSON.parse(new TextDecoder().decode(indexBytes)),read)
}

/** A render-only recipe over checked source roles. Production supplies its
 * verified current inventory, rather than manufacturing an old archive header. */
export async function prepareHertsiFormationFit(index:Readonly<Record<string,string>>,
  read:(role:Exclude<Role,'release.json'>)=>Promise<ArrayBuffer>,terrain:Readonly<Record<string,string>>=index){
  const exact=async (role:Exclude<Role,'release.json'>,digest:string)=>{
    const bytes=await read(role)
    demand(await releaseHash(bytes)===digest,'wrong immutable '+role)
    return bytes
  }
  demand(herttaMeshes.world===C.sourceArchive&&herttaMeshes.manifest===C.manifest&&herttaMeshes.metro===C.metro&&
    herttaMeshes.tiles.map(t=>t.key).join()===knownSites.join()&&index['city.json']===C.manifest&&index['metro.rc']===C.metro,
    'unexpected source contract')
  await Promise.all([exact('city.json',C.manifest),exact('metro.rc',C.metro)])
  const sets=await Promise.all(herttaMeshes.tiles.map(async tile=>{
    const key=tile.key as Site,role=('tiles/'+key+'.rc') as keyof typeof C.tiles,sha=C.tiles[role]
    demand(tile.role===role&&tile.digest===sha&&index[role]===sha,'wrong tile owner or cached input '+tile.key)
    demand(tile.owners.map(o=>o.id).join()===sites[key].join(),'wrong or repeated formation owner')
    const stock=await hydrateExact(await exact(role,terrain[role]))
    demand(stock.key===key,'decoded wrong geometry tile')
    const owners=await Promise.all(tile.owners.map(async o=>{
      const cut=Float64Array.from(o.cm),source=Uint32Array.from(o.facesOfOrigin)
      demand(cut.length===source.length*9&&cut.every(Number.isFinite)&&o.facesOfOrigin.every((n,i)=>n===source[i]&&n<o.faces)&&
        await measure(cut)===o.renderAfter&&await measure(source)===o.sourceAfter,'fitted render elements changed '+o.id)
      return {o,cut,source}
    }))
    return {key,stock,owners}
  }))
  const byTile=new Map(sets.map(s=>[s.key as string,s]))
  async function fitTile(tile:Tile):Promise<Tile>{
    const fit=byTile.get(tile.key)
    if(!fit)return tile
    const replacement=await Promise.all(fit.owners.map(async ({o,cut,source})=>{
      const shells=tile.buildings.filter(b=>b.id===o.id)
      const stock=shells[0]
      demand(shells.length===1&&stock.tri instanceof Int16Array&&stock.tri.length===o.faces*9&&
        await measure(stock.tri)===o.tri&&await measure(stock.renderTri)===o.renderBefore&&await measure(stock.renderSource)===o.sourceBefore,
        'wrong or previously changed effective owner '+o.id)
      return {...stock,renderTri:cut.slice(),renderSource:source.slice()}
    }))
    const copies=new Map(replacement.map(b=>[b.id,b]))
    return {...tile,buildings:tile.buildings.map(b=>copies.get(b.id)??b)}
  }
  // Fail before art construction if either archived tile or a single
  // directional owner ever drifts. The effective tile is checked again.
  await Promise.all(sets.map(({stock})=>fitTile(stock)))
  const parts=artPlan(),witness=new Set<string>()
  for(const [scope,shapes] of parts)for(const shape of shapes){
    const name=scope+'/'+shape.name,pin=partPins[name]
    demand(pin&&!witness.has(name)&&shape.values.length===pin[0]*9&&shape.values.every(Number.isFinite)&&
      await measure(Float64Array.from(shape.values))===pin[1],'unexpected lining geometry '+name)
    witness.add(name)
  }
  demand(witness.size===Object.keys(partPins).length,'lining geometry missing')
  function makeLining(){
    const root=new Group(),meshes:Mesh<BufferGeometry,CoveredMaterial>[]=[]
    root.name='Herttoniemi retaining surfaces (modelled)'
    for(const [owner,shapes] of parts){
      const art=new Group();art.name=owner;root.add(art)
      for(const shape of shapes){
        const [x,,z]=shape.values
        const pos=Float32Array.from(shape.values,(v,i)=>i%3===0?v-x:i%3===2?v-z:v)
        const geometry=new BufferGeometry()
        geometry.setAttribute('position',new BufferAttribute(pos,3));geometry.computeVertexNormals()
        const material=new CoveredMaterial()
        material.color.setHex(shape.color)
        material.side=shape.doubleSided?DoubleSide:FrontSide
        const mesh=new Mesh(geometry,material)
        mesh.name=shape.name
        mesh.position.set(x,0,z)
        art.add(mesh);meshes.push(mesh)
      }
    }
    return {group:root,dispose(){
      root.removeFromParent()
      for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose()}
      root.clear()
    }}
  }
  return Object.freeze({kind:C.kind,fitTile,makeLining})
}

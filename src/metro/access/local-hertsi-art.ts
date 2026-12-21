import type {Group,Scene} from 'three'
import {hydrate,type Tile} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset,nativeStreetPair} from '../east-access/contract.js'
import {fitEastTile} from '../east-access/masks.js'
import {releasedEast,type MetroReleaseFiles,type RegionalTerrain} from '../east-access/release.js'
import type {prepareHertsiFormationFit} from '../hertsi/formation-draft.js'

/** Caller is the signed local assembly; nothing here selects a route, a
 * doorway, or a scene renderer. Reuse the original city's two checked raw
 * tiles, applying the exact render-only recipe after existing tile fits. */
export async function prepareLocalHertsiArt(original:MetroReleaseFiles,originalIndex:()=>ArrayBuffer,scene:Scene,
  metro:object,preFit:(tile:Tile)=>Promise<Tile>){
  const {hertsiFormationDraftContract,prepareHertsiFormationDraft}=await import('../hertsi/formation-draft.js')
  return prepareHertsiArt(scene,metro,preFit,
    read=>prepareHertsiFormationDraft(role=>role==='release.json'?Promise.resolve(originalIndex()):read(role)),
    role=>original.checked(role),hertsiFormationDraftContract.tiles)
}

async function prepareHertsiArt(scene:Scene,metro:object,preFit:(tile:Tile)=>Promise<Tile>,
  make:(read:(role:string)=>Promise<ArrayBuffer>)=>ReturnType<typeof prepareHertsiFormationFit>,
  bytesFor:(role:string)=>Promise<ArrayBuffer>,tiles:Readonly<Record<string,string>>){
  const scoped=new Map<string,ArrayBuffer>()
  const draft=await make(async role=>{
    const bytes=await bytesFor(role)
    if(role.startsWith('tiles/'))scoped.set(role.slice(6,-3),bytes)
    return bytes
  })
  if(scoped.size!==Object.keys(tiles).length)throw Error('Incomplete original Herttoniemi formation')
  await Promise.all(Array.from(scoped,async ([key,bytes])=>{
    const raw=hydrate(await decodeEastAsset(bytes))
    if(raw.key!==key)throw Error('Wrong scoped Herttoniemi tile')
    const beforeFormation=await preFit(fitEastTile(raw,metro))
    if(await draft.fitTile(beforeFormation)===beforeFormation)throw Error('Original Herttoniemi shell not fitted')
  }))
  let art:ReturnType<typeof draft.makeLining>|undefined
  const ownersByTile=new WeakMap<Tile,ReadonlySet<string>>()
  const fittedKeys=Object.freeze([...scoped.keys()])
  return Object.freeze({
    async fitTile(tile:Tile){
      const fitted=await draft.fitTile(tile)
      if(fitted!==tile)ownersByTile.set(fitted,new Set(fitted.buildings.flatMap((shell,i)=>
        shell===tile.buildings[i]?[]:[shell.id])))
      return fitted
    },
    tileKeys:fittedKeys,
    tileBytes:(key:string)=>scoped.get(key)?.slice(0),
    mount(layer:Group,replacements?:ReadonlySet<string>) {
      if(art||layer.name!=='landmarks'||layer.parent!==scene)throw Error('Herttoniemi lining must mount once in the original Stage landmarks')
      art=draft.makeLining()
      for(const part of [...art.group.children]){
        if(replacements?.has(part.name))part.removeFromParent()
        else part.visible=false
      }
      layer.add(art.group)
      return art
    },
    updateResident(groundTiles:ReadonlyMap<string,Tile>){
      if(!art)return
      const west=groundTiles.get('23_-15'),east=groundTiles.get('24_-15')
      const left=west&&ownersByTile.get(west),right=east&&ownersByTile.get(east)
      for(const part of art.group.children)part.visible=part.name.startsWith('b')?
        !!(left?.has(part.name)||right?.has(part.name)):!!(right?.has('b743764'))
    },
  })
}

/** Use the exact same-world public inventory and original Stage train,
 * terrain streamer and landmarks. This grants no new route or walk owner. */
export async function prepareSourceHertsiArt(files:MetroReleaseFiles,data:MetroData,scene:Scene,
  preFit:(tile:Tile)=>Promise<Tile>,terrain?:RegionalTerrain){
  const pair=nativeStreetPair(data)
  if(!pair||pair.revision!==files.revision||pair.appSource!==files.appSource||
     pair.companion!==files.hashMap['metro-world.rc']||pair.world.inventory!==releasedEast.world||
     pair.world.manifest!==releasedEast.manifest||pair.world.metro!==releasedEast.metro)
    throw Error('Herttoniemi formation needs the exact approved Stage train and source city')
  const {hertsiFormationDraftContract,prepareHertsiFormationFit}=await import('../hertsi/formation-draft.js')
  return prepareHertsiArt(scene,data,preFit,read=>prepareHertsiFormationFit(files.hashMap,read,terrain?.hashMap),
    role=>terrain&&role.startsWith('tiles/')?terrain.checked(role):files.checked(role),hertsiFormationDraftContract.tiles)
}

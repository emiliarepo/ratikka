import type {Group,Scene} from 'three'
import {hydrate,type Tile} from '../../core/spatial.js'
import {decodeEastAsset} from '../east-access/contract.js'
import {fitEastTile} from '../east-access/masks.js'
import type {MetroReleaseFiles} from '../east-access/release.js'

/** Caller is the signed local assembly; nothing here selects a route, a
 * doorway, or a scene renderer. Reuse the original city's two checked raw
 * tiles, applying the exact render-only recipe after existing tile fits. */
export async function prepareLocalHertsiArt(original:MetroReleaseFiles,originalIndex:()=>ArrayBuffer,scene:Scene,
  metro:object,preFit:(tile:Tile)=>Promise<Tile>){
  const {hertsiFormationDraftContract,prepareHertsiFormationDraft}=await import('../hertsi/formation-draft.js')
  const scoped=new Map<string,ArrayBuffer>()
  const draft=await prepareHertsiFormationDraft(async role=>{
    const bytes=role==='release.json'?originalIndex():await original.checked(role)
    if(role.startsWith('tiles/'))scoped.set(role.slice(6,-3),bytes)
    return bytes
  })
  if(scoped.size!==Object.keys(hertsiFormationDraftContract.tiles).length)throw Error('Incomplete original Herttoniemi formation')
  await Promise.all(Array.from(scoped,async ([key,bytes])=>{
    const raw=hydrate(await decodeEastAsset(bytes))
    if(raw.key!==key)throw Error('Wrong scoped Herttoniemi tile')
    const beforeFormation=await preFit(fitEastTile(raw,metro))
    if(await draft.fitTile(beforeFormation)===beforeFormation)throw Error('Original Herttoniemi shell not fitted')
  }))
  let art:ReturnType<typeof draft.makeLining>|undefined
  const liveShells=new Set<string>()
  return Object.freeze({
    async fitTile(tile:Tile){
      const fitted=await draft.fitTile(tile)
      // The independently rendered source showed each CSG lining only
      // once its matching effective shell passed streaming verification.
      if(fitted!==tile)for(const [i,shell] of fitted.buildings.entries()){
        if(shell===tile.buildings[i])continue
        liveShells.add(shell.id)
        const part=art?.group.children.find(g=>g.name===shell.id)
        if(part)part.visible=true
      }
      return fitted
    },
    tileBytes:(key:string)=>scoped.get(key)?.slice(0),
    mount(layer:Group) {
      if(art||layer.name!=='landmarks'||layer.parent!==scene)throw Error('Herttoniemi lining must mount once in the original Stage landmarks')
      art=draft.makeLining()
      for(const part of art.group.children)if(part.name.startsWith('b'))part.visible=liveShells.has(part.name)
      layer.add(art.group)
      return art
    },
  })
}

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import type {Season} from '../../web/town/flora/atlas.js'

export const SEASONS=['spring','summer','autumn','winter'] as const satisfies readonly Season[]

/** What the painter of the trees does on a phone in each season, as one number. `scripts/tree_sheets.py` writes these down with the sheets it packs. */
export async function phonePaintings(){
  const before=['document','matchMedia'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)] as const)
  const put=(name:string,value:unknown)=>{Object.defineProperty(globalThis,name,{configurable:true,writable:true,value})}
  put('matchMedia',(about:string)=>({matches:about.includes('coarse'),addEventListener(){}}))
  try{
    const {atlas}=await import('../../web/town/flora/atlas.js'),{model,species}=await import('../../web/town/flora/trees.js'),{initialLevel}=await import('../../web/render/levels.js')
    if(!initialLevel.compact)throw Error('Ask for this before any module of the game')
    const photo=readFileSync(new URL('../../web/materials/bark.webp',import.meta.url)),models=species.map((_,i)=>model(i))
    return Object.fromEntries(SEASONS.map(season=>{
      const sha=createHash('sha256').update(photo)
      // Versions of Node differ in the last bits of a sine.
      const note=(...what:unknown[])=>sha.update(JSON.stringify(what,(_,v:unknown)=>typeof v==='number'?Math.round(v*1e6)/1e6+0:v))
      const sheet=():object=>{
        const canvas={width:0,height:0,getContext:()=>pen}
        const pen=new Proxy({},{
          get:(_,name)=>(...args:unknown[])=>{
            note(name,...args.map(arg=>typeof arg==='object'?'picture':arg))
            if(name==='createLinearGradient')return {addColorStop:(...stop:unknown[])=>note('stop',...stop)}
          },
          set(_,name,value){note(name,typeof value==='object'?'gradient':value);return true},
        })
        return canvas
      }
      put('document',{createElement:sheet})
      const map=atlas(models,()=>season)
      if(!map.image)throw Error('Nothing was painted')
      return [season,sha.digest('hex').slice(0,16)]
    }))
  }finally{
    for(const [name,was] of before)if(was)Object.defineProperty(globalThis,name,was);else Reflect.deleteProperty(globalThis,name)
  }
}

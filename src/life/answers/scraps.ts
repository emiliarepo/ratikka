import {random} from '../../core/random.js'

/** Metres to a side of the squares of the city that may have a piece of paper, and the share of them that has. In a street that makes one in a hundred metres or so. */
const SQUARE=32,SHARE=.3
/** Pieces of paper that lie around the eye at most. */
export const SCRAPS=24
export interface Scrap {id:string;x:number;z:number;seed:number}

/** The squares around the eye that have a piece of paper, and where in them somebody dropped it. The same ones at every visit. */
export function scrapsNear(x:number,z:number,reach:number){
  const all:Scrap[]=[],cell=(v:number)=>Math.floor(v/SQUARE)
  for(let a=cell(x-reach);a<=cell(x+reach);a++)for(let b=cell(z-reach);b<=cell(z+reach);b++){
    const seed=Math.imul(a*73856093^b*19349663,2654435761)>>>0,r=random(seed)
    if(r()>SHARE)continue
    const one={id:a+','+b,x:(a+r())*SQUARE,z:(b+r())*SQUARE,seed}
    if(Math.hypot(one.x-x,one.z-z)<reach&&all.length<SCRAPS)all.push(one)
  }
  return all
}
/** What it is: its kind for the shader, its length in metres, and its colour. A slip from a till, a flyer, or a page of a newspaper. */
export const PAPERS=[[7,.15,[.74,.73,.69]],[8,.21,[.7,.66,.56]],[9,.4,[.55,.53,.48]]] as const
/** Which of them one is. Most are slips, and a page of a newspaper is rare. */
export const paperOf=(lot:number)=>PAPERS[lot<.5?0:lot<.88?1:2]

import {civic} from '../civic/fabric.js'

export const replacedIds:readonly string[]=[]
export const alppilaAnchor={x:-280.39,z:-2400.37,radius:36} as const

// The bell grille stands proud of the Viipurinkatu face, not the roof.
export function createAlppila(quality:number){
  return civic('Alppilan kirkko',alppilaAnchor.x,alppilaAnchor.z,19.26,16.14,quality,(shell,_lit,detail)=>{
    shell.rect(14.98,21.13,23.2,27.23,.035,0x263336)
    for(let i=0;i<8;i++){
      const x=15.04+i*.86
      if(detail)shell.block(x-.063,x+.063,.03,.24,23.18,27.25,0x8c9491)
      else shell.rect(x-.063,x+.063,23.18,27.25,.065,0x8c9491)
    }
  })
}

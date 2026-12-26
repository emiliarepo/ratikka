import type {Group} from 'three'
import {xyz,type Batch} from '../../render/mesh.js'
import {trackSign} from './berths.js'
import {platformBoard} from './platform-boards.js'
import {glowing} from './station-batch.js'

export function helsinki(root:Group,m:Batch,routes:unknown){
  const yard={x:-200,y:4.1,z:-100,tx:-Math.sin(.052),tz:-Math.cos(.052)}
  const iron=0x345765,copper=0xb88c55,light=glowing
  // Hang the local departure and exit boards on the existing traction masts.
  for(const [x,row,track,exit,street] of [
    [.46,350,'1','Bergbominkuja','Bergbomsgränden'],
    [-127.9,247,'17','Elielinaukio','Elielplatsen']
  ] as const){
    for(const side of [-1,1]){
      const r=x+side*1.73
      m.axis(yard,r,3.54,row,3.46,.13,.18,iron)
      m.beam(xyz(yard,x,4.52,row),xyz(yard,r+side*.93,3.61,row),.09,.09,copper)
      for(const d of [-1,1])m.axis(yard,r+d,3.32,row,.05,.38,.06,iron)
      // Both tracks lie east of their mast.
      if(side===1)platformBoard(root,m,yard,r,2.88,row,track,...trackSign(routes,track))
      else platformBoard(root,m,yard,r,2.88,row,'i',exit,street)
    }
  }
  for(const [x,z,track,fi,sv,h] of [
    [-15.6,193,'1–3','Kaisaniemi','Kajsaniemi',8.12],
    [-79.6,193,'17','Elielinaukio','Elielplatsen',8.12],
    [-31.6,65,'M','Rautatientori','Järnvägstorget',8.12],
    [-63.6,65,'T','Raitiovaunut','Spårvagnar',8.12]
  ] as const){
    const r=x+(x< -47?2.16:-2.16)
    for(const d of [-1,1])m.axis(yard,r+d,(h+3.46)/2,z+3,.048,h-3.46,.048,iron)
    m.axis(yard,r,3.51,z+3,2.84,.12,.24,iron)
    m.axis(yard,r,3.435,z+3,2.6,.03,.13,light)
    for(const d of [-1,1])m.axis(yard,r+d,3.42,z+3,.048,.06,.048,iron)
    platformBoard(root,m,yard,r,3.06,z+3,track,fi,sv)
  }
}

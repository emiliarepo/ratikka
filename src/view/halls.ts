// The packed city still files these buildings as homes and offices.
// 'station' is windowless sheet cladding. 'mall' is cladding over a glazed podium.
interface Hall {kind:'station'|'mall';wall:number;roof:number}

const halls:ReadonlyMap<string,Hall>=new Map<string,Hall>([
  ['bw41446253',{kind:'station',wall:0x7d626a,roof:0x575053}], // Soukka A and B
  ['bw1109614273',{kind:'station',wall:0x7d626a,roof:0x575053}], // Soukka B, upper overhang
  ['bw897304227',{kind:'station',wall:0x7d626a,roof:0x575053}], // Soukka C
  ['bw972283013',{kind:'mall',wall:0xa79b8c,roof:0x6c7375}], // Lippulaiva at Espoonlahti
])

export const hall=(id:string)=>halls.get(id)
export const unglazed=(kind:string)=>kind==='garage'||kind==='station'

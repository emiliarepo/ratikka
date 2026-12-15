import {decodeBase64} from '../edges/index.js'

const side=193,count=side*side,stride=Math.ceil(count/8)

// One bit per point, low bit first. For flat or uniformly sloping land most
// bytes are zero. The same allocation then holds the signed centimetres.
export function readElevations(plain:unknown,planes:unknown):Int16Array<ArrayBuffer>{
  if(planes===undefined&&typeof plain==='string'){
    const raw=decodeBase64(plain)
    if(raw.length!==count*2)throw Error('Bad RC tile grid')
    return new Int16Array(raw.buffer,raw.byteOffset,count)
  }
  if(plain!==undefined||typeof planes!=='string'||planes.length!==4*Math.ceil(stride*16/3))
    throw Error('Bad RC tile height encoding')
  const src=decodeBase64(planes)
  if(src.length!==16*stride)throw Error('Bad RC height planes')
  const heights=new Int16Array(count)
  for(let bit=0;bit<16;bit++){
    const start=bit*stride
    if(src[start+stride-1]>1)throw Error('Bad RC height padding')
    for(let i=0;i<stride;i++){
      let bits=src[start+i]
      if(!bits)continue
      let k=i*8
      while(bits){
        heights[k++]|=(bits&1)<<bit
        bits>>=1
      }
    }
  }
  // Undo the signed fold and both first differences modulo 2^16.
  for(let i=0;i<count;i++){
    const value=heights[i]&65535
    heights[i]=((value>>>1)^-(value&1))+(i>=side?heights[i-side]:0)
  }
  for(let i=0;i<count;i+=side)for(let k=i+1;k<i+side;k++)heights[k]+=heights[k-1]
  return heights
}

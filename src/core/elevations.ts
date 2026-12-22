import {decodeBase64} from '../edges/index.js'

const SIDE=193,COUNT=SIDE*SIDE

// One bit per point, low bit first. For flat or uniformly sloping land most
// bytes are zero. The same allocation then holds the signed heights.
export function readPlanes(src:Uint8Array,side:number,count:number):Int16Array<ArrayBuffer>{
  const stride=Math.ceil(count/8)
  if(!count||count%side||src.length!==16*stride)throw Error('Bad RC height planes')
  const heights=new Int16Array(count),padding=255<<(count%8||8)&255
  for(let bit=0;bit<16;bit++){
    const start=bit*stride
    if(src[start+stride-1]&padding)throw Error('Bad RC height padding')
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

export function readElevations(plain:unknown,planes:unknown):Int16Array<ArrayBuffer>{
  if(planes===undefined&&typeof plain==='string'){
    const raw=decodeBase64(plain)
    if(raw.length!==COUNT*2)throw Error('Bad RC tile grid')
    return new Int16Array(raw.buffer,raw.byteOffset,COUNT)
  }
  if(plain!==undefined||typeof planes!=='string'||planes.length!==4*Math.ceil(Math.ceil(COUNT/8)*16/3))
    throw Error('Bad RC tile height encoding')
  return readPlanes(decodeBase64(planes),SIDE,COUNT)
}

/** The far terrain: `side` samples a row, in steps of `unit` centimetres. */
export function readFarHeights(planes:Uint8Array,side:number,unit:number):Int16Array<ArrayBuffer>{
  if(!(Number.isInteger(side)&&side>1&&Number.isInteger(unit)&&unit>0))throw Error('Invalid horizon.rc grid')
  // Whole rows, so the padding of the last byte leaves one possible count.
  const count=Math.floor(planes.length/2/side)*side
  const heights=readPlanes(planes,side,count)
  if(unit>1)for(let i=0;i<count;i++)heights[i]*=unit
  return heights
}

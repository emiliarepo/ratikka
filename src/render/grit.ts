import * as T from 'three'

/** Even noise in four channels, 256 texels a side. Everything grainy in the city reads this one picture. */
export const grit=(()=>{
  let seed=672036
  const pixels=new Uint8Array(256*256*4)
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    pixels[i]=seed>>>24
  }
  const map=new T.DataTexture(pixels,256,256,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
})()
